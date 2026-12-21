import type { IceCandidate, SessionDescription } from "./call-signal";

// The few parts of a voice connection the app uses, the same on a phone and in Quick view.
export interface TrackLike {
  enabled: boolean;
  stop(): void;
}

export interface StreamLike {
  getTracks(): TrackLike[];
  getAudioTracks(): TrackLike[];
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
  /** Asks for the microphone; rejects when the person or the phone refuses. */
  microphone(): Promise<StreamLike>;
  description(value: SessionDescription): unknown;
  candidate(value: IceCandidate): unknown;
  /** Plays the other person's voice; returns how to stop it. */
  play(stream: StreamLike): () => void;
}
