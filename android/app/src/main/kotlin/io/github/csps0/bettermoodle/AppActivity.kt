package io.github.csps0.bettermoodle

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.data.Notices
import io.github.csps0.bettermoodle.ui.AppIcon
import io.github.csps0.bettermoodle.ui.BetterMoodleUi

class AppActivity : ComponentActivity() {
    private val state get() = (application as BetterMoodleApp).state

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        state.speak()
        state.nextIcon?.let(state::chooseIcon)
        if (savedInstanceState == null) handle(intent)
        // The navigation library would follow links and extras in the intent, and any app can send one.
        intent = Intent(this, AppActivity::class.java)
        setContent { BetterMoodleUi(state) }
    }

    /**
     * Turns [icon] on. Android closes a task that was opened through the icon that goes off, so where this is one,
     * another that does not hang on any icon takes its place first.
     */
    fun changeIcon(icon: AppIcon) {
        if (icon == state.icon) return
        if (componentName.className == AppActivity::class.java.name) return state.chooseIcon(icon)
        state.nextIcon = icon
        finishAndRemoveTask()
        application.startActivity(Intent(this, AppActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    override fun onStart() {
        super.onStart()
        state.opened()
    }

    override fun onStop() {
        super.onStop()
        if (isChangingConfigurations) return
        state.repairIcon()
        state.left()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    /** A notification was tapped, or the browser sign-in comes back as bettermoodle://token=... */
    private fun handle(intent: Intent) {
        Notices.target(this, intent)?.let { to ->
            state.going = to
            return
        }
        val link = intent.dataString ?: return
        if (link.startsWith("${MoodleApi.URL_SCHEME}://", ignoreCase = true)) state.completeBrowserSignIn(link)
    }
}
