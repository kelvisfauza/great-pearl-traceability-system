package expo.modules.lockscreencall

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LockScreenCallModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LockScreenCall")

    // True while a call is ringing or in progress: the call screen may then show over the lock screen.
    AsyncFunction("setOverLock") { on: Boolean ->
      val activity = appContext.currentActivity ?: CallScreen.current()
      activity?.runOnUiThread { CallScreen.claim(activity, on) }
    }

    // Whether the phone lets the app open its call screen over the lock screen.
    AsyncFunction<Boolean>("isAllowed") {
      val context = appContext.reactContext
      if (context == null) false else CallScreen.allowed(context)
    }

    // Opens the phone's own setting for it (Android 14 and newer).
    AsyncFunction<Unit>("openSetting") {
      val context = appContext.reactContext
      if (context != null && Build.VERSION.SDK_INT >= 34) {
        val intent = Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + context.packageName))
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
      }
    }
  }
}
