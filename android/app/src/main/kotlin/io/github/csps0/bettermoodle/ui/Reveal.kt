package io.github.csps0.bettermoodle.ui

import android.animation.ValueAnimator
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlin.math.hypot

/** Makes a change of the colours. On the settings screens it grows as a circle from where the finger was. */
val LocalReveal = staticCompositionLocalOf<(() -> Unit) -> Unit> { { change -> change() } }

/** Everything in it changes its colours like paint that spreads: the new ones in the circle, a picture of the old ones around it. */
@Composable
fun Revealing(content: @Composable () -> Unit) {
    val layer = rememberGraphicsLayer()
    val scope = rememberCoroutineScope()
    val grown = remember { Animatable(0f) }
    var before by remember { mutableStateOf<ImageBitmap?>(null) }
    var finger by remember { mutableStateOf(Offset.Zero) }
    val running = remember { arrayOfNulls<Job>(1) }

    fun reveal(change: () -> Unit) {
        running[0]?.cancel()
        if (!ValueAnimator.areAnimatorsEnabled()) {
            before = null
            return change()
        }
        running[0] = scope.launch {
            try {
                before = runCatching { layer.toImageBitmap() }.getOrNull()
                grown.snapTo(0f)
                change()
                // Every screen part takes its new colours in the next frame, which is a long one. The circle waits for it.
                repeat(2) { withFrameNanos {} }
                if (before != null) grown.animateTo(1f, tween(520, easing = FastOutSlowInEasing))
            } finally {
                before = null
            }
        }
    }

    CompositionLocalProvider(LocalReveal provides ::reveal) {
        Box(
            Modifier.fillMaxSize().pointerInput(Unit) {
                awaitPointerEventScope { while (true) awaitPointerEvent(PointerEventPass.Initial).changes.firstOrNull()?.let { finger = it.position } }
            }.drawWithContent {
                val old = before
                if (old == null) {
                    layer.record { this@drawWithContent.drawContent() }
                    return@drawWithContent drawLayer(layer)
                }
                drawContent()
                val radius = grown.value * hypot(maxOf(finger.x, size.width - finger.x), maxOf(finger.y, size.height - finger.y))
                clipPath(Path().apply { addOval(Rect(finger, radius)) }, ClipOp.Difference) { drawImage(old) }
            },
        ) { content() }
    }
}
