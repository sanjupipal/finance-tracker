package com.financetracker.smsync.network

import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.Body
import retrofit2.http.POST

interface ApiService {
    @POST("/api/v1/import/android")
    suspend fun importAndroidSms(@Body payload: Map<String, Any>): Response<ResponseBody>

    companion object {
        fun create(baseUrl: String): ApiService {
            val cleanUrl = if (baseUrl.endsWith("/")) baseUrl else "$baseUrl/"
            return Retrofit.Builder()
                .baseUrl(cleanUrl)
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(ApiService::class.java)
        }
    }
}
