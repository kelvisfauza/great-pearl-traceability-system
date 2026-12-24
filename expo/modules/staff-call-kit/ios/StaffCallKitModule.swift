import ExpoModulesCore
import Foundation

/// What the app's own code can ask of the iPhone's call screen. Every call runs on the main queue,
/// where the call centre keeps its state.
public class StaffCallKitModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StaffCallKit")

    Events("onCallAction", "onVoipAddress")

    OnStartObserving {
      DispatchQueue.main.async { [weak self] in
        StaffCallCenter.shared.listen { [weak self] name, body in
          self?.sendEvent(name, body)
        }
      }
    }

    OnStopObserving {
      DispatchQueue.main.async {
        StaffCallCenter.shared.listen(nil)
      }
    }

    // This phone's calling address, once Apple has given one.
    AsyncFunction("address") { () -> String? in
      return StaffCallCenter.shared.address
    }.runOnQueue(.main)

    // What happened on the call screen before the app's code was listening, as JSON text, oldest first.
    AsyncFunction("takeWaiting") { () -> String in
      return StaffCallCenter.shared.takeWaiting()
    }.runOnQueue(.main)

    // Whether the phone has handed the call its sound.
    AsyncFunction("audioActive") { () -> Bool in
      return StaffCallCenter.shared.audioActive
    }.runOnQueue(.main)

    // The call was answered with the app's own button, or the app has taken up a call answered on the call screen.
    AsyncFunction("answered") { (callId: String) in
      StaffCallCenter.shared.answeredInApp(callId)
    }.runOnQueue(.main)

    // The call is over as far as the app knows: the call screen closes.
    AsyncFunction("end") { (callId: String, reason: String) in
      StaffCallCenter.shared.end(callId, reason: reason)
    }.runOnQueue(.main)

    // True while the person is on a call the call screen does not know about: another call is then turned away.
    AsyncFunction("setBusy") { (busy: Bool) in
      StaffCallCenter.shared.busy = busy
    }.runOnQueue(.main)
  }
}
