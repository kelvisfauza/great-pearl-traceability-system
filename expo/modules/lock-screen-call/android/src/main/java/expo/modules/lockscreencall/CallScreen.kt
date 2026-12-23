package expo.modules.lockscreencall

import android.app.Activity
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import java.lang.ref.WeakReference

/**
 * Shows the app over the lock screen for an incoming call, and only for that.
 *
 * The app is never left open over a locked phone: the lock comes back when the app says the call is over,
 * and by itself after a minute if the app never says anything.
 */
internal object CallScreen {
  /** Marks the launch that an incoming call made. */
  const val EXTRA = "lovIncomingCall"
  private const val CHANNEL = "call-screen"
  private const val TAG = "call-screen"
  private const val ID = 7301
  private const val ALERT_FOR_MS = 45_000L
  private const val UNCLAIMED_FOR_MS = 60_000L
  // How long the ringing alert is waited for before the app is brought up.
  private const val ALERT_WAIT_MS = 3_000L
  private const val ALERT_LOOK_EVERY_MS = 100L

  /** True while the app's own screen is in front; it then shows and rings the call itself. */
  @Volatile
  var inFront = false

  private val main = Handler(Looper.getMainLooper())
  private var shown = WeakReference<Activity>(null)
  // Set once the app itself decides when the lock returns.
  private var claimed = false
  private val giveBack = Runnable {
    if (!claimed) shown.get()?.let { overLock(it, false) }
  }

  /** The alert is a call: the notifications module draws it with Answer and Decline under this category. */
  fun isCall(data: Map<String, String>): Boolean = data["categoryId"] == "call"

  /** Only a locked or dark phone needs the screen opened; an unlocked one already shows the alert on top. */
  fun shouldOpen(context: Context): Boolean {
    val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
    val power = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    return keyguard?.isKeyguardLocked == true || power?.isInteractive == false
  }

  /**
   * Waits until the ringing alert for this call is showing. The notifications module posts it a moment after
   * the push arrives, and only while the app is not in front: bringing the app up before that would leave the
   * locked phone silent until the app had started and found the call. Called off the main thread.
   */
  fun waitForAlert(context: Context, tag: String?): Boolean {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return false
    if (tag == null) return false
    val until = System.currentTimeMillis() + ALERT_WAIT_MS
    while (System.currentTimeMillis() < until) {
      if (inFront) return false
      val showing = try {
        manager.activeNotifications.any { it.tag == tag }
      } catch (failure: Throwable) {
        false
      }
      if (showing) return true
      try {
        Thread.sleep(ALERT_LOOK_EVERY_MS)
      } catch (stopped: InterruptedException) {
        return false
      }
    }
    return false
  }

  /** Whether the phone lets this app open a screen over the lock (a setting on Android 14 and newer). */
  fun allowed(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < 34) return true
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    return manager?.canUseFullScreenIntent() ?: false
  }

  /** Asks the phone to bring the app up over the lock screen. It makes no sound: the call alert already rings. */
  fun open(context: Context, title: String?, text: String?) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    val component = context.packageManager.getLaunchIntentForPackage(context.packageName)?.component ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(CHANNEL, "Call screen on a locked phone", NotificationManager.IMPORTANCE_HIGH)
      channel.setSound(null, null)
      channel.enableVibration(false)
      channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      manager.createNotificationChannel(channel)
    }
    val launch = Intent()
    launch.component = component
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    launch.putExtra(EXTRA, true)
    val pending = PendingIntent.getActivity(context, ID, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val notification = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(title ?: "Incoming call")
      .setContentText(text ?: "Open to answer")
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setAutoCancel(true)
      .setTimeoutAfter(ALERT_FOR_MS)
      .setContentIntent(pending)
      .setFullScreenIntent(pending, true)
      .build()
    manager.notify(TAG, ID, notification)
  }

  fun dismiss(context: Context) {
    (context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager)?.cancel(TAG, ID)
  }

  /** The launch came from an incoming call: show over the lock until the app takes over, or a minute passes. */
  fun launched(activity: Activity, intent: Intent?) {
    if (intent?.getBooleanExtra(EXTRA, false) != true) return
    // Used once, so reopening the app later from its recent screen never counts as a call.
    intent.removeExtra(EXTRA)
    claimed = false
    overLock(activity, true)
    main.removeCallbacks(giveBack)
    main.postDelayed(giveBack, UNCLAIMED_FOR_MS)
  }

  /** The app says whether a call is ringing or in progress; from here it alone decides. */
  fun claim(activity: Activity, on: Boolean) {
    claimed = true
    main.removeCallbacks(giveBack)
    overLock(activity, on)
    dismiss(activity)
  }

  fun remember(activity: Activity) {
    shown = WeakReference(activity)
  }

  fun current(): Activity? = shown.get()

  private fun overLock(activity: Activity, on: Boolean) {
    shown = WeakReference(activity)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      activity.setShowWhenLocked(on)
      activity.setTurnScreenOn(on)
    } else {
      @Suppress("DEPRECATION")
      val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      if (on) activity.window.addFlags(flags) else activity.window.clearFlags(flags)
    }
    if (on) {
      activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    } else {
      activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
  }
}
