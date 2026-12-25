package io.github.csps0.bettermoodle.ui.screens

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.BuildConfig
import io.github.csps0.bettermoodle.core.Report
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.Look
import io.github.csps0.bettermoodle.ui.MainButton
import io.github.csps0.bettermoodle.ui.SideButton
import io.github.csps0.bettermoodle.ui.Text

/** GitHub shows a report to everybody and needs an account, so it can also be sent to somebody. Works before signing in too. */
@Composable
fun ReportDialog(onClose: () -> Unit) {
    val app = LocalApp.current
    val browser = LocalUriHandler.current
    val send = rememberSender()
    val phone = "Android ${Build.VERSION.RELEASE}, ${Build.MANUFACTURER.replaceFirstChar(Char::uppercaseChar)} ${Build.MODEL}"
    val report = Report.text(BuildConfig.VERSION_NAME, phone, app.settings.themeNow(isSystemInDarkTheme()), app.look == Look.Eredeti)
    AlertDialog(
        onDismissRequest = onClose, containerColor = Bm.colors.elevated,
        title = { Text(tr("Hibabejelentés"), style = Bm.type.titleMedium) },
        text = {
            Column(Modifier.width(dialogWidth).verticalScroll(rememberScrollState()), Arrangement.spacedBy(10.dp)) {
                Text(
                    tr("A GitHubon bárki láthatja, amit írsz, ezért neveket ne írj bele, és a képeken is takard ki őket. Ha nincs ott fiókod, küldd el annak, akitől a BetterMoodle-t kaptad."),
                    style = Bm.type.bodyMedium, color = Bm.colors.text,
                )
                MainButton(tr("Bejelentés a GitHubon"), Modifier.fillMaxWidth(), Icons.External) {
                    try {
                        browser.openUri(Report.address(report))
                        onClose()
                    } catch (e: IllegalArgumentException) { // no browser on the phone
                        onClose()
                        send(report)
                    }
                }
                SideButton(tr("Küldés üzenetben"), Modifier.fillMaxWidth(), Icons.Forum) { onClose(); send(report) }
                Text(tr("A változat, a telefonod típusa, a nyelv és a téma kerül bele. A neved, az iskolád címe és a kurzusaid nem."), style = Bm.type.bodySmall, color = Bm.colors.muted)
            }
        },
        confirmButton = { TextButton(onClose) { Text(tr("Mégse"), color = Bm.colors.secondary) } },
    )
}
