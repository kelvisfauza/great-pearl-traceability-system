import { supabase } from "@/integrations/supabase/client";

import type { IceServer, PeerLike, Rtc, StreamLike } from "./call-types";
import { forMe, offers, readGroupCandidate, readGroupSdp, sender } from "./group-signal";

export interface GroupLinkOptions {
  rtc: Rtc;
  callId: string;
  me: string;
  myName: string;
  iceServers: IceServer[];
  /** Someone's voice or picture arrived, or they are known to be in the call. */
  onPeer: (peerId: string, change: { name?: string; stream?: StreamLike; joined?: boolean; muted?: boolean }) => void;
  onPeerLeft: (peerId: string) => void;
  /** The host removed this person, or muted them. */
  onKicked: () => void;
  onForceMute: () => void;
}

interface Peer {
  pc: PeerLike;
  waiting: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }[];
  remoteSet: boolean;
  stopVoice: (() => void) | null;
}

/**
 * A group call from this device: one direct connection to every other person in it, set up through the
 * website's own per-call channel and steps, so phones and browsers share the same call. Only connection
 * details travel on the channel; who is invited and who has joined is saved through the app's operations.
 */
export class GroupLink {
  private peers = new Map<string, Peer>();
  private stream: StreamLike | null = null;
  private channel: ReturnType<typeof supabase.channel> | null = null;
  private closed = false;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor(private readonly options: GroupLinkOptions) {}

  /** Joins with a microphone (and camera) the person has already allowed; `known` are people already in the call. */
  open(stream: StreamLike, known: string[]) {
    if (this.closed) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    this.stream = stream;
    this.join(known);
  }

  /** Greets people the saved record shows in the call, in case their hello was missed. */
  meet(peerIds: string[]) {
    for (const peerId of peerIds) if (!this.peers.has(peerId)) void this.greet(peerId);
  }

  setMuted(muted: boolean) {
    for (const track of this.stream?.getAudioTracks() ?? []) track.enabled = !muted;
    this.send("mute", { from: this.options.me, muted });
  }

  setCamera(on: boolean) {
    for (const track of this.stream?.getVideoTracks() ?? []) track.enabled = on;
  }

  close(tell: boolean) {
    if (this.closed) return;
    this.closed = true;
    if (tell) this.send("leave", { from: this.options.me });
    for (const timer of this.timers) clearTimeout(timer);
    for (const peerId of [...this.peers.keys()]) this.drop(peerId);
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = null;
    const channel = this.channel;
    this.channel = null;
    if (channel) setTimeout(() => void supabase.removeChannel(channel), tell ? 600 : 0);
  }

  private send(event: string, payload: Record<string, unknown>) {
    void this.channel?.send({ type: "broadcast", event, payload });
  }

  private drop(peerId: string) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    this.peers.delete(peerId);
    try {
      peer.pc.close();
    } catch {
      // Already closed.
    }
    peer.stopVoice?.();
  }

  private peer(peerId: string): Peer {
    const existing = this.peers.get(peerId);
    if (existing) return existing;
    const { rtc, me } = this.options;
    const pc = rtc.peer(this.options.iceServers);
    const made: Peer = { pc, waiting: [], remoteSet: false, stopVoice: null };
    this.peers.set(peerId, made);
    const stream = this.stream;
    if (stream) for (const track of stream.getTracks()) pc.addTrack(track, stream);

    pc.addEventListener("track", (event) => {
      const arrived = event.streams?.[0];
      if (this.closed || !arrived) return;
      if (!made.stopVoice) made.stopVoice = rtc.play(arrived);
      this.options.onPeer(peerId, { stream: arrived, joined: true });
    });
    pc.addEventListener("icecandidate", (event) => {
      const found = event.candidate;
      if (!found?.candidate) return;
      this.send("ice", { to: peerId, from: me, candidate: { candidate: found.candidate, sdpMid: found.sdpMid ?? null, sdpMLineIndex: found.sdpMLineIndex ?? null } });
    });
    pc.addEventListener("connectionstatechange", () => {
      if (this.closed || this.peers.get(peerId) !== made) return;
      if (pc.connectionState === "connected") return this.options.onPeer(peerId, { joined: true });
      if (pc.connectionState !== "failed") return;
      // Start again with this one person; everyone else stays connected.
      this.drop(peerId);
      this.options.onPeer(peerId, { joined: false });
      this.send("join", { from: me, name: this.options.myName });
      void this.greet(peerId);
    });
    return made;
  }

  /** Someone is in the call: the device with the smaller id makes the offer. */
  private async greet(peerId: string, name?: string) {
    const { me } = this.options;
    if (this.closed || peerId === me) return;
    this.options.onPeer(peerId, name ? { name } : {});
    if (!offers(me, peerId)) return;
    const existing = this.peers.get(peerId);
    // A repeated hello never restarts a connection that is being made or already works.
    if (existing && (existing.pc.signalingState !== "stable" || existing.pc.connectionState === "connected")) return;
    const peer = existing ?? this.peer(peerId);
    try {
      const offer = await peer.pc.createOffer();
      await peer.pc.setLocalDescription(offer);
      this.send("offer", { to: peerId, from: me, sdp: { type: "offer", sdp: offer.sdp }, name: this.options.myName });
    } catch {
      // Tried again when the other device says hello again.
    }
  }

  private async drain(peer: Peer) {
    peer.remoteSet = true;
    for (const candidate of peer.waiting.splice(0)) await peer.pc.addIceCandidate(this.options.rtc.candidate(candidate)).catch(() => undefined);
  }

  private join(known: string[]) {
    const { rtc, me } = this.options;
    const channel = supabase.channel(`group-call:${this.options.callId}`, { config: { broadcast: { ack: false, self: false } } });
    this.channel = channel;
    const text = (value: unknown) => (typeof value === "string" ? value : undefined);

    channel.on("broadcast", { event: "join" }, ({ payload }) => {
      const from = sender(payload);
      if (!from || from === me) return;
      this.send("hello", { from: me, to: from, name: this.options.myName });
      void this.greet(from, text(payload?.["name"]));
    });
    channel.on("broadcast", { event: "hello" }, ({ payload }) => {
      const from = sender(payload);
      if (!from || from === me || payload?.["to"] !== me) return;
      void this.greet(from, text(payload["name"]));
    });
    channel.on("broadcast", { event: "offer" }, async ({ payload }) => {
      const from = sender(payload);
      const description = readGroupSdp(payload, "offer");
      if (!from || payload?.["to"] !== me || !description) return;
      const name = text(payload["name"]);
      if (name) this.options.onPeer(from, { name });
      // An offer for a connection that already exists means the other device started again.
      const stale = this.peers.get(from);
      if (stale && stale.pc.signalingState !== "stable") return;
      if (stale?.remoteSet) this.drop(from);
      const peer = this.peer(from);
      try {
        await peer.pc.setRemoteDescription(rtc.description(description));
        await this.drain(peer);
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        this.send("answer", { to: from, from: me, sdp: { type: "answer", sdp: answer.sdp } });
        this.options.onPeer(from, { joined: true });
      } catch {
        this.drop(from);
      }
    });
    channel.on("broadcast", { event: "answer" }, async ({ payload }) => {
      const from = sender(payload);
      const description = readGroupSdp(payload, "answer");
      const peer = from ? this.peers.get(from) : undefined;
      if (!from || payload?.["to"] !== me || !description || !peer || peer.pc.signalingState !== "have-local-offer") return;
      try {
        await peer.pc.setRemoteDescription(rtc.description(description));
        await this.drain(peer);
        this.options.onPeer(from, { joined: true });
      } catch {
        this.drop(from);
      }
    });
    channel.on("broadcast", { event: "ice" }, ({ payload }) => {
      const from = sender(payload);
      const candidate = readGroupCandidate(payload);
      const peer = from ? this.peers.get(from) : undefined;
      if (payload?.["to"] !== me || !candidate || !peer) return;
      if (!peer.remoteSet) return void peer.waiting.push(candidate);
      void peer.pc.addIceCandidate(rtc.candidate(candidate)).catch(() => undefined);
    });
    channel.on("broadcast", { event: "leave" }, ({ payload }) => {
      const from = sender(payload);
      if (!from) return;
      this.drop(from);
      this.options.onPeerLeft(from);
    });
    channel.on("broadcast", { event: "mute" }, ({ payload }) => {
      const from = sender(payload);
      if (from) this.options.onPeer(from, { muted: payload?.["muted"] === true });
    });
    channel.on("broadcast", { event: "force_mute" }, ({ payload }) => forMe(payload, me) && payload?.["to"] === me && this.options.onForceMute());
    channel.on("broadcast", { event: "kick" }, ({ payload }) => payload?.["to"] === me && this.options.onKicked());

    channel.subscribe((status) => {
      if (status !== "SUBSCRIBED" || this.closed) return;
      const announce = () => !this.closed && this.send("join", { from: me, name: this.options.myName });
      // Said three times: someone still joining the channel can miss the first.
      announce();
      this.timers.push(setTimeout(announce, 600), setTimeout(announce, 1800));
      this.meet(known);
    });
  }
}
