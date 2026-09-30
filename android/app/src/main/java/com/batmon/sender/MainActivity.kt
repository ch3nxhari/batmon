package com.batmon.sender

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.batmon.sender.model.Device
import com.batmon.sender.service.BatteryMonitorService
import com.batmon.sender.ui.theme.BatteryNotificationTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.util.UUID

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            BatteryNotificationTheme {
                MainScreen()
            }
        }
    }
}

/**
 * Reads the current battery level/charging state from the sticky
 * ACTION_BATTERY_CHANGED broadcast and keeps it updated while the screen
 * is composed, so the UI reflects the real system battery.
 */
@Composable
private fun rememberBatteryState(): Pair<Int, Boolean> {
    val context = LocalContext.current
    var level by remember { mutableStateOf(readBatteryLevel(context)) }
    var charging by remember { mutableStateOf(readBatteryCharging(context)) }

    DisposableEffect(context) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context?, intent: Intent?) {
                val i = intent ?: return
                val lvl = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
                val scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
                if (lvl >= 0 && scale > 0) {
                    level = (lvl * 100 / scale.toFloat()).toInt()
                }
                val status = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
                charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                    status == BatteryManager.BATTERY_STATUS_FULL
            }
        }
        ContextCompat.registerReceiver(
            context,
            receiver,
            IntentFilter(Intent.ACTION_BATTERY_CHANGED),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        onDispose { context.unregisterReceiver(receiver) }
    }

    return level to charging
}

private fun readBatteryLevel(context: Context): Int {
    val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return 0
    val lvl = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
    val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
    return if (lvl >= 0 && scale > 0) (lvl * 100 / scale.toFloat()).toInt() else 0
}

private fun readBatteryCharging(context: Context): Boolean {
    val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return false
    val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
    return status == BatteryManager.BATTERY_STATUS_CHARGING ||
        status == BatteryManager.BATTERY_STATUS_FULL
}

@Composable
fun MainScreen() {
    var serverUrl by remember { mutableStateOf("https://your-server.com") }
    var deviceName by remember { mutableStateOf("My Phone") }
    var sendInterval by remember { mutableStateOf("300") }
    var isMonitoring by remember { mutableStateOf(false) }
    var statusText by remember { mutableStateOf("Not monitoring") }
    val (batteryLevel, isCharging) = rememberBatteryState()
    var deviceId by remember { mutableStateOf("") }
    var apiKey by remember { mutableStateOf("") }

    val scope = remember { CoroutineScope(Dispatchers.IO) }
    val context = LocalContext.current

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text("Battery Notification Sender", fontSize = 24.sp, fontWeight = FontWeight.Bold)

        Card(modifier = Modifier.fillMaxWidth(), elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Server Configuration", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                TextField(
                    value = serverUrl,
                    onValueChange = { serverUrl = it },
                    label = { Text("Server URL") },
                    modifier = Modifier.fillMaxWidth()
                )
                TextField(
                    value = deviceName,
                    onValueChange = { deviceName = it },
                    label = { Text("Device Name") },
                    modifier = Modifier.fillMaxWidth()
                )
                TextField(
                    value = sendInterval,
                    onValueChange = { sendInterval = it },
                    label = { Text("Send Interval (seconds)") },
                    modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                )
            }
        }

        Card(modifier = Modifier.fillMaxWidth(), elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Device Info", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Device ID:")
                    Text(deviceId.ifEmpty { "Not registered" }, fontWeight = FontWeight.Bold)
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("API Key:")
                    Text(apiKey.ifEmpty { "Not registered" }.take(20) + "...", fontWeight = FontWeight.Bold)
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth(), elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Battery Status", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Level:")
                    Text("$batteryLevel%", fontWeight = FontWeight.Bold, color = if (batteryLevel < 20) Color.Red else Color.Green)
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Status:")
                    Text(if (isCharging) "Charging" else "Discharging", fontWeight = FontWeight.Bold, color = if (isCharging) Color.Green else Color(0xFFFFA500))
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth(), elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Status", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Text(statusText, fontSize = 16.sp, color = Color.Gray)
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Button(
                onClick = {
                    if (!isMonitoring) {
                        if (deviceId.isEmpty() || apiKey.isEmpty()) {
                            statusText = "Please register device first"
                        } else {
                            val intent = Intent(context, BatteryMonitorService::class.java).apply {
                                action = BatteryMonitorService.ACTION_START
                                putExtra(BatteryMonitorService.EXTRA_DEVICE_ID, deviceId)
                                putExtra(BatteryMonitorService.EXTRA_API_KEY, apiKey)
                                putExtra(BatteryMonitorService.EXTRA_INTERVAL, sendInterval.toLongOrNull() ?: 300L)
                            }
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                context.startForegroundService(intent)
                            } else {
                                context.startService(intent)
                            }
                            isMonitoring = true
                            statusText = "Monitoring started"
                        }
                    } else {
                        val intent = Intent(context, BatteryMonitorService::class.java).apply {
                            action = BatteryMonitorService.ACTION_STOP
                        }
                        context.stopService(intent)
                        isMonitoring = false
                        statusText = "Monitoring stopped"
                    }
                },
                modifier = Modifier.fillMaxWidth().weight(1f),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (isMonitoring) Color.Red else Color.Green
                )
            ) {
                Text(if (isMonitoring) "Stop Monitoring" else "Start Monitoring", fontWeight = FontWeight.Bold)
            }
            Button(
                onClick = {
                    statusText = "Registering device..."
                    scope.launch {
                        try {
                            val newDeviceId = UUID.randomUUID().toString()
                            val newApiKey = UUID.randomUUID().toString()
                            val device = Device.create(
                                id = newDeviceId,
                                name = deviceName,
                                model = Build.MODEL,
                                androidVersion = Build.VERSION.RELEASE,
                                apiKey = newApiKey
                            )
                            val db = BatteryApplication.instance.database
                            db.batteryDao().insertDevice(device)
                            
                            deviceId = newDeviceId
                            apiKey = newApiKey
                            statusText = "Device registered successfully"
                        } catch (e: Exception) {
                            statusText = "Registration failed: ${e.message}"
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth().weight(1f)
            ) {
                Text("Register Device", fontWeight = FontWeight.Bold)
            }
        }
    }
}