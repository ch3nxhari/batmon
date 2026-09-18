package com.batterynotification.sender

import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.fillMaxSize
import androidx.compose.ui.layout.fillMaxWidth
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.px
import com.batterynotification.sender.model.Device
import com.batterynotification.sender.service.BatteryMonitorService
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

@Composable
fun MainScreen() {
    val serverUrl by remember { mutableStateOf("https://your-server.com") }
    val deviceName by remember { mutableStateOf("My Phone") }
    val sendInterval by remember { mutableStateOf("300") }
    val isMonitoring by remember { mutableStateOf(false) }
    val statusText by remember { mutableStateOf("Not monitoring") }
    val batteryLevel by remember { mutableStateOf(0) }
    val isCharging by remember { mutableStateOf(false) }
    val deviceId by remember { mutableStateOf("") }
    val apiKey by remember { mutableStateOf("") }

    val scope = remember { CoroutineScope(Dispatchers.IO) }

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text("Battery Notification Sender", fontSize = 24.sp, fontWeight = FontWeight.Bold)

        Card(modifier = Modifier.fillMaxWidth(), elevation = 4.dp) {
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
                    keyboardOptions = androidx.compose.ui.text.input.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number)
                )
            }
        }

        Card(modifier = Modifier.fillMaxWidth(), elevation = 4.dp) {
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

        Card(modifier = Modifier.fillMaxWidth(), elevation = 4.dp) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Battery Status", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Level:")
                    Text("$batteryLevel%", fontWeight = FontWeight.Bold, color = if (batteryLevel < 20) Color.Red else Color.Green)
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Status:")
                    Text(if (isCharging) "Charging" else "Discharging", fontWeight = FontWeight.Bold, color = if (isCharging) Color.Green else Color.Orange)
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth(), elevation = 4.dp) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Status", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Text(statusText, fontSize = 16.sp, color = Color.Gray)
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Button(
                onClick = {
                    if (!isMonitoring) {
                        startMonitoring()
                    } else {
                        stopMonitoring()
                    }
                },
                modifier = Modifier.fillMaxWidth().weight(1f),
                colors = androidx.compose.material3.ButtonDefaults.buttonColors(
                    containerColor = if (isMonitoring) Color.Red else Color.Green
                )
            ) {
                Text(if (isMonitoring) "Stop Monitoring" else "Start Monitoring", fontWeight = FontWeight.Bold)
            }
            Button(
                onClick = { registerDevice() },
                modifier = Modifier.fillMaxWidth().weight(1f)
            ) {
                Text("Register Device", fontWeight = FontWeight.Bold)
            }
        }
    }

    fun registerDevice() {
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

                // TODO: Send to server for registration
                
                deviceId = newDeviceId
                apiKey = newApiKey
                statusText = "Device registered successfully"
            } catch (e: Exception) {
                statusText = "Registration failed: ${e.message}"
            }
        }
    }

    fun startMonitoring() {
        if (deviceId.isEmpty() || apiKey.isEmpty()) {
            statusText = "Please register device first"
            return
        }
        val intent = Intent(this@MainActivity, BatteryMonitorService::class.java).apply {
            action = BatteryMonitorService.ACTION_START
            putExtra(BatteryMonitorService.EXTRA_DEVICE_ID, deviceId)
            putExtra(BatteryMonitorService.EXTRA_API_KEY, apiKey)
            putExtra(BatteryMonitorService.EXTRA_INTERVAL, sendInterval.toLongOrNull() ?: 300L)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(intent)
        } else {
            startService(intent)
        }
        isMonitoring = true
        statusText = "Monitoring started"
    }

    fun stopMonitoring() {
        val intent = Intent(this@MainActivity, BatteryMonitorService::class.java).apply {
            action = BatteryMonitorService.ACTION_STOP
        }
        stopService(intent)
        isMonitoring = false
        statusText = "Monitoring stopped"
    }
}