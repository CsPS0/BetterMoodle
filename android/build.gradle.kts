plugins {
    id("com.android.application") version "9.5.2" apply false
    // AGP compiles Kotlin itself; this only raises the compiler to the Compose plugin's version.
    id("org.jetbrains.kotlin.android") version "2.5.0" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.5.0" apply false
}
