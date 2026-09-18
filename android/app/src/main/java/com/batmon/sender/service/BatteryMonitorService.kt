package com.batmon.sender.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.lifecycle.LifecycleService
import com.batmon.sender.BatteryApplication
import com.batmon.sender.MainActivity
import com.batmon.sender.model.BatteryReading
import com.batmon.sender.model.ChargeType
import com.batmon.sender.model.BatteryHealth
import com.batmon.sender.network.ApiClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit
import android.content.pm.ServiceInfo

class BatteryMonitorService : LifecycleService() {

    private val scope = CoroutineScope(Dispatchers.IO + Job())
    private var batteryReceiver: BatteryBroadcastReceiver? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var sendInterval = 300L // 5 minutes default
    private var deviceId: String? = null
    private var apiKey: String? = null

    companion object {
        const val CHANNEL_ID = "battery_monitor_channel"
        const val NOTIFICATION_ID = 1
        const val ACTION_START = "com.batmon.sender.START_MONITORING"
        const val ACTION_STOP = "com.batmon.sender.STOP_MONITORING"
        const val EXTRA_DEVICE_ID = "device_id"
        const val EXTRA_API_KEY = "api_key"
        const val EXTRA_INTERVAL = "interval"
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        acquireWakeLock()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }

        intent?.let {
            deviceId = it.getStringExtra(EXTRA_DEVICE_ID)
            apiKey = it.getStringExtra(EXTRA_API_KEY)
            sendInterval = it.getLongExtra(EXTRA_INTERVAL, 300L) * 1000
        }

        registerBatteryReceiver()
        startForegroundMonitoring()
        schedulePeriodicSend()

        return START_STICKY
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Battery Monitor",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Monitors battery status and sends to server"
                setShowBadge(false)
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    private fun acquireWakeLock() {
        val powerManager = getSystemService(PowerManager::class.java)
        wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "BatteryMonitor::WakeLock")
        wakeLock?.acquire()
    }

    private fun registerBatteryReceiver() {
        batteryReceiver = BatteryBroadcastReceiver()
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_BATTERY_CHANGED)
            addAction(Intent.ACTION_POWER_CONNECTED)
            addAction(Intent.ACTION_POWER_DISCONNECTED)
        }
        registerReceiver(batteryReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
    }

    private fun startForegroundMonitoring() {
        val notification = buildNotification("Starting battery monitoring...", 0, false)
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
    }

    private fun buildNotification(content: String, level: Int, charging: Boolean): Notification {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        }
        val pendingIntent = PendingIntent.getActivity(
            this, 0, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_battery)
            .setContentTitle("Battery Monitor")
            .setContentText(content)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build()
    }

    private fun schedulePeriodicSend() {
        scope.launch {
            while (!scope.coroutineContext[Job]!!.isCancelled) {
                delay(sendInterval)
                sendBatteryData()
            }
        }
    }

    private fun sendBatteryData() {
        scope.launch {
            val reading = getCurrentBatteryReading()
            reading?.let {
                val db = BatteryApplication.instance.database
                db.batteryDao().insertReading(it)

                // Try to send to server
                try {
                    val apiClient = BatteryApplication.instance.apiClient
                    val response = apiClient.apiService.sendBatteryReading(apiKey!!, it)
                    if (response.success) {
                        db.batteryDao().markAsSynced(listOf(it.id))
                    }
                } catch (e: Exception) {
                    // Queue for later retry
                }

                // Update notification
                val notification = buildNotification(
                    "Battery: ${it.level}% ${if (it.isCharging) "Charging" else "Discharging"}",
                    it.level,
                    it.isCharging
                )
                val manager = getSystemService(NotificationManager::class.java)
                manager.notify(NOTIFICATION_ID, notification)
            }
        }
    }

    private fun getCurrentBatteryReading(): BatteryReading? {
        deviceId?.let { id ->
            val intentFilter = IntentFilter(Intent.ACTION_BATTERY_CHANGED)
            val batteryStatus: Intent? = applicationContext.registerReceiver(null, intentFilter)
            
            if (batteryStatus == null) return null

            val level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
            val scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
            val batteryPct = if (level != -1 && scale != -1) {
                (level * 100 / scale.toFloat()).toInt()
            } else 0

            val status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
            val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                             status == BatteryManager.BATTERY_STATUS_FULL

            val chargePlug = batteryStatus.getIntExtra(BatteryManager.EXTRA_PLUGGED, -1)
            val chargeType = when (chargePlug) {
                BatteryManager.BATTERY_PLUGGED_WIRELESS -> ChargeType.WIRELESS
                BatteryManager.BATTERY_PLUGGED_AC, BatteryManager.BATTERY_PLUGGED_USB -> ChargeType.WIRED
                else -> ChargeType.UNKNOWN
            }

            val temperature = batteryStatus.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0)
            val healthStatus = batteryStatus.getIntExtra(BatteryManager.EXTRA_HEALTH, BatteryManager.BATTERY_HEALTH_UNKNOWN)
            val health = when (healthStatus) {
                BatteryManager.BATTERY_HEALTH_GOOD -> BatteryHealth.GOOD
                BatteryManager.BATTERY_HEALTH_OVERHEAT -> BatteryHealth.OVERHEAT
                BatteryManager.BATTERY_HEALTH_DEAD -> BatteryHealth.DEAD
                BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE -> BatteryHealth.OVER_VOLTAGE
                else -> BatteryHealth.UNKNOWN
            }

            val voltage = batteryStatus.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0)
            val technology = batteryStatus.getStringExtra(BatteryManager.EXTRA_TECHNOLOGY)

            return BatteryReading(
                deviceId = id,
                timestamp = System.currentTimeMillis(),
                level = batteryPct,
                isCharging = isCharging,
                chargeType = chargeType.value,
                temperature = temperature,
                health = health.value,
                voltage = voltage,
                technology = technology
            )
        }
        return null
    }

    override fun onDestroy() {
        scope.cancel()
        batteryReceiver?.let { unregisterReceiver(it) }
        wakeLock?.release()
        stopForeground(true)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    class BatteryBroadcastReceiver : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            // Battery state changed - could trigger immediate send if needed
        }
    }
}