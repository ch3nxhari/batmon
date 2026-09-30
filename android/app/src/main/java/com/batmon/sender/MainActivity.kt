package com.batmon.sender

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.ClipData
import android.content.ClipboardManager
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.batmon.sender.model.Device
import com.batmon.sender.network.ApiClient
import com.batmon.sender.network.RegisterDeviceRequest
import com.batmon.sender.service.BatteryMonitorService
import com.batmon.sender.ui.theme.BatMonColors
import com.batmon.sender.ui.theme.BatMonShapes
import com.batmon.sender.ui.theme.BatMonSpacing
import com.batmon.sender.ui.theme.BatMonTypography
import com.batmon.sender.ui.theme.BatteryNotificationTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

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

/** Returns the semantic color for a battery level, matching the web client. */
private fun batteryColor(level: Int): Color = when {
    level <= 10 -> BatMonColors.Danger
    level <= 20 -> BatMonColors.Warning
    else -> BatMonColors.Success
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
    var pairingCode by remember { mutableStateOf("") }

    val scope = remember { CoroutineScope(Dispatchers.IO) }
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(BatMonSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(BatMonSpacing.lg)
    ) {
        AppHeader(isMonitoring = isMonitoring)

        BatteryHero(level = batteryLevel, isCharging = isCharging)

        SectionCard(title = "Server Configuration") {
            OutlinedTextField(
                value = serverUrl,
                onValueChange = { serverUrl = it },
                label = { Text("Server URL") },
                singleLine = true,
                shape = BatMonShapes.Small,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = deviceName,
                onValueChange = { deviceName = it },
                label = { Text("Device Name") },
                singleLine = true,
                shape = BatMonShapes.Small,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = sendInterval,
                onValueChange = { sendInterval = it },
                label = { Text("Send Interval (seconds)") },
                singleLine = true,
                shape = BatMonShapes.Small,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.fillMaxWidth()
            )
        }

        SectionCard(title = "Device Info") {
            InfoRow(label = "Device ID", value = deviceId.ifEmpty { "Not registered" })
            InfoRow(
                label = "API Key",
                value = if (apiKey.isEmpty()) "Not registered" else "${apiKey.take(16)}…"
            )
        }

        if (pairingCode.isNotEmpty()) {
            SectionCard(title = "Pair with Dashboard") {
                Text(
                    text = "Enter this code in the BatMon dashboard to link it to this phone. It expires in 10 minutes.",
                    fontSize = BatMonTypography.BodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = pairingCode,
                    fontSize = BatMonTypography.TitleLarge,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 6.sp,
                    color = BatMonColors.Primary
                )
                OutlinedButton(
                    onClick = {
                        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        clipboard.setPrimaryClip(ClipData.newPlainText("BatMon pairing code", pairingCode))
                        statusText = "Pairing code copied"
                    },
                    shape = BatMonShapes.Small,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Copy code")
                }
            }
        }

        SectionCard(title = "Status") {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .clip(BatMonShapes.Pill)
                        .background(if (isMonitoring) BatMonColors.Success else BatMonColors.Disabled)
                )
                Spacer(Modifier.width(BatMonSpacing.sm))
                Text(
                    text = statusText,
                    fontSize = BatMonTypography.Body,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(BatMonSpacing.md)
        ) {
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
                modifier = Modifier
                    .weight(1f)
                    .height(52.dp),
                shape = BatMonShapes.Small,
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (isMonitoring) BatMonColors.Danger else BatMonColors.Success,
                    contentColor = BatMonColors.Surface
                )
            ) {
                Text(
                    text = if (isMonitoring) "Stop" else "Start",
                    fontWeight = FontWeight.SemiBold,
                    fontSize = BatMonTypography.Body
                )
            }
            Button(
                onClick = {
                    statusText = "Registering device..."
                    scope.launch {
                        try {
                            val response = ApiClient.getInstance().apiService.registerDevice(
                                RegisterDeviceRequest(
                                    name = deviceName,
                                    model = Build.MODEL,
                                    androidVersion = Build.VERSION.RELEASE
                                )
                            )

                            val registered = response.data
                            if (!response.success || registered == null) {
                                statusText = "Registration failed: ${response.error ?: "unknown error"}"
                                return@launch
                            }

                            val db = BatteryApplication.instance.database
                            db.batteryDao().insertDevice(registered)

                            deviceId = registered.id
                            apiKey = registered.apiKey
                            pairingCode = response.pairing?.code ?: ""
                            statusText = "Device registered successfully"
                        } catch (e: Exception) {
                            statusText = "Registration failed: ${e.message}"
                        }
                    }
                },
                modifier = Modifier
                    .weight(1f)
                    .height(52.dp),
                shape = BatMonShapes.Small
            ) {
                Text(
                    text = "Register",
                    fontWeight = FontWeight.SemiBold,
                    fontSize = BatMonTypography.Body
                )
            }
        }

        Spacer(Modifier.height(BatMonSpacing.sm))
    }
}

@Composable
private fun AppHeader(isMonitoring: Boolean) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = "BatMon",
                fontSize = BatMonTypography.TitleLarge,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onBackground
            )
            Text(
                text = "Battery Notification Sender",
                fontSize = BatMonTypography.BodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        StatusPill(
            text = if (isMonitoring) "Monitoring" else "Idle",
            color = if (isMonitoring) BatMonColors.Success else BatMonColors.Disabled
        )
    }
}

@Composable
private fun StatusPill(text: String, color: Color) {
    Row(
        modifier = Modifier
            .clip(BatMonShapes.Pill)
            .background(color.copy(alpha = 0.14f))
            .padding(horizontal = BatMonSpacing.md, vertical = BatMonSpacing.xs),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(6.dp)
                .clip(BatMonShapes.Pill)
                .background(color)
        )
        Spacer(Modifier.width(6.dp))
        Text(
            text = text,
            fontSize = BatMonTypography.Label,
            fontWeight = FontWeight.Medium,
            color = color
        )
    }
}

@Composable
private fun BatteryHero(level: Int, isCharging: Boolean) {
    val color = batteryColor(level)
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = BatMonShapes.Large,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Column(modifier = Modifier.padding(BatMonSpacing.xl)) {
            Row(verticalAlignment = Alignment.Bottom) {
                Text(
                    text = "$level",
                    fontSize = 56.sp,
                    fontWeight = FontWeight.Bold,
                    color = color
                )
                Text(
                    text = "%",
                    fontSize = 24.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = color,
                    modifier = Modifier.padding(bottom = 8.dp, start = 2.dp)
                )
                Spacer(Modifier.weight(1f))
                if (isCharging) {
                    StatusPill(text = "Charging", color = BatMonColors.Success)
                } else {
                    StatusPill(text = "Discharging", color = BatMonColors.Warning)
                }
            }

            Spacer(Modifier.height(BatMonSpacing.md))

            // Gradient progress bar echoing the web client's battery fill.
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(10.dp)
                    .clip(BatMonShapes.Pill)
                    .background(MaterialTheme.colorScheme.surfaceVariant)
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(level.coerceIn(0, 100) / 100f)
                        .height(10.dp)
                        .clip(BatMonShapes.Pill)
                        .background(
                            Brush.horizontalGradient(
                                listOf(color.copy(alpha = 0.75f), color)
                            )
                        )
                )
            }
        }
    }
}

@Composable
private fun SectionCard(title: String, content: @Composable () -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = BatMonShapes.Large,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Column(
            modifier = Modifier.padding(BatMonSpacing.lg),
            verticalArrangement = Arrangement.spacedBy(BatMonSpacing.md)
        ) {
            Text(
                text = title,
                fontSize = BatMonTypography.Title,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurface
            )
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            content()
        }
    }
}

@Composable
private fun InfoRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            fontSize = BatMonTypography.Body,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            text = value,
            fontSize = BatMonTypography.Body,
            fontWeight = FontWeight.Medium,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
