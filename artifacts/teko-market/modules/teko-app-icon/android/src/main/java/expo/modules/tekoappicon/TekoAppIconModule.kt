package expo.modules.tekoappicon

import android.content.ComponentName
import android.content.pm.PackageManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TekoAppIconModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TekoAppIcon")

    Function("getSupportedIconIds") {
      val context = appContext.reactContext ?: return@Function listOf("classic-green")
      val resourceId = context.resources.getIdentifier("teko_app_icon_ids", "array", context.packageName)
      if (resourceId == 0) return@Function listOf("classic-green")
      context.resources.getStringArray(resourceId).toList()
    }

    Function("getCurrentIconId") {
      val context = appContext.reactContext ?: return@Function "classic-green"
      val supported = supportedIds(context)
      supported.firstOrNull { iconId ->
        context.packageManager.getComponentEnabledSetting(componentFor(context, iconId)) !=
          PackageManager.COMPONENT_ENABLED_STATE_DISABLED
      } ?: "classic-green"
    }

    AsyncFunction("setIcon") { iconId: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("TEKO application context is unavailable.")
      val supported = supportedIds(context)
      if (!supported.contains(iconId)) {
        throw IllegalArgumentException("This TEKO build does not include the requested launcher icon.")
      }
      val packageManager = context.packageManager
      val flags = PackageManager.DONT_KILL_APP
      for (candidate in supported) {
        val state = if (candidate == iconId) {
          PackageManager.COMPONENT_ENABLED_STATE_ENABLED
        } else {
          PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        }
        packageManager.setComponentEnabledSetting(componentFor(context, candidate), state, flags)
      }
      iconId
    }
  }

  private fun supportedIds(context: android.content.Context): List<String> {
    val resourceId = context.resources.getIdentifier("teko_app_icon_ids", "array", context.packageName)
    if (resourceId == 0) return listOf("classic-green")
    return context.resources.getStringArray(resourceId).toList()
  }

  private fun componentFor(context: android.content.Context, iconId: String): ComponentName {
    val className = when (iconId) {
      "classic-green" -> "TekoLauncherClassicGreen"
      "black" -> "TekoLauncherBlack"
      "white" -> "TekoLauncherWhite"
      "special" -> "TekoLauncherSpecial"
      "promotional" -> "TekoLauncherPromotional"
      else -> throw IllegalArgumentException("Unknown TEKO launcher icon.")
    }
    return ComponentName(context.packageName, "${context.packageName}.$className")
  }
}
