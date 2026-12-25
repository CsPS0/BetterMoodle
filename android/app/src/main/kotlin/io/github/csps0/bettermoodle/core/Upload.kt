package io.github.csps0.bettermoodle.core

import java.io.File

/** One file of an assignment being edited: already handed in, or freshly picked. */
sealed interface WorkFile {
    val name: String
    val size: Long

    data class Existing(val file: RemoteFile, val keep: Boolean = true) : WorkFile {
        override val name get() = file.name
        override val size get() = file.size
    }

    data class Added(override val name: String, val file: File) : WorkFile {
        override val size get() = file.length()
    }
}

object Upload {
    /** What will be in the submission after saving. */
    fun kept(files: List<WorkFile>) = files.filter { it is WorkFile.Added || it is WorkFile.Existing && it.keep }

    /** The reason these files cannot be handed in, or null. Moodle's upload does not check most of this itself. */
    fun problem(a: Assignment, files: List<WorkFile>, text: String): String? {
        val kept = kept(files)
        if (kept.isEmpty() && text.isBlank()) return if (a.fileEnabled) tr("Adj hozzá legalább egy fájlt.") else tr("Írd be a megoldásod.")
        if (a.maxFiles > 0 && kept.size > a.maxFiles) return tr("Legfeljebb {1} fájlt adhatsz be.", a.maxFiles)
        kept.groupBy { it.name }.values.firstOrNull { it.size > 1 }?.let { return tr("Két fájlnak ugyanaz a neve: {1}", it.first().name) }
        val added = kept.filterIsInstance<WorkFile.Added>()
        added.firstOrNull { a.maxBytes > 0 && it.size > a.maxBytes }?.let {
            return tr("Túl nagy fájl: {1} (legfeljebb {2})", it.name, Format.size(a.maxBytes))
        }
        // Only plain extensions can be checked here; Moodle's type groups ("document") are left to the server.
        if (a.types.isNotEmpty() && a.types.all { it.startsWith(".") }) {
            added.firstOrNull { f -> a.types.none { f.name.endsWith(it, ignoreCase = true) } }?.let {
                return tr("Nem megengedett fájltípus: {1} (megengedett: {2})", it.name, a.types.joinToString(", "))
            }
        }
        return null
    }

    fun limits(a: Assignment): String = listOfNotNull(
        if (a.maxFiles > 0) tr("legfeljebb {1} fájl", a.maxFiles) else null,
        if (a.maxBytes > 0) tr("fájlonként {1}", Format.size(a.maxBytes)) else null,
        if (a.types.isNotEmpty()) a.types.joinToString(", ") else null,
    ).joinToString(", ").replaceFirstChar { it.uppercase() }
}
