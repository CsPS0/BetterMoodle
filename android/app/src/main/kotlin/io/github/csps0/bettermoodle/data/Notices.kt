package io.github.csps0.bettermoodle.data

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Icon
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.unit.Density
import androidx.core.content.edit
import io.github.csps0.bettermoodle.AppActivity
import io.github.csps0.bettermoodle.R
import io.github.csps0.bettermoodle.core.Names
import io.github.csps0.bettermoodle.core.Notice
import io.github.csps0.bettermoodle.core.Settings
import io.github.csps0.bettermoodle.core.Topic
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.ui.Cover
import java.util.UUID

/** The notifications as Android shows them. */
object Notices {
    /** Of more than this many of one kind there is only one, with a list. */
    private const val APART = 4
    private const val BLUE = 0xFF2563EB.toInt()
    private const val TO = "to"
    private const val KEY = "key"
    private const val READ = "read"

    private fun manager(context: Context) = context.getSystemService(NotificationManager::class.java)
    fun allowed(context: Context) = manager(context).areNotificationsEnabled()

    /** A channel for each kind, so Android's settings can give each its own sound. Again after a change of language: the names change with it. */
    fun name(context: Context) = manager(context).createNotificationChannels(Topic.entries.map { topic ->
        NotificationChannel(topic.id, tr(topic.label), if (topic == Topic.Update) NotificationManager.IMPORTANCE_LOW else NotificationManager.IMPORTANCE_DEFAULT).apply { description = tr(topic.about) }
    })

    fun show(context: Context, settings: Settings, notices: List<Notice>) {
        if (notices.isEmpty()) return
        name(context)
        val names = settings.namesFor(notices.filter { it.course.isNotEmpty() }.associate { it.courseId to it.course })
        for ((topic, all) in notices.groupBy { it.topic }) {
            if (all.size <= APART) all.forEach { post(context, topic, it.id, one(context, settings, names, it)) }
            else post(context, topic, "all", many(context, topic, all.map { it.copy(title = names.say(it.title), course = names.course(it.courseId, it.course)) }))
        }
    }

    private fun post(context: Context, topic: Topic, id: String, notification: Notification) = manager(context).notify(topic.id, id.hashCode(), notification)

    private fun builder(context: Context, topic: Topic, id: String, to: String) = Notification.Builder(context, topic.id)
        .setSmallIcon(R.drawable.ic_notice).setColor(BLUE).setAutoCancel(true)
        .setContentIntent(
            // The key says that it comes from here: other apps can start the activity too.
            PendingIntent.getActivity(
                context, "${topic.id} $id".hashCode(), Intent(context, AppActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra(TO, to).putExtra(KEY, key(context))
                    .putExtra(READ, if (topic == Topic.Bell) id.toLongOrNull() ?: 0 else 0),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            ),
        )

    private fun one(context: Context, settings: Settings, names: Names, n: Notice) = builder(context, n.topic, n.id, n.to)
        .setContentTitle(names.say(n.title)).setContentText(names.say(n.text.lineSequence().first())).setStyle(Notification.BigTextStyle().bigText(names.say(n.text.take(600)))).apply {
            if (n.course.isNotEmpty()) setSubText(names.course(n.courseId, n.course))
            if (n.time > 0) setWhen(n.time * 1000).setShowWhen(true)
            if (n.until > 0) setTimeoutAfter((n.until * 1000 - System.currentTimeMillis()).coerceAtLeast(60_000))
            if (n.courseId > 0 && n.course.isNotEmpty()) cover(context, settings, n)?.let(::setLargeIcon)
        }.build()

    private fun many(context: Context, topic: Topic, all: List<Notice>): Notification {
        val title = tr("{1}: {2} új", tr(topic.label), all.size)
        val to = when (topic) { Topic.Bell -> "notifications"; Topic.Grades -> "grades"; Topic.Messages -> all.first().to.substringBefore('?'); else -> "" }
        val lines = Notification.InboxStyle().also { style -> all.take(6).forEach { style.addLine(listOf(it.title, it.course).filter(String::isNotEmpty).joinToString(", ")) } }
        if (all.size > 6) lines.setSummaryText(tr("és még {1}", all.size - 6))
        return builder(context, topic, "all", to).setContentTitle(title).setContentText(all.joinToString(", ") { it.title }).setStyle(lines).setNumber(all.size).build()
    }

    /** The course's book, on a square: Android would cut a tall picture. */
    private fun cover(context: Context, settings: Settings, n: Notice): Icon? = runCatching {
        Cover.readFrom(context)
        val book = Cover.of(n.courseId, n.course, settings).picture(108, 144, false, Density(1f)).asAndroidBitmap()
        val square = Bitmap.createBitmap(144, 144, Bitmap.Config.ARGB_8888)
        Canvas(square).drawBitmap(book.copy(Bitmap.Config.ARGB_8888, false), 18f, 0f, null)
        Icon.createWithBitmap(square)
    }.getOrNull()

    fun hide(context: Context, over: List<Pair<Topic, String>>) {
        if (over.isEmpty()) return
        val shown = manager(context).activeNotifications.map { it.tag to it.id }.toSet()
        for ((topic, id) in over) if (topic.id to id.hashCode() in shown) manager(context).cancel(topic.id, id.hashCode())
    }

    fun hide(context: Context, topic: Topic) = manager(context).activeNotifications.filter { it.tag == topic.id }.forEach { manager(context).cancel(it.tag, it.id) }

    /** Only the ones from here: the files that are being downloaded have theirs from Android itself. */
    fun hideAll(context: Context) = Topic.entries.forEach { hide(context, it) }

    // ---- The way back into the app -----------------------------------------------------------

    private fun key(context: Context): String {
        val prefs = context.getSharedPreferences("notices", Context.MODE_PRIVATE)
        return prefs.getString(KEY, null) ?: UUID.randomUUID().toString().also { prefs.edit { putString(KEY, it) } }
    }

    /** Where a notification leads. [read] is the one of Moodle's that the user has read with this, or 0. */
    data class Target(val to: String, val read: Long)

    /** Null when [intent] did not come from one of ours. */
    fun target(context: Context, intent: Intent): Target? = runCatching {
        intent.getStringExtra(TO)?.takeIf { intent.getStringExtra(KEY) == key(context) }?.let { Target(it, intent.getLongExtra(READ, 0)) }
    }.getOrNull()
}
