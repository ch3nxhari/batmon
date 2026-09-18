package com.batterynotification.sender.database

import android.content.Context
import androidx.room.Database
import androidx.room.RoomDatabase
import com.batterynotification.sender.model.BatteryReading
import com.batterynotification.sender.model.Device

@Database(entities = [Device::class, BatteryReading::class], version = 1, exportSchema = false)
abstract class BatteryDatabase : RoomDatabase() {
    abstract fun batteryDao(): BatteryDao

    companion object {
        @Volatile private var INSTANCE: BatteryDatabase? = null

        fun getInstance(context: Context): BatteryDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    BatteryDatabase::class.java,
                    "battery_db"
                ).fallbackToDestructiveMigration().build()
                INSTANCE = instance
                instance
            }
        }
    }
}