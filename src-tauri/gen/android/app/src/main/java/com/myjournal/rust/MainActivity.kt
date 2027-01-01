package com.myjournal.rust

import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // The journal is pale, so the clock and battery are drawn dark.
    val bars = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
    enableEdgeToEdge(bars, bars)
    super.onCreate(savedInstanceState)
    // Keeps the book clear of the status bar, the navigation bar and the keyboard.
    val content = findViewById<View>(android.R.id.content)
    content.setBackgroundColor(Color.parseColor("#F3DCE2"))
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val room = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
      )
      view.setPadding(room.left, room.top, room.right, room.bottom)
      WindowInsetsCompat.CONSUMED
    }
  }

  // The back button closes what is open in the journal before it leaves the app.
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.post {
      onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
        override fun handleOnBackPressed() {
          webView.evaluateJavascript("window.__journalBack?.() === true") { used ->
            if (used != "true") moveTaskToBack(true)
          }
        }
      })
    }
  }
}
