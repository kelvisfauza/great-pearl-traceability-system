package expo.modules.lockscreencall

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/** Watches how the app's screen was opened, so a launch made by an incoming call shows over the lock at once. */
class LockScreenCallPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> {
    return listOf(
      object : ReactActivityLifecycleListener {
        override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
          CallScreen.remember(activity)
          CallScreen.launched(activity, activity.intent)
        }

        override fun onResume(activity: Activity) {
          CallScreen.remember(activity)
          CallScreen.inFront = true
        }

        override fun onPause(activity: Activity) {
          CallScreen.inFront = false
        }

        override fun onNewIntent(intent: Intent?): Boolean {
          val activity = CallScreen.current()
          if (activity != null) CallScreen.launched(activity, intent)
          return false
        }
      }
    )
  }
}
