import AVFoundation
import CallKit
import Foundation
import PushKit

/// Shows the iPhone's own call screen for a colleague's call and tells the app what the person did on it.
/// Everything here runs on the main queue.
final class StaffCallCenter: NSObject, PKPushRegistryDelegate, CXProviderDelegate {
  static let shared = StaffCallCenter()

  private struct Call {
    let id: String
    let group: Bool
    var answered: Bool = false
    /// Answered with the app's own button: the app already knows, so it is not told again.
    var answeringInApp: Bool = false
    /// The app's code has taken the call up after it was answered.
    var taken: Bool = false
  }

  /// A call nobody answers stops ringing by itself; the app normally ends it sooner, when the caller gives up.
  private static let ringFor: TimeInterval = 60
  /// An answered call the app never takes up (signed out, no network) is closed.
  private static let takeUpWithin: TimeInterval = 30

  private let provider: CXProvider
  private let controller = CXCallController()
  private var registry: PKPushRegistry?
  private var calls: [UUID: Call] = [:]
  private var waiting: [[String: Any]] = []
  private var listener: ((String, [String: Any]) -> Void)?

  private(set) var address: String?
  private(set) var audioActive = false
  var busy = false

  private override init() {
    let configuration = CXProviderConfiguration()
    configuration.supportsVideo = true
    configuration.maximumCallGroups = 1
    configuration.maximumCallsPerCallGroup = 1
    configuration.supportedHandleTypes = [.generic]
    configuration.includesCallsInRecents = true
    // Bundled with the app by the notifications plugin (app.json).
    configuration.ringtoneSound = "call_ringtone.wav"
    provider = CXProvider(configuration: configuration)
    super.init()
    provider.setDelegate(self, queue: nil)
  }

  /// Asks Apple for this phone's calling address and starts listening for calls.
  func start() {
    guard registry == nil else { return }
    let made = PKPushRegistry(queue: DispatchQueue.main)
    made.delegate = self
    made.desiredPushTypes = [.voIP]
    registry = made
  }

  // MARK: - The app's side

  func listen(_ handler: ((String, [String: Any]) -> Void)?) {
    listener = handler
  }

  func takeWaiting() -> String {
    let held = waiting
    waiting = []
    guard let data = try? JSONSerialization.data(withJSONObject: held, options: []), let text = String(data: data, encoding: .utf8) else {
      return "[]"
    }
    return text
  }

  private func tell(_ action: [String: Any]) {
    if let listener = listener {
      listener("onCallAction", action)
      return
    }
    // The app's code is not running yet (the phone started the app for this call): kept until it asks.
    waiting.append(action)
    if waiting.count > 40 {
      waiting.removeFirst()
    }
  }

  private func key(for id: String) -> UUID? {
    return calls.first(where: { $0.value.id == id })?.key
  }

  func answeredInApp(_ id: String) {
    guard let uuid = key(for: id), var call = calls[uuid] else { return }
    call.taken = true
    if call.answered {
      calls[uuid] = call
      return
    }
    call.answeringInApp = true
    calls[uuid] = call
    controller.request(CXTransaction(action: CXAnswerCallAction(call: uuid))) { _ in }
  }

  func end(_ id: String, reason: String) {
    guard let uuid = key(for: id) else { return }
    calls[uuid] = nil
    let why: CXCallEndedReason
    switch reason {
    case "unanswered":
      why = .unanswered
    case "elsewhere":
      why = .answeredElsewhere
    case "failed":
      why = .failed
    default:
      why = .remoteEnded
    }
    provider.reportCall(with: uuid, endedAt: nil, reason: why)
  }

  // MARK: - Calls arriving from Apple

  func pushRegistry(_ registry: PKPushRegistry, didUpdate pushCredentials: PKPushCredentials, for type: PKPushType) {
    guard type == .voIP else { return }
    let hex = pushCredentials.token.map { String(format: "%02x", $0) }.joined()
    address = hex
    listener?("onVoipAddress", ["address": hex])
  }

  func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
    guard type == .voIP else { return }
    address = nil
  }

  func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload, for type: PKPushType, completion: @escaping () -> Void) {
    guard type == .voIP else {
      completion()
      return
    }
    let data = payload.dictionaryPayload
    let id = data["callId"] as? String ?? ""
    let name = data["name"] as? String ?? "Great Agro Coffee"
    let video = data["video"] as? Bool ?? false
    let group = data["group"] as? Bool ?? false
    // Apple requires the call screen for every call it delivers, so one is always shown, even for a call
    // that is turned away the next moment.
    let uuid = UUID(uuidString: id) ?? UUID()
    let update = CXCallUpdate()
    update.remoteHandle = CXHandle(type: .generic, value: name)
    update.localizedCallerName = group ? "Group call: \(name)" : name
    update.hasVideo = video
    update.supportsHolding = false
    update.supportsGrouping = false
    update.supportsUngrouping = false
    update.supportsDTMF = false
    provider.reportNewIncomingCall(with: uuid, update: update) { [weak self] error in
      DispatchQueue.main.async {
        defer { completion() }
        guard let self = self, error == nil else { return }
        if id.isEmpty || UUID(uuidString: id) == nil || self.busy {
          self.provider.reportCall(with: uuid, endedAt: nil, reason: .unanswered)
          return
        }
        self.calls[uuid] = Call(id: id, group: group)
        self.tell(["type": "incoming", "callId": id, "name": name, "video": video, "group": group])
        DispatchQueue.main.asyncAfter(deadline: .now() + StaffCallCenter.ringFor) { [weak self] in
          guard let self = self, let call = self.calls[uuid], !call.answered else { return }
          self.calls[uuid] = nil
          self.provider.reportCall(with: uuid, endedAt: nil, reason: .unanswered)
        }
      }
    }
  }

  // MARK: - What the person does on the call screen

  func providerDidReset(_ provider: CXProvider) {
    calls.removeAll()
    audioActive = false
  }

  func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
    let uuid = action.callUUID
    guard var call = calls[uuid] else {
      action.fail()
      return
    }
    let inApp = call.answeringInApp
    call.answered = true
    calls[uuid] = call
    // The phone switches the sound on itself right after this; the app only says what kind of sound it needs.
    try? AVAudioSession.sharedInstance().setCategory(.playAndRecord, mode: .voiceChat)
    action.fulfill()
    if inApp { return }
    tell(["type": "answer", "callId": call.id, "group": call.group])
    DispatchQueue.main.asyncAfter(deadline: .now() + StaffCallCenter.takeUpWithin) { [weak self] in
      guard let self = self, let held = self.calls[uuid], !held.taken else { return }
      self.calls[uuid] = nil
      self.provider.reportCall(with: uuid, endedAt: nil, reason: .failed)
    }
  }

  func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
    if let call = calls.removeValue(forKey: action.callUUID) {
      tell(["type": call.answered ? "end" : "decline", "callId": call.id, "group": call.group])
    }
    action.fulfill()
  }

  func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) {
    if let call = calls[action.callUUID] {
      tell(["type": "mute", "callId": call.id, "muted": action.isMuted])
    }
    action.fulfill()
  }

  func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {
    audioActive = true
    tell(["type": "audio", "on": true])
  }

  func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {
    audioActive = false
    tell(["type": "audio", "on": false])
  }
}
