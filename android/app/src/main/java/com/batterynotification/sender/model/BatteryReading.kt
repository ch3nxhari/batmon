package com.batterynotification.sender.model

import androidx.room.Entity
import androidx.room.PrimaryKey
import com.google.gson.annotations.SerializedName

@Entity(tableName = "battery_readings")
data class BatteryReading(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    @SerializedName("deviceId") val deviceId: String,
    @SerializedName("timestamp") val timestamp: Long,
    @SerializedName("level") val level: Int,
    @SerializedName("isCharging") val isCharging: Boolean,
    @SerializedName("chargeType") val chargeType: String? = null,
    @SerializedName("temperature") val temperature: Int? = null,
    @SerializedName("health") val health: String? = null,
    @SerializedName("voltage") val voltage: Int? = null,
    @SerializedName("technology") val technology: String? = null,
    @SerializedName("synced") val isSynced: Boolean = false
) {
    fun toJson(): Map<String, Any> = mapOf(
        "deviceId" to deviceId,
        "timestamp" to timestamp,
        "level" to level,
        "isCharging" to isCharging,
        "chargeType" to chargeType,
        "temperature" to temperature,
        "health" to health,
        "voltage" to voltage,
        "technology" to technology
    )
}

enum class ChargeType(val value: String) {
    WIRELESS("wireless"),
    WIRED("wired"),
    UNKNOWN("unknown")
}

enum class BatteryHealth(val value: String) {
    GOOD("good"),
    OVERHEAT("overheat"),
    DEAD("dead"),
    OVER_VOLTAGE("over_voltage"),
    UNKNOWN("unknown")
}