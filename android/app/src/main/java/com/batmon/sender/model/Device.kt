package com.batmon.sender.model

import androidx.room.Embedded
import androidx.room.Entity
import androidx.room.PrimaryKey
import com.google.gson.annotations.SerializedName

@Entity(tableName = "devices")
data class Device(
    @PrimaryKey @SerializedName("id") val id: String,
    @SerializedName("name") val name: String,
    @SerializedName("model") val model: String,
    @SerializedName("androidVersion") val androidVersion: String,
    @SerializedName("apiKey") val apiKey: String,
    @SerializedName("createdAt") val createdAt: Long,
    @SerializedName("lastSeen") var lastSeen: Long,
    @Embedded @SerializedName("settings") val settings: DeviceSettings
) {
    companion object {
        fun create(
            id: String,
            name: String,
            model: String,
            androidVersion: String,
            apiKey: String
        ): Device = Device(
            id = id,
            name = name,
            model = model,
            androidVersion = androidVersion,
            apiKey = apiKey,
            createdAt = System.currentTimeMillis(),
            lastSeen = System.currentTimeMillis(),
            settings = DeviceSettings()
        )
    }
}

data class DeviceSettings(
    @SerializedName("alertThreshold") val alertThreshold: Int = 20,
    @SerializedName("criticalThreshold") val criticalThreshold: Int = 10,
    @SerializedName("sendInterval") val sendInterval: Int = 300
)