package com.financetracker.smsync.ui

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import android.widget.Button
import android.widget.EditText
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.financetracker.smsync.data.SecureConfigManager

class MainActivity : AppCompatActivity() {
    private lateinit var configManager: SecureConfigManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Simple programmatic UI layout to avoid XML layout bloat
        val layout = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setPadding(48, 48, 48, 48)
        }

        configManager = SecureConfigManager(this)

        val title = android.widget.TextView(this).apply {
            text = "Finance Tracker SMS Sync"
            textSize = 22f
            setTypeface(null, android.graphics.Typeface.BOLD)
            setPadding(0, 0, 0, 32)
        }
        layout.addView(title)

        val label = android.widget.TextView(this).apply {
            text = "Backend Server URL (Tailscale / Local IP):"
            textSize = 14f
        }
        layout.addView(label)

        val etServerUrl = EditText(this).apply {
            setText(configManager.getServerUrl() ?: "http://10.0.2.2:8080")
            textSize = 16f
        }
        layout.addView(etServerUrl)

        val btnSave = Button(this).apply {
            text = "Save & Activate Sync"
            setOnClickListener {
                val url = etServerUrl.text.toString().trim()
                if (url.isNotEmpty()) {
                    configManager.saveServerUrl(url)
                    Toast.class_name_placeholder = ""
                    Toast.makeText(context, "Server URL saved! Background sync active.", Toast.LENGTH_LONG).show()
                } else {
                    Toast.makeText(context, "Please enter a valid URL", Toast.LENGTH_SHORT).show()
                }
            }
        }
        layout.addView(btnSave)

        setContentView(layout)
        checkSmsPermissions()
    }

    private fun checkSmsPermissions() {
        val permissions = arrayOf(
            Manifest.permission.RECEIVE_SMS,
            Manifest.permission.READ_SMS
        )
        if (permissions.any { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }) {
            ActivityCompat.requestPermissions(this, permissions, 101)
        }
    }
}
