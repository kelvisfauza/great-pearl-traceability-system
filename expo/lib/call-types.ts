import type { IceCandidate, SessionDescription } from "./call-signal";

// The few parts of a call's connection the app uses, the same on a phone and in Quick view.
export interface TrackLike {
  enabled: boolean;
  stop(): void;
}

export interface StreamLike {
  getTracks(): TrackLike[];
  getAudioTracks(): TrackLike[];
  getVideoTracks(): TrackLike[];
}

export interface PeerLike {
  readonly signalingState: string;
  readonly connectionState: string;
  readonly localDescription: { type: string; sdp: string } | null;
  addTrack(track: TrackLike, stream: StreamLike): unknown;
  createOffer(): Promise<{ type: string | null; sdp: string }>;
  createAnswer(): Promise<{ type: string | null; sdp: string }>;
  setLocalDescription(description: unknown): Promise<void>;
  setRemoteDescription(description: unknown): Promise<void>;
  addIceCandidate(candidate: unknown): Promise<void>;
  close(): void;
  // The event carries the parts read in call-link.ts; each platform names its own event classes.
  addEventListener(type: "track" | "icecandidate" | "connectionstatechange", listener: (event: { streams?: StreamLike[]; candidate?: IceCandidate | null }) => void): void;
}

export interface IceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface Rtc {
  peer(iceServers: IceServer[]): PeerLike;
  /** Asks for the microphone, and the front camera for a video call; rejects when the person or the phone refuses. */
  media(video: boolean): Promise<StreamLike>;
  description(value: SessionDescription): unknown;
  candidate(value: IceCandidate): unknown;
  /** Plays the other person's voice; returns how to stop it. */
  play(stream: StreamLike): () => void;
  /** Switches between the front and back camera; false when this device cannot. */
  flipCamera(stream: StreamLike): boolean;
  /**
   * Whether the sound can be moved between the earpiece and the loudspeaker. A browser plays aloud and has
   * no earpiece, and an installed app from before this was added cannot switch either.
   */
  speakerControl: boolean;
  /** Tells the phone a call has started (sound routing, screen kept on) or ended. */
  session(on: boolean, speaker: boolean): void;
  setSpeaker(on: boolean): void;
  /** Starts or stops the "ring ring" the caller hears while waiting for an answer. Quiet where the device cannot play it. */
  ringback(on: boolean): void;
  /** Starts or stops the loud ringtone for a call coming in while the app is open. */
  ringtone(on: boolean): void;
}
