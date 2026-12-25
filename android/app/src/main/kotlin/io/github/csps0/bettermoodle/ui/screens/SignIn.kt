package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.R
import io.github.csps0.bettermoodle.core.Lang
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.PublicConfig
import io.github.csps0.bettermoodle.core.Site
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.Choice
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.MainButton
import io.github.csps0.bettermoodle.ui.Notice
import io.github.csps0.bettermoodle.ui.SideButton
import io.github.csps0.bettermoodle.ui.Text
import kotlinx.coroutines.launch

@Composable
fun SignInScreen() {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()
    val browser = LocalUriHandler.current
    var address by rememberSaveable { mutableStateOf(app.lastSite.orEmpty()) }
    // The address is asked only once: next time the app starts at the name and password.
    var site by rememberSaveable { mutableStateOf(app.lastSite) }
    var config by remember { mutableStateOf<PublicConfig?>(null) }
    var user by rememberSaveable { mutableStateOf(app.login.username.orEmpty()) }
    var password by remember { mutableStateOf("") }
    var keepPassword by rememberSaveable { mutableStateOf(true) }
    var showPassword by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var reporting by remember { mutableStateOf(false) }

    fun run(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        app.signInMessage = null
        scope.launch {
            try {
                block()
            } catch (e: MoodleException) {
                app.signInMessage = e.message
            } finally {
                busy = false
            }
        }
    }

    // For a remembered address: its name, and whether it wants a browser sign-in.
    LaunchedEffect(Unit) {
        site?.let { root -> if (config == null) config = try { MoodleApi.publicConfig(root) } catch (e: MoodleException) { null } }
    }

    fun findSite() = run {
        val root = Site.normalise(address)
            ?: throw MoodleException("badsite", tr("Ez nem jó cím. Írd be úgy, ahogy a böngészőben látod, például moodle.iskola.hu"))
        val c = try {
            MoodleApi.publicConfig(root)
        } catch (e: MoodleException) {
            if (e.network || e.code == "redirect" || e.code == "http404" || e.code == "invalidresponse") throw e
            null // reachable, but it does not describe itself: let the sign-in tell
        }
        if (c != null && !c.mobileEnabled) throw MoodleException("off", MoodleApi.messageFor("servicenotavailable", ""))
        config = c
        site = root
        address = root.removePrefix("https://")
    }

    fun signIn() = run {
        if (user.isBlank() || password.isEmpty()) throw MoodleException("empty", tr("Írd be a felhasználóneved és a jelszavad."))
        app.signIn(site!!, user.trim(), password, keepPassword)
    }

    Column(
        Modifier.fillMaxSize().background(Bm.colors.canvas).safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Column(Modifier.widthIn(max = 420.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Image(
                painterResource(R.drawable.ic_launcher_foreground), null,
                Modifier.size(64.dp).clip(RoundedCornerShape(16.dp)).background(Color(0xFF09090B)),
            )
            val current = site
            if (current == null) {
                Text(tr("Melyik Moodle-t használod?"), style = Bm.type.headlineMedium, color = Bm.colors.text)
                Text(tr("Másold be az iskolád Moodle-címét. Bármelyik oldal linkje jó."), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                Field(
                    address, { address = it }, tr("Moodle-cím"), placeholder = tr("moodle.iskola.hu"),
                    options = KeyboardOptions(KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go), onDone = ::findSite,
                )
                Message()
                MainButton(tr("Tovább"), Modifier.fillMaxWidth(), busy = busy, enabled = address.isNotBlank(), onClick = ::findSite)
            } else {
                Text(config?.siteName?.ifEmpty { null } ?: tr("Bejelentkezés"), style = Bm.type.headlineMedium, color = Bm.colors.text)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(current.removePrefix("https://"), Modifier.weight(1f), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                    TextButton({ site = null; config = null; app.signInMessage = null }) { Text(tr("Másik cím"), color = Bm.colors.accent) }
                }
                val browserFirst = config?.browserLogin == true
                fun browserSignIn() = try {
                    browser.openUri(app.startBrowserSignIn(current, config))
                } catch (e: IllegalArgumentException) { // how Compose reports that no app can open it
                    app.signInMessage = tr("Nem található böngésző a telefonon, amely megnyithatná a bejelentkezést.")
                }
                if (browserFirst) {
                    Text(tr("Ez az iskola a böngészőben jelentkeztet be. Utána visszakerülsz ide."), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                    Message()
                    MainButton(tr("Bejelentkezés a böngészőben"), Modifier.fillMaxWidth(), Icons.External, busy = app.signingIn, onClick = ::browserSignIn)
                } else {
                    Field(
                        user, { user = it }, tr("Felhasználónév"), modifier = Modifier.semantics { contentType = ContentType.Username },
                        options = KeyboardOptions(KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                    )
                    Field(
                        password, { password = it }, tr("Jelszó"), modifier = Modifier.semantics { contentType = ContentType.Password },
                        options = KeyboardOptions(KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Password, imeAction = ImeAction.Go), onDone = ::signIn,
                        transformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        trailing = { IconAction(Icons.Eye, if (showPassword) tr("Jelszó elrejtése") else tr("Jelszó megjelenítése"), if (showPassword) Bm.colors.accent else Bm.colors.muted) { showPassword = !showPassword } },
                    )
                    Row(
                        Modifier.fillMaxWidth().clip(Bm.shape).toggleable(keepPassword, role = Role.Checkbox) { keepPassword = it }.padding(vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Checkbox(keepPassword, null, Modifier.padding(horizontal = 12.dp))
                        Column {
                            Text(tr("Jelszó megjegyzése"), style = Bm.type.bodyMedium, color = Bm.colors.text)
                            Text(tr("Titkosítva, csak ezen a telefonon. Kijelentkezéskor törlődik."), style = Bm.type.bodySmall, color = Bm.colors.muted)
                        }
                    }
                    Message()
                    MainButton(tr("Bejelentkezés"), Modifier.fillMaxWidth(), busy = busy || app.signingIn, onClick = ::signIn)
                    SideButton(tr("Microsoft, Google vagy más iskolai fiók"), Modifier.fillMaxWidth(), Icons.External, onClick = ::browserSignIn)
                }
            }
            Choice(Lang.ALL, Lang.id, Modifier.padding(top = 18.dp)) { app.signInMessage = null; app.change(app.settings.copy(language = it)) }
            TextButton({ reporting = true }, Modifier.align(Alignment.CenterHorizontally)) { Text(tr("Hibabejelentés"), color = Bm.colors.secondary) }
        }
    }
    if (reporting) ReportDialog { reporting = false }
}

@Composable
private fun Message() {
    LocalApp.current.signInMessage?.let { Text(it, style = Bm.type.bodyMedium, color = Bm.colors.danger) }
}

@Composable
fun Field(
    value: String, onChange: (String) -> Unit, label: String, modifier: Modifier = Modifier, placeholder: String? = null,
    options: KeyboardOptions = KeyboardOptions.Default, onDone: () -> Unit = {}, singleLine: Boolean = true, minLines: Int = 1, maxLines: Int = if (singleLine) 1 else Int.MAX_VALUE,
    transformation: VisualTransformation = VisualTransformation.None, trailing: (@Composable () -> Unit)? = null,
) = OutlinedTextField(
    value, onChange, modifier.fillMaxWidth(), label = { Text(label) }, placeholder = placeholder?.let { { Text(it, color = Bm.colors.muted) } },
    singleLine = singleLine, minLines = minLines, maxLines = maxLines, keyboardOptions = options, visualTransformation = transformation, trailingIcon = trailing,
    keyboardActions = if (options.imeAction == ImeAction.Go) KeyboardActions(onGo = { onDone() }) else KeyboardActions.Default,
    shape = Bm.shape, textStyle = Bm.type.bodyLarge,
    colors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = Bm.colors.accent, unfocusedBorderColor = Bm.colors.lineStrong, focusedLabelColor = Bm.colors.accent,
        unfocusedLabelColor = Bm.colors.muted, cursorColor = Bm.colors.accent,
        focusedContainerColor = Bm.colors.surface, unfocusedContainerColor = Bm.colors.surface,
    ),
)
