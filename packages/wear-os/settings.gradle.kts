pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = if (rootDir.parentFile.name == "navigator") "NavigatorWatch" else "DAFWatch"
val sharedWear = file("../../../packages/wear-os")
include(":app")
include(":complication-debug-face")
project(":app").projectDir = sharedWear.resolve("app")
project(":complication-debug-face").projectDir = sharedWear.resolve("complication-debug-face")
