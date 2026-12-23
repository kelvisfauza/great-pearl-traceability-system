package expo.modules.lockscreencall

import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService

/**
 * Every push still goes to the notifications module exactly as before. For a call that arrives while the phone
 * is locked, the call screen is then opened over the lock screen, but only once the ringing alert is showing:
 * the notifications module posts it a moment later, and stays silent if the app is already in front by then.
 * A failure here never stops the alert itself.
 */
class CallScreenMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    super.onMessageReceived(remoteMessage)
    try {
      val data = remoteMessage.data
      // With the app's own screen in front, the app shows and rings the call itself.
      if (!CallScreen.isCall(data) || CallScreen.inFront || !CallScreen.shouldOpen(applicationContext)) return
      CallScreen.waitForAlert(applicationContext, data["tag"] ?: remoteMessage.messageId)
      if (!CallScreen.inFront) CallScreen.open(applicationContext, data["title"], data["message"])
    } catch (failure: Throwable) {
      android.util.Log.w("LockScreenCall", "Call screen not opened", failure)
    }
  }
}
