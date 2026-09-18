package com.batterynotification.sender

import android.app.Application
import androidx.room.Room
import com.batterynotification.sender.database.BatteryDatabase
import com.batterynotification.sender.network.ApiClient

class BatteryApplication : Application() {

    companion object {
        lateinit var instance: BatteryApplication
            private set
    }

    val database: BatteryDatabase by lazy {
        Room.databaseBuilder(this, BatteryDatabase::class.java, "battery_db")
            .fallbackToDestructiveMigration()
            .build()
    }

    val apiClient: ApiClient by lazy {
        ApiClient.create()
    }

    override fun onCreate() {
        super.onCreate()
        instance = this
    }
}