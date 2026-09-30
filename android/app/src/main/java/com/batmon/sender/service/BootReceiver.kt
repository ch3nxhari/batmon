package com.batmon.sender.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.batmon.sender.service.BatteryMonitorService.Companion.ACTION_START
import com.batmon.sender.service.BatteryMonitorService.Companion.EXTRA_API_KEY
import com.batmon.sender.service.BatteryMonitorService.Companion.EXTRA_DEVICE_ID
import com.batmon.sender.service.BatteryMonitorService.Companion.EXTRA_INTERVAL
import com.batmon.sender.service.BatteryMonitorService.Companion.PREFS_NAME

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == "android.intent.action.QUICKBOOT_POWERON"
        ) {
            // Credentials are persisted by BatteryMonitorService when monitoring starts.
            // If none were saved yet, there is nothing to resume.
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val deviceId = prefs.getString(EXTRA_DEVICE_ID, null)
            val apiKey = prefs.getString(EXTRA_API_KEY, null)
            if (deviceId.isNullOrBlank() || apiKey.isNullOrBlank()) return

            val serviceIntent = Intent(context, BatteryMonitorService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_DEVICE_ID, deviceId)
                putExtra(EXTRA_API_KEY, apiKey)
                val interval = prefs.getLong(EXTRA_INTERVAL, 0L)
                if (interval > 0L) putExtra(EXTRA_INTERVAL, interval)
            }
            context.startForegroundService(serviceIntent)
        }
    }
}
