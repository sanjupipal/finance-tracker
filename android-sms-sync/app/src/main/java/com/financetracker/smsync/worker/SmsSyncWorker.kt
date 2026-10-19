package com.financetracker.smsync.worker

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.financetracker.smsync.data.SecureConfigManager
import com.financetracker.smsync.network.ApiService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class SmsSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        try {
            val configManager = SecureConfigManager(applicationContext)
            val serverUrl = configManager.getServerUrl() ?: "http://10.0.2.2:8080"

            val sender = inputData.getString("sender") ?: "UNKNOWN"
            val body = inputData.getString("body") ?: return@withContext Result.failure()
            val timestamp = inputData.getString("timestamp") ?: java.time.Instant.now().toString()

            val apiService = ApiService.create(serverUrl)

            val smsItem = mapOf(
                "sender" to sender,
                "body" to body,
                "timestamp" to timestamp
            )

            val requestBody = mapOf(
                "deviceId" to android.os.Build.MODEL,
                "source" to "ANDROID_AUTO_SYNC",
                "messages" to listOf(smsItem)
            )

            val response = apiService.importAndroidSms(requestBody)
            if (response.isSuccessful) {
                Result.success()
            } else {
                if (runAttemptCount < 3) Result.retry() else Result.failure()
            }
        } catch (e: Exception) {
            if (runAttemptCount < 3) Result.retry() else Result.failure()
        }
    }
}
