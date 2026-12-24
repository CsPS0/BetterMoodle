package io.github.csps0.bettermoodle

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.ui.BetterMoodleUi

class MainActivity : ComponentActivity() {
    private val state get() = (application as BetterMoodleApp).state

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) handle(intent)
        // The navigation library would follow links and extras in the intent, and any app can send one.
        intent = Intent(this, MainActivity::class.java)
        setContent { BetterMoodleUi(state) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    /** The browser sign-in comes back as bettermoodle://token=... */
    private fun handle(intent: Intent) {
        val link = intent.dataString ?: return
        if (link.startsWith("${MoodleApi.URL_SCHEME}://", ignoreCase = true)) state.completeBrowserSignIn(link)
    }
}
