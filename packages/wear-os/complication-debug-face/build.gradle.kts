plugins {
    id("com.android.application")
}

val identity = groovy.json.JsonSlurper().parse(rootProject.file("../mobile/product.json")) as Map<*, *>
val navigator = identity["slug"] == "navigator"

android {
    enableKotlin = false
    namespace = "org.driversagainstflock.watch.debugface"
    compileSdk = 37

    defaultConfig {
        applicationId = if (navigator) "org.layeredtech.navigator.debugface" else "org.driversagainstflock.watch.debugface"
        minSdk = 33
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
    }

    buildTypes {
        debug {
            isMinifyEnabled = true
            isShrinkResources = false
        }
    }
}

androidComponents {
    beforeVariants(selector().withBuildType("release")) { it.enable = false }
}

if (navigator) {
    val faceResources = layout.buildDirectory.dir("generated/navigatorFace")
    val generateFace by tasks.registering(Copy::class) {
        from("src/main/res") { include("raw/watchface.xml", "values/strings.xml") }
        into(faceResources)
        filter { line: String ->
            line.replace(Regex("com\\.anonymous\\.drivefree(?:\\.dev)?/"), "org.layeredtech.navigator/")
                .replace("DAF", "Navigator")
                .replace("#1FBF6B", "#82AB94")
                .replace("#1F1F1F", "#2E2E2C")
                .replace("#B3B3B3", "#B1B1AC")
        }
    }
    android.sourceSets.getByName("debug").res.srcDir(faceResources.get().asFile)
    tasks.matching { it.name == "preDebugBuild" }.configureEach { dependsOn(generateFace) }
}
