plugins {
    id("com.android.application") version "9.2.1" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.2.10" apply false
}

// Each product owns its APKs and generated resources, even when builds run together.
subprojects {
    layout.buildDirectory.set(rootProject.layout.projectDirectory.dir("$name/build"))
}
