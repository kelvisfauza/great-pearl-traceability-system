import ExpoModulesCore
import UIKit

/// Starts listening for calls the moment the app starts, also when the phone starts it in the background
/// for a call: Apple closes an app that receives a call and does not show the call screen at once.
public class StaffCallKitAppDelegate: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    StaffCallCenter.shared.start()
    return true
  }
}
