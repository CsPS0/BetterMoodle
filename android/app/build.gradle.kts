import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Single source of truth: the extension manifest (the release workflow stamps it from the git tag).
// Read through a provider: otherwise the configuration cache keeps the old version when the file changes.
val manifest = JsonSlurper().parseText(providers.fileContents(rootProject.layout.projectDirectory.file("../extension/manifest.json")).asText.get()) as Map<*, *>
val extVersion = manifest["version"] as String
val (vMajor, vMinor, vPatch) = extVersion.split(".").map { it.toInt() }

android {
    namespace = "io.github.csps0.bettermoodle"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.csps0.bettermoodle"
        minSdk = 29
        targetSdk = 36
        versionName = extVersion
        versionCode = vMajor * 10000 + vMinor * 100 + vPatch
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    buildTypes {
        // Installs next to a released app, which is signed with another key.
        debug {
            applicationIdSuffix = ".teszt"
        }
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    testOptions {
        unitTests.isIncludeAndroidResources = true
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2026.06.00")
    implementation(composeBom)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("androidx.navigation:navigation-compose:2.9.8")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.media3:media3-exoplayer:1.11.2")
    implementation("androidx.media3:media3-ui:1.11.2")
    // Streams (.m3u8, .mpd): without these the player crashes on them.
    implementation("androidx.media3:media3-exoplayer-hls:1.11.2")
    implementation("androidx.media3:media3-exoplayer-dash:1.11.2")

    testImplementation(composeBom)
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.18.1")
    testImplementation("androidx.compose.ui:ui-test-junit4")
    testImplementation("org.json:json:20250517")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
