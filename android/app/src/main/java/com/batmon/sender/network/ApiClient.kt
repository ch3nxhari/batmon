package com.batmon.sender.network

import android.content.Context
import com.batmon.sender.BatteryApplication
import com.batmon.sender.model.BatteryReading
import com.batmon.sender.model.Device
import com.google.gson.GsonBuilder
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Path
import java.util.concurrent.TimeUnit

interface ApiService {
    @POST("devices/register")
    suspend fun registerDevice(@Body device: RegisterDeviceRequest): RegisterResponse

    @POST("battery")
    suspend fun sendBatteryReading(
        @Header("X-API-Key") apiKey: String,
        @Body reading: BatteryReading
    ): ApiResponse<Unit>

    @POST("battery/batch")
    suspend fun sendBatteryReadings(
        @Header("X-API-Key") apiKey: String,
        @Body readings: List<BatteryReading>
    ): ApiResponse<Unit>

    @GET("devices")
    suspend fun getDevices(@Header("X-API-Key") apiKey: String): ApiResponse<List<Device>>

    @GET("battery/{deviceId}")
    suspend fun getBatteryHistory(
        @Header("X-API-Key") apiKey: String,
        @Path("deviceId") deviceId: String
    ): ApiResponse<List<BatteryReading>>
}

data class ApiResponse<T>(
    val success: Boolean,
    val data: T? = null,
    val error: String? = null
)

data class RegisterDeviceRequest(
    val name: String,
    val model: String,
    val androidVersion: String
)

/**
 * A pairing code is issued with every registration so the dashboard can be
 * linked to this device by typing the code once.
 */
data class PairingInfo(
    val code: String,
    val expiresAt: Long
)

data class RegisterResponse(
    val success: Boolean,
    val data: Device? = null,
    val error: String? = null,
    val pairing: PairingInfo? = null
)

class ApiClient private constructor() {
    val apiService: ApiService

    init {
        val loggingInterceptor = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BODY
        }

        val authInterceptor = Interceptor { chain ->
            val original = chain.request()
            val requestBuilder = original.newBuilder()
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .method(original.method, original.body)
            chain.proceed(requestBuilder.build())
        }

        val okHttpClient = OkHttpClient.Builder()
            .connectTimeout(TIMEOUT_SECONDS, TimeUnit.SECONDS)
            .readTimeout(TIMEOUT_SECONDS, TimeUnit.SECONDS)
            .writeTimeout(TIMEOUT_SECONDS, TimeUnit.SECONDS)
            .addInterceptor(loggingInterceptor)
            .addInterceptor(authInterceptor)
            .build()

        val gson = GsonBuilder().setLenient().create()

        val retrofit = Retrofit.Builder()
            .baseUrl(BASE_URL)
            .client(okHttpClient)
            .addConverterFactory(GsonConverterFactory.create(gson))
            .build()

        apiService = retrofit.create(ApiService::class.java)
    }

    fun updateBaseUrl(newBaseUrl: String) {
        // Would need to recreate retrofit instance
    }

    companion object {
        private const val BASE_URL = "https://batmon-server.vercel.app/api/"
        private const val TIMEOUT_SECONDS = 30L

        @Volatile private var instance: ApiClient? = null

        fun getInstance(): ApiClient {
            return instance ?: synchronized(this) {
                instance ?: ApiClient().also { instance = it }
            }
        }

        fun create(): ApiClient = getInstance()
    }
}