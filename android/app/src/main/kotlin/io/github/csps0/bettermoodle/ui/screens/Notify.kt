package io.github.csps0.bettermoodle.ui.screens

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS
import android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES
import android.provider.Settings.EXTRA_APP_PACKAGE
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import io.github.csps0.bettermoodle.AppState
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Notice
import io.github.csps0.bettermoodle.core.Topic
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.data.Notices
import io.github.csps0.bettermoodle.data.UpdateUi
import io.github.csps0.bettermoodle.data.Updates
import io.github.csps0.bettermoodle.data.message
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CardRow
import io.github.csps0.bettermoodle.ui.Chevron
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.ItemRow
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.MainButton
import io.github.csps0.bettermoodle.ui.Nav
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.SideButton
import io.github.csps0.bettermoodle.ui.Text

/* Notifications on the phone: their settings, and the cards of the first screen that speak of them or of a new version. */

private fun openPhoneSettings(app: AppState) = runCatching {
    app.context.startActivity(Intent(ACTION_APP_NOTIFICATION_SETTINGS).putExtra(EXTRA_APP_PACKAGE, app.context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

/** Turns the notifications on. Since Android 13 the user has to allow them first. */
@Composable
private fun rememberTurnOn(onDone: () -> Unit = {}): () -> Unit {
    val app = LocalApp.current
    val nav = LocalNav.current
    fun on(allowed: Boolean) {
        if (allowed) {
            app.change(app.settings.copy(notify = true, offered = true))
            onDone()
        } else nav.message(tr("Az Android nem engedi az értesítéseket."), tr("Beállítások")) { openPhoneSettings(app) }
    }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { on(Notices.allowed(app.context)) }
    return { if (Notices.allowed(app.context) || Build.VERSION.SDK_INT < 33) on(Notices.allowed(app.context)) else ask.launch(Manifest.permission.POST_NOTIFICATIONS) }
}

@Composable
fun NotifySettingsScreen() = SettingsPage(tr("Értesítések")) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val session = app.session ?: return@SettingsPage
    val s = app.settings
    val turnOn = rememberTurnOn()
    var allowed by remember { mutableStateOf(Notices.allowed(app.context)) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { allowed = Notices.allowed(app.context) } // back from the phone's settings

    Spacer(Modifier.height(14.dp))
    SwitchRow(tr("Értesítések a telefonon"), tr("Akkor is szól, ha az alkalmazás nincs megnyitva."), s.notify) { if (it) turnOn() else app.change(s.copy(notify = false)) }
    if (s.notify && !allowed) {
        Hint(tr("Most hiába van bekapcsolva: az Android nem engedi."))
        SideButton(tr("Engedélyezem"), Modifier.padding(start = 12.dp), Icons.Bell) { openPhoneSettings(app) }
    } else Hint(tr("A telefon körülbelül negyedóránként megkérdezi az iskolád Moodle-oldalát. Hogy pontosan mikor, azt az Android dönti el, ezért egy-egy értesítés késhet. Ha sokat késnek, a telefon beállításaiban vedd ki az alkalmazást az akkumulátorkímélésből."))

    if (s.notify) {
        SectionTitle(tr("Miről szóljon?"))
        val topics = Topic.entries.filter { it != Topic.Messages || session.has("core_message_get_conversations") }.filter { it != Topic.Material || session.has("core_course_get_updates_since") }.filter { it != Topic.Update || s.updates }
        topics.forEachIndexed { i, topic ->
            SwitchRow(tr(topic.label), tr(topic.about), topic in s.topics, i == 0, i == topics.lastIndex) { on -> app.change(s.copy(topics = if (on) s.topics + topic else s.topics - topic)) }
        }
        if (Topic.Soon in s.topics) {
            SectionTitle(tr("Emlékeztető a határidő előtt"))
            OneOf(listOf("3h" to tr("3 órával"), "1d" to tr("1 nappal"), "1d3h" to tr("1 nappal és 3 órával is"), "2d" to tr("2 nappal")), s.remind) { app.change(s.copy(remind = it)) }
            Hint(tr("Amit már beadtál, arról nem szól."))
        }
        SectionTitle(tr("Továbbiak"))
        CardRow(last = false) {
            ItemRow(tr("Próbaértesítés"), subtitle = tr("Így látod, hogy átjutnak-e a telefonon."), icon = Icons.Bell, onClick = {
                Notices.show(app.context, app.settings, listOf(Notice(Topic.Bell, "test", tr("Működnek az értesítések"), tr("Ilyen lesz, ha történik valami a Moodle-ban."), "", time = Format.now())))
            })
        }
        CardRow(first = false, last = false) { ItemRow(tr("Hang és rezgés"), subtitle = tr("A telefon beállításai, fajtánként külön"), icon = Icons.Sliders, onClick = { openPhoneSettings(app) }) { Chevron() } }
        CardRow(first = false) { ItemRow(tr("Mit küldjön a Moodle?"), subtitle = tr("A Moodle saját értesítési beállításai"), icon = Icons.Globe, onClick = { nav.link("${session.site}/message/notificationpreferences.php") }) { Chevron() } }
    }

    SectionTitle(tr("Új változat"))
    SwitchRow(tr("Új változat keresése"), tr("Naponta egyszer megkérdezi a GitHubtól, van-e újabb. Rólad semmit nem küld el."), s.updates) { on ->
        app.change(s.copy(updates = on))
        if (on) app.opened()
    }
}

// ---- Cards on the first screen ---------------------------------------------------------------------

@Composable
private fun Offer(icon: ImageVector, title: String, text: String, yes: String, no: String, onYes: () -> Unit, onNo: () -> Unit) {
    Spacer(Modifier.height(16.dp))
    CardRow {
        Row(Modifier.padding(start = 14.dp, top = 14.dp, end = 14.dp)) {
            Icon(icon, null, Modifier.padding(top = 1.dp).size(20.dp), tint = Bm.colors.accent)
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text(title, style = Bm.type.titleSmall, color = Bm.colors.text)
                Text(text, Modifier.padding(top = 2.dp), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
            }
        }
        Row(Modifier.padding(start = 12.dp, top = 10.dp, bottom = 12.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            SideButton(yes, onClick = onYes)
            TextButton(onNo, Modifier.heightIn(min = 48.dp)) { Text(no, style = Bm.type.labelLarge, color = Bm.colors.secondary) }
        }
    }
}

private fun openInstallSettings(app: AppState, nav: Nav) = try {
    app.context.startActivity(
        Intent(ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${app.context.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
} catch (_: Exception) {
    nav.message(tr("A telepítési beállításokat nem sikerült megnyitni."))
}

@Composable
internal fun NewVersion(version: String) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val again = remember { Updates.mustReinstall(app.context) }
    if (again) {
        return Offer(
            Icons.Download, tr("Új változat: {1}", version),
            tr("A régi alkalmazást előbb el kell távolítanod, mert az új más aláírással készült. Utána újra be kell jelentkezned. A letöltött fájljaid megmaradnak."),
            tr("Letöltöm"), tr("Most nem"), { nav.external(Updates.PAGE) }, app::leaveUpdate,
        )
    }
    val updater = app.updater
    val state = updater.state
    val size = updater.size
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { updater.onResume() }

    val failed = state is UpdateUi.Failed
    Spacer(Modifier.height(16.dp))
    CardRow {
        Row(Modifier.padding(start = 14.dp, top = 14.dp, end = 14.dp)) {
            Icon(
                if (failed) Icons.Alert else Icons.Download, null,
                Modifier.padding(top = 1.dp).size(20.dp),
                tint = if (failed) Bm.colors.danger else Bm.colors.accent,
            )
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text(tr("Új változat: {1}", version), style = Bm.type.titleSmall, color = Bm.colors.text)
                when (state) {
                    UpdateUi.Idle -> {
                        val sizeText = Format.size(size)
                        val body = if (sizeText.isNotEmpty()) tr("Az alkalmazás letölti és telepíti ({1}).", sizeText) else tr("Az alkalmazás letölti és telepíti.")
                        Text(body, Modifier.padding(top = 2.dp), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                    }
                    UpdateUi.NeedPermission -> Text(
                        tr("A frissítéshez engedélyezd a telefon beállításaiban, hogy az alkalmazás telepíthessen."),
                        Modifier.padding(top = 2.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        style = Bm.type.bodyMedium, color = Bm.colors.secondary,
                    )
                    UpdateUi.Checking -> Text(
                        tr("Frissítés előkészítése…"),
                        Modifier.padding(top = 2.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        style = Bm.type.bodyMedium, color = Bm.colors.secondary,
                    )
                    is UpdateUi.Downloading -> {
                        val pct = state.progress?.let { (it * 100).toInt() }
                        val totalText = Format.size(if (state.total > 0L) state.total else size)
                        val label = when {
                            pct != null && totalText.isNotEmpty() -> "${tr("Letöltés, {1}%", pct)} ($totalText)"
                            pct != null -> tr("Letöltés, {1}%", pct)
                            else -> tr("Letöltés|folyamatban")
                        }
                        Text(label, Modifier.padding(top = 2.dp), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                    }
                    UpdateUi.Verifying -> Text(
                        tr("Csomag ellenőrzése…"),
                        Modifier.padding(top = 2.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        style = Bm.type.bodyMedium, color = Bm.colors.secondary,
                    )
                    is UpdateUi.Installing -> Text(
                        tr("Telepítés…"),
                        Modifier.padding(top = 2.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        style = Bm.type.bodyMedium, color = Bm.colors.secondary,
                    )
                    is UpdateUi.Failed -> Text(
                        state.problem.message(),
                        Modifier.padding(top = 2.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        style = Bm.type.bodyMedium, color = Bm.colors.danger,
                    )
                }
            }
        }
        val barMod = Modifier.fillMaxWidth().padding(start = 14.dp, end = 14.dp, top = 12.dp)
        when (state) {
            is UpdateUi.Downloading -> {
                val p = state.progress
                if (p != null) {
                    val desc = tr("Letöltés, {1}%", (p * 100).toInt())
                    LinearProgressIndicator({ p }, barMod.semantics { contentDescription = desc })
                } else {
                    val desc = tr("Letöltés|folyamatban")
                    LinearProgressIndicator(barMod.semantics { contentDescription = desc })
                }
            }
            UpdateUi.Checking -> LinearProgressIndicator(barMod.semantics { contentDescription = tr("Frissítés előkészítése…") })
            UpdateUi.Verifying -> LinearProgressIndicator(barMod.semantics { contentDescription = tr("Csomag ellenőrzése…") })
            is UpdateUi.Installing -> LinearProgressIndicator(barMod.semantics { contentDescription = tr("Telepítés…") })
            else -> Unit
        }
        FlowRow(
            Modifier.padding(start = 12.dp, end = 12.dp, top = 10.dp, bottom = 12.dp),
            Arrangement.spacedBy(6.dp),
            Arrangement.spacedBy(4.dp),
        ) {
            when (state) {
                UpdateUi.Idle -> {
                    MainButton(tr("Frissítés")) { updater.start() }
                    TextButton(app::leaveUpdate, Modifier.heightIn(min = 48.dp)) { Text(tr("Most nem"), style = Bm.type.labelLarge, color = Bm.colors.secondary) }
                }
                UpdateUi.NeedPermission -> {
                    MainButton(tr("Beállítások")) { openInstallSettings(app, nav) }
                    TextButton(updater::cancel, Modifier.heightIn(min = 48.dp)) { Text(tr("Mégse"), style = Bm.type.labelLarge, color = Bm.colors.secondary) }
                }
                UpdateUi.Checking, is UpdateUi.Downloading, UpdateUi.Verifying, is UpdateUi.Installing -> {
                    TextButton(updater::cancel, Modifier.heightIn(min = 48.dp)) { Text(tr("Mégse"), style = Bm.type.labelLarge, color = Bm.colors.secondary) }
                }
                is UpdateUi.Failed -> {
                    MainButton(tr("Újra")) { updater.start() }
                    SideButton(tr("Letöltés a GitHubról"), icon = Icons.External) { nav.external(Updates.PAGE) }
                    TextButton(app::leaveUpdate, Modifier.heightIn(min = 48.dp)) { Text(tr("Most nem"), style = Bm.type.labelLarge, color = Bm.colors.secondary) }
                }
            }
        }
    }
}

@Composable
internal fun OfferNotifications() {
    val app = LocalApp.current
    val nav = LocalNav.current
    val turnOn = rememberTurnOn { nav.message(tr("Bekapcsolva. A beállításokban kiválaszthatod, miről szóljon."), tr("Beállítások")) { nav.go("settings/notify") } }
    Offer(Icons.Bell, tr("Szóljon a telefon?"), tr("Közelgő határidők, új feladatok, jegyek és üzenetek, akkor is, ha az alkalmazás nincs megnyitva."), tr("Bekapcsolom"), tr("Nem kell"), turnOn) {
        app.change(app.settings.copy(offered = true))
        nav.message(tr("Rendben. A beállításokban később is bekapcsolhatod."))
    }
}
