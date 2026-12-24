package io.github.csps0.bettermoodle.data

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.csps0.bettermoodle.core.Submission
import io.github.csps0.bettermoodle.core.WorkFile
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel

/**
 * An answer the user is putting together, with the work running for it. [base] is the submission it
 * starts from: Moodle replaces all files at once, so saving on top of an older one would delete
 * whatever was added elsewhere since.
 */
class Edit(base: Submission) {
    var base by mutableStateOf(base)
        private set
    var files by mutableStateOf(existing(base))
        private set
    var text by mutableStateOf("")
        private set

    /** The filled draft area that waits for the user's confirmation. */
    var draft by mutableStateOf<Long?>(null)
    var progress by mutableStateOf<Float?>(null)
    var saving by mutableStateOf(false)

    /** The submission changed on Moodle while the user was working on it. */
    var moved by mutableStateOf(false)

    val scope: CoroutineScope = MainScope()
    val busy get() = progress != null || saving
    val changed get() = files.any { it is WorkFile.Added || it is WorkFile.Existing && !it.keep } || text.isNotBlank()

    fun change(files: List<WorkFile> = this.files, text: String = this.text) {
        this.files = files
        this.text = text
        draft = null
    }

    /** Continues on top of [now], keeping what the user added and took out. True when it differs from [base]. */
    fun rebase(now: Submission): Boolean {
        val differs = now.files != base.files || now.text != base.text
        if (differs) {
            if (changed) moved = true
            val removed = files.filterIsInstance<WorkFile.Existing>().filter { !it.keep }.map { it.file }
            change(now.files.map { WorkFile.Existing(it, it !in removed) } + files.filterIsInstance<WorkFile.Added>())
        }
        base = now
        return differs
    }

    /** Handed in: start over from what Moodle has. */
    fun finish() {
        files.forEach { if (it is WorkFile.Added) it.file.parentFile?.deleteRecursively() }
        moved = false
        change(existing(base), "")
    }

    fun stop() = scope.cancel()

    private companion object {
        fun existing(s: Submission): List<WorkFile> = s.files.map { WorkFile.Existing(it) }
    }
}
