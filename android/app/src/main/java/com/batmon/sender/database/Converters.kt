package com.batmon.sender.database

import androidx.room.TypeConverter
import com.batmon.sender.model.BatteryHealth
import com.batmon.sender.model.ChargeType

class Converters {
    @TypeConverter
    fun fromChargeType(value: ChargeType?): String? = value?.value

    @TypeConverter
    fun toChargeType(value: String?): ChargeType? = value?.let { ChargeType.valueOf(it.uppercase()) }

    @TypeConverter
    fun fromBatteryHealth(value: BatteryHealth?): String? = value?.value

    @TypeConverter
    fun toBatteryHealth(value: String?): BatteryHealth? = value?.let { BatteryHealth.valueOf(it.uppercase()) }
}