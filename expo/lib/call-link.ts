import { supabase } from "@/integrations/supabase/client";

import { readCandidate, readDescription, signalPayload, type IceCandidate, type SessionDescription } from "./call-signal";
import type { IceServer, PeerLike, Rtc, StreamLike } from "./call-types";

export interface CallLinkOptions {
  rtc: Rtc;
  callId: string;
  me: string;
  peer: string;
  /** The caller makes the offer; the person called asks for it once they have answered. */
  caller: boolean;
  iceServers: IceServer[];
  /** The other person's voice (and picture, on a video call) has arrived. */
  onConnected: (remote: StreamLike | null) => void;
  onHangup: () => void;
  onBusy: () => void;
  onFailed: () => void;
}

const OFFER_EVERY = 800;
const READY_EVERY = 600;
const READY_TRIES = 20;

/**
 * One voice or video connection between this device and the other person's. The two connect through the same per-call
 * channel and the same steps as the website's calls, so a phone can call a browser and the other way round.
 * Only the connection details travel on the channel; the call's record is saved through the app's own operations.
 */
export class CallLink {
  private pc: PeerLike | null = null;
  private stream: StreamLike | null = null;
  private channel: ReturnType<typeof supabase.channel> | null = null;
  private waiting: IceCandidate[] = [];
  private remoteSet = false;
  private offering = false;
  private connected = false;
  private closed = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private stopVoice: (() => void) | null = null;

  constructor(private readonly options: CallLinkOptions) {}

  /** Starts connecting with a microphone (and camera) the person has already allowed. */
  async open(stream: StreamLike): Promise<void> {
    const { rtc } = this.options;
    if (this.closed) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    this.stream = stream;
    const pc = rtc.peer(this.options.iceServers);
    this.pc = pc;
    for (const track of stream.getTracks()) pc.addTrack(track, stream);

    pc.addEventListener("track", (event) => {
      if (this.closed) return;
      const voice = event.streams?.[0];
      if (voice && !this.stopVoice) this.stopVoice = rtc.play(voice);
      // The picture can arrive after the voice, so the screen is told again when it does.
      if (this.connected && !voice) return;
      this.connected = true;
      this.options.onConnected(voice ?? null);
    });
    pc.addEventListener("icecandidate", (event) => {
      const found = event.candidate;
      if (!found?.candidate) return;
      this.send("ice", { candidate: { candidate: found.candidate, sdpMid: found.sdpMid ?? null, sdpMLineIndex: found.sdpMLineIndex ?? null } });
    });
    pc.addEventListener("connectionstatechange", () => {
      if (!this.closed && pc.connectionState === "failed") this.options.onFailed();
    });

    this.join();
  }

  setMuted(muted: boolean) {
    for (const track of this.stream?.getAudioTracks() ?? []) track.enabled = !muted;
  }

  setCamera(on: boolean) {
    for (const track of this.stream?.getVideoTracks() ?? []) track.enabled = on;
  }

  /** Ends the connection; `tell` lets the other device know at once instead of waiting for the saved record. */
  close(tell: boolean) {
    if (this.closed) return;
    this.closed = true;
    if (tell) this.send("hangup", {});
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    try {
      this.pc?.close();
    } catch {
      // Already closed.
    }
    this.pc = null;
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = null;
    this.stopVoice?.();
    this.stopVoice = null;
    const channel = this.channel;
    this.channel = null;
    // A moment for the goodbye to leave before the channel closes.
    if (channel) setTimeout(() => void supabase.removeChannel(channel), tell ? 600 : 0);
  }

  private send(event: string, body: { description?: SessionDescription; candidate?: IceCandidate }) {
    void this.channel?.send({ type: "broadcast", event, payload: signalPayload(event, body, this.options.me, this.options.peer) });
  }

  private async offer() {
    const pc = this.pc;
    if (!pc || this.closed || this.remoteSet || this.offering) return;
    const made = pc.localDescription;
    if (made?.type === "offer") return this.send("offer", { description: { type: "offer", sdp: made.sdp } });
    if (pc.signalingState !== "stable") return;
    this.offering = true;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.send("offer", { description: { type: "offer", sdp: offer.sdp } });
    } catch {
      // Tried again at the next tick.
    } finally {
      this.offering = false;
    }
  }

  private async drain() {
    const pc = this.pc;
    this.remoteSet = true;
    for (const candidate of this.waiting.splice(0)) await pc?.addIceCandidate(this.options.rtc.candidate(candidate)).catch(() => undefined);
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private join() {
    const { rtc, caller } = this.options;
    const channel = supabase.channel(`call:${this.options.callId}`, { config: { broadcast: { self: false } } });
    this.channel = channel;

    channel.on("broadcast", { event: "ready" }, () => void this.offer());

    channel.on("broadcast", { event: "offer" }, async ({ payload }) => {
      const pc = this.pc;
      const description = readDescription(payload, "offer");
      if (!pc || caller || !description || pc.signalingState !== "stable" || this.remoteSet) return;
      try {
        await pc.setRemoteDescription(rtc.description(description));
        await this.drain();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.send("answer", { description: { type: "answer", sdp: answer.sdp } });
      } catch {
        this.options.onFailed();
      }
    });

    channel.on("broadcast", { event: "answer" }, async ({ payload }) => {
      const pc = this.pc;
      const description = readDescription(payload, "answer");
      if (!pc || !description || pc.signalingState !== "have-local-offer") return;
      try {
        await pc.setRemoteDescription(rtc.description(description));
        await this.drain();
      } catch {
        this.options.onFailed();
      }
    });

    channel.on("broadcast", { event: "ice" }, ({ payload }) => {
      const candidate = readCandidate(payload);
      if (!candidate) return;
      if (!this.remoteSet) return void this.waiting.push(candidate);
      void this.pc?.addIceCandidate(rtc.candidate(candidate)).catch(() => undefined);
    });

    channel.on("broadcast", { event: "hangup" }, () => !this.closed && this.options.onHangup());
    channel.on("broadcast", { event: "busy" }, () => !this.closed && this.options.onBusy());

    channel.subscribe((status) => {
      if (status !== "SUBSCRIBED" || this.closed || this.timer) return;
      if (caller) {
        // The other device may join after this one; the offer is repeated until it is taken.
        setTimeout(() => void this.offer(), 150);
        this.timer = setInterval(() => void this.offer(), OFFER_EVERY);
        return;
      }
      let tries = 0;
      this.send("ready", {});
      this.timer = setInterval(() => {
        tries += 1;
        if (this.remoteSet || tries > READY_TRIES) {
          if (this.timer) clearInterval(this.timer);
          this.timer = null;
          return;
        }
        this.send("ready", {});
      }, READY_EVERY);
    });
  }
}
