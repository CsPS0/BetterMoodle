package io.github.csps0.bettermoodle.data

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.PersistableBundle
import android.util.Log
import androidx.core.content.edit
import io.github.csps0.bettermoodle.AppState
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.News
import io.github.csps0.bettermoodle.core.Notice
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Settings
import io.github.csps0.bettermoodle.core.Topic
import io.github.csps0.bettermoodle.core.tr
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject

/**
 * Looks at Moodle from time to time while the app is closed, and notifies about what is new. Moodle can only push to its
 * own app, through a server of its makers, so here the phone asks. Android decides when it may: about every quarter of an
 * hour, and less often when the phone lies still or the app is hardly used.
 *
 * It never signs in or out by itself: with a refused sign-in it says so once, and waits for the user.
 */
object Watch {
    private const val JOB = 1
    private const val SOON = 2
    private const val QUARTER = 15 * 60L
    /** Android is not exact, so a look that comes a little early counts too. */
    private const val EARLY = 5 * 60L
    private const val HOUR = 3600L
    /** Each course is a question of its own, so these are asked less often. */
    private const val COURSES = 12

    /** One look, sign-out or opened list at a time: each reads what is remembered and writes it again. */
    private val lock = Mutex()

    private fun main(context: Context) = context.getSharedPreferences("bettermoodle", Context.MODE_PRIVATE)
    private fun store(context: Context) = context.getSharedPreferences("news", Context.MODE_PRIVATE)
    private fun whose(s: Session) = "${s.site} ${s.userId}"

    private fun read(context: Context, s: Session) =
        store(context).getString("news", null)?.let { runCatching { News.from(JSONObject(it)) }.getOrNull() }?.takeIf { it.whose == whose(s) } ?: News(whose(s))
    private fun write(context: Context, news: News) = store(context).edit { putString("news", news.json().toString()) }

    // ---- When --------------------------------------------------------------------------------

    /** Called when the app starts and whenever something changes that this depends on. */
    fun plan(context: Context, settings: Settings, signedIn: Boolean) {
        val jobs = context.getSystemService(JobScheduler::class.java)
        if (!settings.notify || !signedIn) {
            jobs.cancel(JOB)
            jobs.cancel(SOON)
            alarm(context, null)
        } else if (jobs.getPendingJob(JOB) == null) {
            jobs.schedule(job(context, JOB).setPeriodic(QUARTER * 1000).setPersisted(true).build())
        }
    }

    /** Right away: the user has left the app, where a task may have been handed in, or has turned the notifications on. */
    fun soon(context: Context, settings: Settings, signedIn: Boolean) {
        if (!settings.notify || !signedIn) return
        context.getSystemService(JobScheduler::class.java).schedule(job(context, SOON).setExtras(PersistableBundle().apply { putBoolean("all", true) }).build())
    }

    private fun job(context: Context, id: Int) = JobInfo.Builder(id, ComponentName(context, WatchJob::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)

    /** For the reminders, which must come also between two looks and without a connection. */
    private fun alarm(context: Context, at: Long?) {
        val alarms = context.getSystemService(AlarmManager::class.java)
        val intent = PendingIntent.getBroadcast(context, 0, Intent(context, WatchReceiver::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        if (at == null) alarms.cancel(intent) else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at * 1000, intent)
    }

    // ---- What --------------------------------------------------------------------------------

    /** [all]: the deadlines and the bell also when it is not their time yet. */
    suspend fun look(context: Context, all: Boolean = false, now: Long = Format.now()) = lock.withLock {
        val session = Session.load(main(context)) ?: return@withLock
        val settings = AppState.settingsIn(main(context))
        if (!settings.notify) return@withLock
        AppState.speak(context, settings)
        val news = read(context, session)
        val notices = mutableListOf<Notice>()
        if (news.refused != session.token.hashCode()) try {
            ask(MoodleApi(session.site, session.token), session, settings, news, notices, all, now, AppState.asideIn(main(context), session)::isGone)
            news.refused = 0
        } catch (e: MoodleException) {
            if (e.auth) {
                news.refused = session.token.hashCode()
                notices += Notice(Topic.Bell, "sign-in", tr("Jelentkezz be újra"), tr("Lejárt a bejelentkezésed a Moodle-ban. Amíg nem nyitod meg az alkalmazást, nem jön értesítés."), "")
            }
        }
        // The user may have signed out while Moodle was answering.
        if (Session.load(main(context))?.sameAccount(session) != true) return@withLock
        finish(context, settings, news, notices, now)
        if (settings.updates && Topic.Update in settings.topics) Updates.check(context, now = now)?.let { found ->
            if (Updates.tellOnce(context, found)) Notices.show(context, settings, listOf(Notice(Topic.Update, "update", tr("Új változat: {1}", found), tr("Megjelent egy újabb BetterMoodle. Koppints ide a letöltéséhez."), "update")))
        }
    }

    /** Only the reminders, from what is known. A look that is going on now gives them too, and Android does not let the alarm wait for it. */
    fun remind(context: Context, now: Long = Format.now()) {
        if (!lock.tryLock()) return
        try {
            val session = Session.load(main(context)) ?: return
            val settings = AppState.settingsIn(main(context))
            if (!settings.notify) return
            AppState.speak(context, settings)
            finish(context, settings, read(context, session), mutableListOf(), now)
        } finally {
            lock.unlock()
        }
    }

    private fun finish(context: Context, settings: Settings, news: News, notices: MutableList<Notice>, now: Long) {
        val hours = if (Topic.Soon in settings.topics) settings.remindHours else emptyList()
        notices += news.reminders(hours, now)
        write(context, news)
        Notices.hide(context, news.over)
        Notices.show(context, settings, notices)
        alarm(context, news.nextReminder(hours, now))
    }

    private suspend fun ask(api: MoodleApi, s: Session, settings: Settings, news: News, notices: MutableList<Notice>, all: Boolean, now: Long, gone: (Long) -> Boolean) {
        val on = settings.topics
        Topic.entries.filter { it !in on }.forEach(news::forget)

        /** One part. What the site does not allow must not keep the others from coming, so it only waits for its next turn. */
        suspend fun part(name: String, wanted: Boolean, every: Long, function: String, block: suspend () -> Unit) {
            if (!wanted || !s.has(function) && function !in ALWAYS || !news.isTime(name, now, every - EARLY)) return
            try {
                block()
            } catch (e: MoodleException) {
                if (e.auth || e.network) throw e
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // An answer that makes no sense. On a phone a JSONException is not a RuntimeException, unlike in the tests.
            }
            news.lookedAt(name, now)
        }
        suspend fun ask(q: Query) = api.call(q.function, q.params)
        val urgent = if (all) EARLY else QUARTER

        part("bell", Topic.Bell in on, urgent, "message_popup_get_popup_notifications") {
            notices += news.bell(Parse.notifications(ask(Queries.notifications(s))), gone, Topic.Soon in on)
        }
        part("messages", Topic.Messages in on, QUARTER, "core_message_get_conversations") {
            notices += news.messages(Parse.talks(ask(Queries.talks(s))), s.userId, s.site)
        }
        if (Topic.Soon !in on && Topic.Dates !in on) news.forgetDates()
        part("dates", Topic.Soon in on || Topic.Dates in on, if (all) EARLY else HOUR, "core_calendar_get_action_events_by_timesort") {
            val events = Parse.events(ask(Queries.deadlines()))
            // What Moodle refuses to tell is as if it were not there. Other trouble passes, so what is known stays. The rest comes in any case.
            val longer = try { moreTime(s) { unlessRefused { ask(it) } } } catch (e: MoodleException) { if (e.auth || e.network) throw e else null }
            val fresh = news.dates(events, events.size >= Queries.DEADLINES, now, longer)
            if (Topic.Dates in on) notices += fresh
        }
        part("grades", Topic.Grades in on, HOUR, "gradereport_overview_get_course_grades") {
            val totals = Parse.courseGrades(ask(Queries.allGrades(s)))
            val changed = news.changed(totals)
            val names = if (changed.isEmpty()) emptyMap() else Parse.courses(ask(Queries.courses(s))).associate { it.id to it.name }
            notices += changed.map { id ->
                Notice(Topic.Grades, "$id", tr("Változott a jegyed"), tr("A kurzus eredménye most: {1}", totals[id]), if (s.has("gradereport_user_get_grade_items")) "course/$id?tab=1" else "grades", id, names[id].orEmpty())
            }
            news.sawGrades(totals)
        }
        part("material", Topic.Material in on, 3 * HOUR, "core_course_get_updates_since") {
            val since = news.material ?: return@part news.sawMaterial(emptyMap(), now)
            // The clocks of the phone and the site are never quite the same. What comes twice for this is known by then.
            val courses = Parse.courses(ask(Queries.courses(s))).filter { !it.isPast(now) }.sortedByDescending { it.lastAccess }.take(COURSES)
            val answers = courses.associate { it.id to Parse.changes(ask(Queries.changes(it.id, since - 10 * 60))) }
            for ((id, cmids) in news.changedMaterial(answers)) {
                val modules = Parse.sections(ask(Queries.contents(id))).flatMap { it.modules }.filter { it.id in cmids && it.listed && !it.isText }
                if (modules.isEmpty()) continue
                val course = courses.first { it.id == id }
                val some = modules.take(5).joinToString(", ") { it.name } + if (modules.size > 5) " " + tr("és még {1}", modules.size - 5) else ""
                notices += Notice(Topic.Material, "$id", tr("Új vagy módosult tananyag"), some, modules.singleOrNull()?.let { "module/$id/${it.id}" } ?: "course/$id", id, course.name)
            }
            news.sawMaterial(answers, now)
        }
    }

    /** Every Moodle that lets the app in at all has these; the app's lists use them without asking too. */
    private val ALWAYS = setOf("core_calendar_get_action_events_by_timesort")

    // ---- From the app ------------------------------------------------------------------------

    /** The user sees the bell's list, up to [newest]. */
    suspend fun sawBell(context: Context, session: Session, newest: Long) = lock.withLock {
        Notices.hide(context, Topic.Bell)
        if (!store(context).contains("news")) return@withLock
        write(context, read(context, session).apply { sawBell(newest) })
    }

    /** After signing out, or when the notifications are turned off. */
    suspend fun stop(context: Context) {
        Notices.hideAll(context) // at once; a look that is going on now may still bring some
        lock.withLock {
            store(context).edit { clear() }
            alarm(context, null)
            Notices.hideAll(context)
        }
    }
}

class WatchJob : JobService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val running = mutableMapOf<Int, Job>()

    override fun onStartJob(params: JobParameters): Boolean {
        running[params.jobId] = scope.launch {
            try {
                Watch.look(applicationContext, params.extras.getBoolean("all"))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("BetterMoodle", "The look at Moodle failed", e) // the next one comes anyway; an app that is closed must not crash
            }
            jobFinished(params, false)
        }
        return true
    }

    /** Android wants it to end, for example because the connection is gone. What was not finished comes at the next look. */
    override fun onStopJob(params: JobParameters): Boolean {
        running.remove(params.jobId)?.cancel()
        return false
    }
}

/** The time of a reminder, the phone has started, or the app was updated: Android forgets the alarms at the last two. */
class WatchReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext
        val pending = goAsync()
        CoroutineScope(Dispatchers.Default).launch {
            try {
                val prefs = app.getSharedPreferences("bettermoodle", Context.MODE_PRIVATE)
                Watch.plan(app, AppState.settingsIn(prefs), Session.load(prefs) != null)
                Watch.remind(app)
            } finally {
                pending.finish()
            }
        }
    }
}
