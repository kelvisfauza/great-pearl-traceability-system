package expo.modules.lockscreencall

import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService

/**
 * Every push still goes to the notifications module exactly as before. For a call that arrives while the phone
 * is locked, the call screen is then opened over the lock screen. A failure here never stops the alert itself.
 */
class CallScreenMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    super.onMessageReceived(remoteMessage)
    try {
      val data = remoteMessage.data
      if (CallScreen.isCall(data) && CallScreen.shouldOpen(applicationContext)) {
        CallScreen.open(applicationContext, data["title"], data["message"])
      }
    } catch (failure: Throwable) {
      android.util.Log.w("LockScreenCall", "Call screen not opened", failure)
    }
  }
}
