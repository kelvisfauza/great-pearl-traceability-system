/** What a closed phone is told: a colleague is calling, a colleague wrote (with the words, since 24 Dec 2026), or the system has a notification. */
export type PushNote =
  | { kind: "call"; callId: string; from: string; video: boolean; group: boolean }
  // `text` is what was written; a photo or document says so instead.
  | { kind: "message"; conversationId: string; from: string; text?: string | undefined }
  // A saved system notification (the notifications table), shown as written.
  | { kind: "notice"; id: string; title: string; body: string }
  // An approval the person started on the website, to finish on this phone.
  | { kind: "approval"; ref: string; title: string }
  // The caller gave up before the call was answered: the alert that is ringing on a closed or locked phone is
  // replaced by a "Missed call" one, since the phone otherwise rings on to the end of its ringtone.
  | { kind: "callOver"; callId: string; from: string };

/** The phone's ringing channel and its ordinary message channel; the phone app creates both under these names. */
export const RING_CHANNEL = "ring";
/** The louder ringtone's channel, made by phone apps from 21 Dec 2026 on. Android never lets a channel's sound change, so it is a new one. */
export const LOUD_RING_CHANNEL = "calls-loud";
const RING_CHANNELS = [RING_CHANNEL, LOUD_RING_CHANNEL];

/** The channel a phone said it has; an older app that said nothing keeps the first one, so it still rings. */
export function ringChannelFor(saved: string | null | undefined): string {
  return saved && RING_CHANNELS.includes(saved) ? saved : RING_CHANNEL;
}
export const MESSAGE_CHANNEL = "message";
/** System notifications; a phone app from before 24 Dec 2026 has no such channel and shows them on its general one. */
export const NOTICE_CHANNEL = "notice";
const PREVIEW_LENGTH = 180;

/** The words shown on an alert: one line, cut to a length a phone shows whole. */
export function alertPreview(text: string | null | undefined, length: number = PREVIEW_LENGTH): string {
  const line = (text ?? "").replace(/\s+/g, " ").trim();
  return line.length > length ? `${line.slice(0, length - 1).trimEnd()}…` : line;
}
/** A ring that arrives after the call stopped ringing is worse than none. */
export const CALL_PUSH_TTL = "45s";
export const MESSAGE_PUSH_TTL = "86400s";
/** Long enough to reach a phone that was out of signal while it rang, so it still learns of the missed call. */
export const CALL_OVER_PUSH_TTL = "3600s";

export function pushWords(note: PushNote): { title: string; body: string } {
  if (note.kind === "approval") return { title: "Finish your approval", body: `${note.title.trim() || "A request"} is waiting. Open to approve it here.` };
  if (note.kind === "notice") return { title: alertPreview(note.title, 80) || "Notification", body: alertPreview(note.body, 240) };
  if (note.kind === "callOver") return { title: "Missed call", body: `${note.from.trim() || "A colleague"} called you.` };
  const from = note.from.trim() || "A colleague";
  if (note.kind === "message") return { title: from, body: alertPreview(note.text) || "Sent you a message. Open the app to read it." };
  if (note.group) return { title: "Group call", body: `${from} is calling you${note.video ? " on video" : ""}.` };
  return { title: from, body: note.video ? "Incoming video call" : "Incoming voice call" };
}

/** The buttons on a ringing call; the phone app registers them under this name. */
export const CALL_CATEGORY = "call";

/**
 * The request Firebase takes for one phone. Data values are text only.
 *
 * A call goes as data alone, in the shape the phone app's notification service reads (title, message, channelId,
 * categoryId, and `body` holding what the app gets back): only then does Android show Answer and Decline on it,
 * also when the app is closed. A message goes the same way so it carries Reply, and a system notification so the
 * app draws it on its own channel.
 */
export function pushMessage(token: string, note: PushNote, ringChannel: string = RING_CHANNEL) {
  if (note.kind === "callOver") {
    const words = pushWords(note);
    return {
      message: {
        token,
        data: {
          title: words.title,
          message: words.body,
          // The ordinary channel and no buttons. The call's own tag makes it take the place of the ringing alert,
          // which stops the ringtone.
          channelId: MESSAGE_CHANNEL,
          tag: `call-${note.callId}`,
          body: JSON.stringify({ type: "callOver", callId: note.callId, lov: { kind: CALL_CATEGORY, id: note.callId } }),
        },
        android: { priority: "HIGH", ttl: CALL_OVER_PUSH_TTL },
      },
    };
  }
  if (note.kind === "call") {
    const words = pushWords(note);
    return {
      message: {
        token,
        data: {
          title: words.title,
          message: words.body,
          channelId: ringChannelFor(ringChannel),
          categoryId: CALL_CATEGORY,
          // One alert per call: a second ring replaces the first instead of stacking.
          tag: `call-${note.callId}`,
          body: JSON.stringify({ type: "call", callId: note.callId, name: note.from, video: note.video, group: note.group, lov: { kind: CALL_CATEGORY, id: note.callId } }),
        },
        android: { priority: "HIGH", ttl: CALL_PUSH_TTL },
      },
    };
  }
  if (note.kind === "approval") {
    return {
      message: {
        token,
        notification: pushWords(note),
        data: { type: "approval", ref: note.ref },
        android: { priority: "HIGH", ttl: "600s", notification: { channel_id: MESSAGE_CHANNEL, tag: "approval-prompt" } },
      },
    };
  }
  const words = pushWords(note);
  if (note.kind === "notice") {
    return {
      message: {
        token,
        data: {
          title: words.title,
          message: words.body,
          channelId: NOTICE_CHANNEL,
          tag: `notice-${note.id}`,
          body: JSON.stringify({ type: "notice", id: note.id, lov: { kind: NOTICE_CHANNEL, id: note.id } }),
        },
        android: { priority: "HIGH", ttl: MESSAGE_PUSH_TTL },
      },
    };
  }
  return {
    message: {
      token,
      data: {
        title: words.title,
        message: words.body,
        channelId: MESSAGE_CHANNEL,
        // The phone app registers Reply under this name; an older app shows the alert without it.
        categoryId: MESSAGE_CHANNEL,
        // One alert per conversation: the newest message replaces the one before.
        tag: `chat-${note.conversationId}`,
        body: JSON.stringify({ type: "message", conversationId: note.conversationId, lov: { kind: MESSAGE_CHANNEL, id: note.conversationId } }),
      },
      android: { priority: "HIGH", ttl: MESSAGE_PUSH_TTL },
    },
  };
}

/** Firebase's answer for a phone that uninstalled the app or was given a new address: forget it, never retry. */
export function tokenIsStale(status: number, body: string): boolean {
  if (status === 404 || /UNREGISTERED/.test(body)) return true;
  // A 400 can also mean the alert itself was refused; only one that names the phone's address forgets the phone.
  return status === 400 && /registration token/i.test(body);
}

// ---- iPhones ----

/** The ringtone bundled in the iPhone app (expo/app.json); Apple plays at most 30 seconds of it. */
export const APPLE_RING_SOUND = "call_ringtone.wav";

/** One alert for one iPhone, as Apple's push service takes it. */
export interface ApplePush {
  payload: { aps: Record<string, unknown>; body: Record<string, unknown> };
  /** A later alert with the same name replaces this one on the phone. */
  collapseId: string;
  /** Seconds Apple keeps trying a phone that is off or out of reach. */
  expiresIn: number;
}

/** A call sent to an iPhone's calling address: the phone shows its own full-screen call screen instead of an alert. */
export interface AppleCallPush {
  payload: { aps: Record<string, never>; callId: string; name: string; video: boolean; group: boolean };
  collapseId: "";
  expiresIn: 0;
  voip: true;
}

/**
 * A call for an iPhone's own call screen, which rings over the lock screen and other apps. It goes to the phone's
 * calling address and is tried once: a call screen that opens after the caller gave up is worse than none.
 */
export function appleCallPush(note: Extract<PushNote, { kind: "call" }>): AppleCallPush {
  return {
    payload: { aps: {}, callId: note.callId, name: note.from.trim() || "A colleague", video: note.video, group: note.group },
    collapseId: "",
    expiresIn: 0,
    voip: true,
  };
}

/** One saved iPhone: its alert address, and its calling address when the installed app has the call screen. */
export interface SavedIphone {
  token: string;
  voip_token?: string | null | undefined;
}

/**
 * Which iPhones get a call on their own call screen and which get the ringing alert: the call screen needs a
 * calling address, which only apps from 24 Dec 2026 on save. Everything that is not a call is an alert.
 */
export function splitIphones(phones: SavedIphone[], note: PushNote): { callScreen: SavedIphone[]; alert: SavedIphone[] } {
  if (note.kind !== "call") return { callScreen: [], alert: phones };
  return { callScreen: phones.filter((phone) => !!phone.voip_token), alert: phones.filter((phone) => !phone.voip_token) };
}

/**
 * The same alerts for an iPhone. Apple draws them itself, so each carries its words; `body` is what the app
 * gets back when the alert or one of its buttons is tapped, and `category` names the buttons the app registered
 * (Answer and Decline on a call, Reply on a message).
 */
export function applePush(note: PushNote): ApplePush {
  const alert = pushWords(note);
  if (note.kind === "call") {
    return {
      payload: {
        aps: { alert, sound: APPLE_RING_SOUND, category: CALL_CATEGORY, "thread-id": "calls" },
        body: { type: "call", callId: note.callId, name: note.from, video: note.video, group: note.group, lov: { kind: CALL_CATEGORY, id: note.callId } },
      },
      collapseId: `call-${note.callId}`,
      expiresIn: 45,
    };
  }
  if (note.kind === "callOver") {
    return {
      // No sound and no buttons: it takes the place of the ringing alert.
      payload: { aps: { alert, "thread-id": "calls" }, body: { type: "callOver", callId: note.callId, lov: { kind: CALL_CATEGORY, id: note.callId } } },
      collapseId: `call-${note.callId}`,
      expiresIn: 86400,
    };
  }
  if (note.kind === "approval") {
    return { payload: { aps: { alert, sound: "default" }, body: { type: "approval", ref: note.ref } }, collapseId: "approval-prompt", expiresIn: 600 };
  }
  if (note.kind === "notice") {
    return {
      payload: { aps: { alert, sound: "default", "thread-id": "notices" }, body: { type: "notice", id: note.id, lov: { kind: NOTICE_CHANNEL, id: note.id } } },
      collapseId: `notice-${note.id}`,
      expiresIn: 86400,
    };
  }
  return {
    payload: {
      aps: { alert, sound: "default", category: MESSAGE_CHANNEL, "thread-id": `chat-${note.conversationId}` },
      body: { type: "message", conversationId: note.conversationId, lov: { kind: MESSAGE_CHANNEL, id: note.conversationId } },
    },
    collapseId: `chat-${note.conversationId}`,
    expiresIn: 86400,
  };
}

/** Apple's answer for an iPhone that removed the app or belongs to another app: forget it, never retry. */
export function appleTokenIsStale(status: number, reason: string): boolean {
  if (status === 410) return true;
  return status === 400 && (reason === "BadDeviceToken" || reason === "DeviceTokenNotForTopic");
}
