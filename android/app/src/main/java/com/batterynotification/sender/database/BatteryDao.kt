package com.batterynotification.sender.database

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import com.batterynotification.sender.model.BatteryReading
import com.batterynotification.sender.model.Device
import kotlinx.coroutines.flow.Flow

@Dao
interface BatteryDao {

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertDevice(device: Device): Long

    @Query("SELECT * FROM devices WHERE id = :id")
    suspend fun getDevice(id: String): Device?

    @Query("SELECT * FROM devices ORDER BY lastSeen DESC")
    fun getAllDevices(): Flow<List<Device>>

    @Update
    suspend fun updateDevice(device: Device): Int

    @Query("DELETE FROM devices WHERE id = :id")
    suspend fun deleteDevice(id: String): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertReading(reading: BatteryReading): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertReadings(readings: List<BatteryReading>): List<Long>

    @Query("SELECT * FROM battery_readings WHERE deviceId = :deviceId AND isSynced = 0 ORDER BY timestamp ASC LIMIT :limit")
    suspend fun getUnsyncedReadings(deviceId: String, limit: Int): List<BatteryReading>

    @Query("SELECT * FROM battery_readings WHERE deviceId = :deviceId ORDER BY timestamp DESC LIMIT :limit")
    fun getRecentReadings(deviceId: String, limit: Int): Flow<List<BatteryReading>>

    @Query("UPDATE battery_readings SET isSynced = 1 WHERE id IN (:ids)")
    suspend fun markAsSynced(ids: List<Long>): Int

    @Query("DELETE FROM battery_readings WHERE timestamp < :cutoff")
    suspend fun deleteOldReadings(cutoff: Long): Int
}