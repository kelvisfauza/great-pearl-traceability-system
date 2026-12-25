import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { SignedAvatarImage } from '@/components/ui/signed-avatar-image';
import { Phone, PhoneOff, Video, VideoOff, Mic, MicOff, PhoneIncoming, UserPlus, Minimize2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import EscalateCallDialog from '@/components/calls/EscalateCallDialog';
import { ensureNotificationPermission, showCallNotification } from '@/lib/callNotifications';
import { ringIsStale } from '@/lib/staffChat';

type CallType = 'audio' | 'video';
type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';

interface CallRow {
  id: string;
  caller_id: string;
  callee_id: string;
  call_type: CallType;
  status: CallStatus;
  started_at: string;
  answered_at: string | null;
  ended_at: string | null;
  caller_name?: string | null;
}

interface PeerInfo {
  name: string;
  avatarInitials: string;
  avatarUrl?: string;
}

interface CallContextValue {
  startCall: (calleeAuthId: string, calleeName: string, type: CallType) => Promise<void>;
  inCall: boolean;
}

const CallContext = createContext<CallContextValue | undefined>(undefined);

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ],
  iceCandidatePoolSize: 4,
};

let cachedIce: { servers: RTCIceServer[]; at: number } | null = null;
// The connection details last a day. A recent set is used straight away, so a call does not wait to fetch them.
/**
 * Tells the colleague's phone app about a call saved here: asked while it rings, it rings a closed or locked
 * phone; asked after the caller gave up, it stops that phone ringing. Nothing waits for it.
 */
function tellPhones(callId: string) {
  void (async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      await fetch('/api/public/call-ring', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ id: callId }),
        signal: AbortSignal.timeout(8000),
        keepalive: true,
      });
    } catch (e) {
      console.warn('[call] phone not told', e);
    }
  })();
}

const ICE_FRESH_MS = 20 * 60_000;
const ICE_USABLE_MS = 6 * 60 * 60_000;
let iceFetch: Promise<RTCConfiguration> | null = null;
async function getIceConfig(): Promise<RTCConfiguration> {
  const age = cachedIce ? Date.now() - cachedIce.at : Infinity;
  if (cachedIce && age < ICE_USABLE_MS) {
    // Older than twenty minutes: still good for this call, and renewed behind it for the next one.
    if (age >= ICE_FRESH_MS) void fetchIceConfig();
    return { iceServers: cachedIce.servers, iceCandidatePoolSize: 4 };
  }
  return fetchIceConfig();
}
function fetchIceConfig(): Promise<RTCConfiguration> {
  iceFetch ??= loadIceConfig().finally(() => { iceFetch = null; });
  return iceFetch;
}
async function loadIceConfig(): Promise<RTCConfiguration> {
  try {
    const { data } = await supabase.functions.invoke('get-ice-servers');
    const turn = (data?.iceServers ?? []) as RTCIceServer[];
    if (turn.length) {
      const merged = [...(ICE_CONFIG.iceServers ?? []), ...turn];
      cachedIce = { servers: merged, at: Date.now() };
      return { iceServers: merged, iceCandidatePoolSize: 4 };
    }
  } catch (e) {
    console.warn('[ICE] dynamic fetch failed, using static', e);
  }
  if (cachedIce) {
    return { iceServers: cachedIce.servers, iceCandidatePoolSize: 4 };
  }
  return ICE_CONFIG;
}

function normalizeSessionDescription(payload: any, fallbackType: 'offer' | 'answer'): RTCSessionDescriptionInit | null {
  const raw = payload?.sdp ?? payload?.description ?? payload?.sessionDescription ?? payload?.offer ?? payload?.answer;
  if (!raw) return null;
  if (typeof raw === 'string') return { type: fallbackType, sdp: raw };
  const normalized = typeof raw?.toJSON === 'function' ? raw.toJSON() : raw;
  if (typeof normalized?.sdp !== 'string') return null;
  return {
    type: (normalized.type || fallbackType) as RTCSdpType,
    sdp: normalized.sdp,
  };
}

function normalizeIceCandidate(payload: any): RTCIceCandidateInit | null {
  const raw = payload?.candidate ?? payload?.iceCandidate ?? payload?.ice_candidate;
  if (raw && typeof raw === 'object' && typeof raw.candidate === 'string') {
    return {
      candidate: raw.candidate,
      sdpMid: raw.sdpMid ?? payload?.sdpMid ?? payload?.sdp_mid ?? null,
      sdpMLineIndex: raw.sdpMLineIndex ?? payload?.sdpMLineIndex ?? payload?.sdp_m_line_index ?? null,
      usernameFragment: raw.usernameFragment ?? payload?.usernameFragment ?? payload?.ufrag,
    };
  }
  const candidateText =
    (typeof raw === 'string' ? raw : null) ??
    payload?.candidateText ??
    payload?.candidate_text ??
    null;
  if (typeof candidateText !== 'string' || !candidateText.trim()) return null;
  return {
    candidate: candidateText,
    sdpMid: payload?.sdpMid ?? payload?.sdp_mid ?? null,
    sdpMLineIndex: payload?.sdpMLineIndex ?? payload?.sdp_m_line_index ?? null,
    usernameFragment: payload?.usernameFragment ?? payload?.ufrag,
  };
}

function augmentSignalPayload(event: string, payload: any, currentUserId: string | null, peerId: string | null) {
  const next = { ...payload };
  const description = normalizeSessionDescription(payload, event === 'answer' ? 'answer' : 'offer');
  const candidate = normalizeIceCandidate(payload);
  const fromId =
    payload?.from ??
    payload?.senderId ??
    payload?.sender_id ??
    payload?.userId ??
    payload?.user_id ??
    payload?.authUserId ??
    payload?.auth_user_id ??
    currentUserId ??
    undefined;
  const toId =
    payload?.to ??
    payload?.target ??
    payload?.targetId ??
    payload?.target_id ??
    payload?.targetUserId ??
    payload?.target_user_id ??
    payload?.receiverId ??
    payload?.receiver_id ??
    payload?.peerId ??
    payload?.participantId ??
    peerId ??
    undefined;

  next.signalType = payload?.signalType ?? payload?.signal_type ?? event;
  next.signal_type = payload?.signal_type ?? payload?.signalType ?? event;

  if (fromId) {
    Object.assign(next, {
      from: fromId,
      senderId: fromId,
      sender_id: fromId,
      userId: fromId,
      user_id: fromId,
      authUserId: fromId,
      auth_user_id: fromId,
    });
  }

  if (toId) {
    Object.assign(next, {
      to: toId,
      target: toId,
      targetId: toId,
      target_id: toId,
      targetUserId: toId,
      target_user_id: toId,
      receiverId: toId,
      receiver_id: toId,
      peerId: toId,
      participantId: toId,
    });
  }

  if (description) {
    Object.assign(next, {
      sdp: description,
      description,
      sessionDescription: description,
    });
    if (event === 'offer') next.offer = description;
    if (event === 'answer') next.answer = description;
  }

  if (candidate) {
    Object.assign(next, {
      candidate,
      iceCandidate: candidate,
      ice_candidate: candidate,
      candidateText: candidate.candidate,
      candidate_text: candidate.candidate,
      sdpMid: candidate.sdpMid ?? payload?.sdpMid ?? null,
      sdpMLineIndex: candidate.sdpMLineIndex ?? payload?.sdpMLineIndex ?? null,
    });
  }

  return next;
}

// Classic dual-tone phone ringtone (440Hz + 480Hz, 2s on / 4s off cadence)
function useRingtone() {
  const ctxRef = useRef<AudioContext | null>(null);
  const timeoutsRef = useRef<number[]>([]);
  const nodesRef = useRef<{ osc: OscillatorNode; gain: GainNode }[]>([]);

  const stop = useCallback(() => {
    timeoutsRef.current.forEach(id => window.clearTimeout(id));
    timeoutsRef.current = [];
    nodesRef.current.forEach(({ osc, gain }) => {
      try { gain.gain.cancelScheduledValues(0); gain.gain.value = 0; } catch {}
      try { osc.stop(); } catch {}
      try { osc.disconnect(); gain.disconnect(); } catch {}
    });
    nodesRef.current = [];
    if (ctxRef.current) {
      try { ctxRef.current.close(); } catch {}
      ctxRef.current = null;
    }
  }, []);

  const start = useCallback(() => {
    stop();
    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx: AudioContext = new Ctx();
      ctxRef.current = ctx;

      // One "ring" = two tones (440 + 480Hz) played together for ~2s,
      // with a soft attack/release envelope, then 4s of silence.
      const playRing = () => {
        if (!ctxRef.current) return;
        const now = ctx.currentTime;
        const duration = 2.0;
        const master = ctx.createGain();
        master.gain.setValueAtTime(0, now);
        master.gain.linearRampToValueAtTime(0.18, now + 0.05);
        master.gain.setValueAtTime(0.18, now + duration - 0.1);
        master.gain.linearRampToValueAtTime(0, now + duration);
        master.connect(ctx.destination);

        [440, 480].forEach(freq => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;
          const gain = ctx.createGain();
          gain.gain.value = 0.5;
          osc.connect(gain).connect(master);
          osc.start(now);
          osc.stop(now + duration + 0.05);
          nodesRef.current.push({ osc, gain });
        });
      };

      const loop = () => {
        playRing();
        const id = window.setTimeout(loop, 6000); // 2s ring + 4s pause
        timeoutsRef.current.push(id);
      };
      loop();
    } catch (e) {
      console.warn('Ringtone failed', e);
    }
  }, [stop]);

  useEffect(() => () => stop(), [stop]);
  return { start, stop };
}

export const CallProvider = ({ children }: { children: React.ReactNode }) => {
  const { user, employee } = useAuth();
  const { toast } = useToast();
  const myId = user?.id || null;

  // Incoming (ringing) call awaiting accept/decline
  const [incoming, setIncoming] = useState<CallRow | null>(null);
  const [incomingPeer, setIncomingPeer] = useState<PeerInfo | null>(null);

  // Active call
  const [active, setActive] = useState<CallRow | null>(null);
  const [activePeer, setActivePeer] = useState<PeerInfo | null>(null);
  const [isInitiator, setIsInitiator] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  // Loud "unavailable" banner shown when the callee doesn't pick up
  // within the ring timeout window.
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [escalateOpen, setEscalateOpen] = useState(false);
  // A call in progress shrunk to a small card, so the rest of the system can be used. The call itself carries on.
  const [minimized, setMinimized] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  // Use a hidden <video> element as the audio sink. On iOS Safari and
  // many Android browsers, audio attached to <audio> is routed to the
  // earpiece; routing the same MediaStream through a <video> element
  // forces playback through the loudspeaker.
  const remoteAudioRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const [remoteStreamVersion, setRemoteStreamVersion] = useState(0);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteSetRef = useRef(false);
  const readyRetryRef = useRef<number | null>(null);
  const callerSubscribedRef = useRef(false);
  const offerRetryRef = useRef<number | null>(null);
  const activePeerRef = useRef<PeerInfo | null>(null);
  useEffect(() => { activePeerRef.current = activePeer; }, [activePeer]);

  const ringtone = useRingtone();
  // Caller-side ringback tone (so the caller hears "ring ring" while waiting)
  const ringback = useRingtone();

  // Log a call event as a message in the direct conversation between
  // the current user and the peer so missed/declined/ended calls show
  // up inline in the chat (like WhatsApp).
  const logCallToChat = useCallback(async (
    peerAuthId: string,
    callType: CallType,
    outcome: 'missed' | 'declined' | 'ended' | 'outgoing',
    durationSec?: number,
  ) => {
    if (!myId) return;
    try {
      // Find existing DIRECT conversation between the two users. Group
      // conversations containing both users must never be used, otherwise the
      // call log lands in the group chat.
      const { data: mine } = await supabase
        .from('conversation_participants')
        .select('conversation_id')
        .eq('user_id', myId);
      const { data: theirs } = await supabase
        .from('conversation_participants')
        .select('conversation_id')
        .eq('user_id', peerAuthId);
      const mineIds = new Set((mine || []).map((r: any) => r.conversation_id));
      const shared = (theirs || [])
        .map((r: any) => r.conversation_id)
        .filter((id: string) => mineIds.has(id));

      let convId: string | undefined;
      if (shared.length > 0) {
        const { data: directConvs } = await supabase
          .from('conversations')
          .select('id')
          .in('id', shared)
          .eq('type', 'direct');
        for (const c of directConvs || []) {
          const { count } = await supabase
            .from('conversation_participants')
            .select('user_id', { count: 'exact', head: true })
            .eq('conversation_id', c.id);
          if ((count || 0) === 2) { convId = c.id; break; }
        }
      }

      if (!convId) {
        const { data: conv, error: convErr } = await supabase
          .from('conversations')
          .insert({ type: 'direct', created_by: myId })
          .select()
          .single();
        if (convErr || !conv) return;
        convId = conv.id;
        await supabase.from('conversation_participants').insert([
          { conversation_id: convId, user_id: myId },
          { conversation_id: convId, user_id: peerAuthId },
        ]);
      }

      const label =
        outcome === 'missed'   ? `📞 Missed ${callType} call`
      : outcome === 'declined' ? `📞 ${callType === 'video' ? 'Video' : 'Voice'} call declined`
      : outcome === 'ended'    ? `📞 ${callType === 'video' ? 'Video' : 'Voice'} call${durationSec ? ` · ${Math.floor(durationSec / 60)}:${String(durationSec % 60).padStart(2, '0')}` : ''}`
      :                          `📞 ${callType === 'video' ? 'Video' : 'Voice'} call`;

      await supabase.from('messages').insert({
        conversation_id: convId,
        sender_id: myId,
        sender_name: 'Call',
        content: label,
        type: 'text',
      });
    } catch (e) {
      console.warn('[call] log to chat failed', e);
    }
  }, [myId]);

  // Track when the active call was answered so we can report duration
  const answeredAtRef = useRef<number | null>(null);
  // Set to true when the caller has abandoned (timed out). Used to
  // ignore any late "answer/track" signals that might otherwise flip
  // the call back to active after we've already declared it unavailable.
  const abandonedRef = useRef(false);

  // Request OS-level notification permission on the first user gesture
  // (browsers ignore requestPermission() without a gesture). Once granted,
  // we can pop up an incoming-call notification even when the tab is in
  // the background — e.g. the user is watching a movie on YouTube.
  useEffect(() => { ensureNotificationPermission(); }, []);
  // Fetched once at sign-in, so the first call does not wait for the connection details.
  useEffect(() => { if (myId) void getIceConfig(); }, [myId]);

  const cleanup = useCallback(() => {
    try { pcRef.current?.close(); } catch {}
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    localStreamRef.current = null;
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    // Safety: always stop the ringtone on any cleanup
    try { ringtone.stop(); } catch {}
    try { ringback.stop(); } catch {}
    pendingIceRef.current = [];
    remoteSetRef.current = false;
    callerSubscribedRef.current = false;
    if (offerRetryRef.current) {
      window.clearInterval(offerRetryRef.current);
      offerRetryRef.current = null;
    }
    if (readyRetryRef.current) {
      window.clearInterval(readyRetryRef.current);
      readyRetryRef.current = null;
    }
    setActive(null);
    setMinimized(false);
    setActivePeer(null);
    setIsInitiator(false);
    setMuted(false);
    setCameraOff(false);
    setRemoteHasVideo(false);
    answeredAtRef.current = null;
    abandonedRef.current = false;
    remoteStreamRef.current = null;
    setRemoteStreamVersion(v => v + 1);
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
  }, [ringtone, ringback]);

  const sendSignal = useCallback((event: string, payload: any = {}) => {
    const current = activeRef.current;
    const peerId = current
      ? (current.caller_id === myId ? current.callee_id : current.caller_id)
      : null;
    channelRef.current?.send({
      type: 'broadcast',
      event,
      payload: augmentSignalPayload(event, payload, myId, peerId),
    });
  }, [myId]);

  // Fetch peer identity and portrait from the same secured directory used by chat.
  const fetchPeer = useCallback(async (authUserId: string): Promise<PeerInfo> => {
    try {
      const { data } = await (supabase as any).rpc('get_employee_directory');
      const row = (Array.isArray(data) ? data : []).find((item: any) => item.auth_user_id === authUserId);
      let safeName = typeof row?.name === 'string' && row.name.trim() ? row.name.trim() : '';
      if (!safeName) {
        const { data: displayName } = await supabase.rpc('get_employee_display_name' as any, {
          _auth_user_id: authUserId,
        });
        safeName = typeof displayName === 'string' && displayName.trim() ? displayName.trim() : 'Unknown user';
      }
      const initials = safeName
        .split(' ')
        .map((s: any) => s[0])
        .filter(Boolean)
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'U';

      return { name: safeName, avatarInitials: initials, avatarUrl: row?.avatar_url || undefined };
    } catch {
      return { name: 'Unknown user', avatarInitials: 'U' };
    }
  }, []);

  const acquireLocalStream = useCallback(async (type: CallType): Promise<MediaStream | null> => {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      });
    } catch (err: any) {
      toast({
        title: 'Microphone/Camera access denied',
        description: err?.message || 'Please allow access and try again.',
        variant: 'destructive',
      });
      return null;
    }
  }, [toast]);

  const sendOfferIfNeeded = useCallback(async (reason: string) => {
    const pc = pcRef.current;
    const current = activeRef.current;
    if (!pc || !current || !myId || current.caller_id !== myId || abandonedRef.current) return false;
    if (remoteSetRef.current) return false;
    if (pc.localDescription?.type === 'offer') {
      try {
        console.log('[call] re-sending offer', { reason, state: pc.signalingState });
        sendSignal('offer', { sdp: pc.localDescription.toJSON() });
        return true;
      } catch (e) {
        console.error('[call] offer resend error', e);
        return false;
      }
    }
    if (pc.signalingState !== 'stable') return false;
    try {
      console.log('[call] creating offer', { reason, status: current.status, state: pc.signalingState });
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendSignal('offer', { sdp: offer });
      return true;
    } catch (e) {
      console.error('[call] offer error', e);
      return false;
    }
  }, [myId, sendSignal]);

  // Build PC, attach local stream, set up signaling channel
  const setupPeer = useCallback(async (_callId: string, type: CallType, existingStream?: MediaStream | null): Promise<MediaStream | null> => {
    const stream = existingStream ?? await acquireLocalStream(type);
    if (!stream) return null;
    localStreamRef.current = stream;
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;

    const pc = new RTCPeerConnection(await getIceConfig());
    pcRef.current = pc;
    stream.getTracks().forEach(t => pc.addTrack(t, stream));

    pc.ontrack = (ev) => {
      const [remote] = ev.streams;
      // Caller already gave up — ignore any late media arrival.
      if (abandonedRef.current) return;
      // Remote media is flowing — stop the caller-side ringback.
      try { ringback.stop(); } catch {}
      // Save the remote stream; an effect attaches it to the audio/
      // video elements once they mount (the dialog may not be in the
      // DOM yet when ontrack fires).
      remoteStreamRef.current = remote!;
      // Track-level listener so we flip "has video" as soon as the
      // remote video track is actually live (video tracks often arrive
      // after the first ontrack fires with only audio).
      const recompute = () => setRemoteHasVideo(remote!.getVideoTracks().length > 0);
      recompute();
      remote!.onaddtrack = recompute;
      remote!.onremovetrack = recompute;
      setRemoteStreamVersion(v => v + 1);
      // Real connection signal: remote media is actually flowing.
      // Use this (not the 'ready' broadcast) to start the call timer.
      if (!answeredAtRef.current) {
        answeredAtRef.current = Date.now();
        setActive(prev => prev ? { ...prev, status: 'active' } as CallRow : prev);
        if (myId) {
          (async () => {
            try {
              await supabase.rpc('award_activity_reward' as any, {
                user_uuid: myId,
                activity_name: 'voice_call',
                context: { description: 'making a voice/video call' }
              });
            } catch (err) {
              console.warn('Loyalty reward for voice_call failed:', err);
            }
          })();
        }
      }
      console.log('[call] remote track received', {
        audio: remote!.getAudioTracks().length,
        video: remote!.getVideoTracks().length,
      });
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendSignal('ice', { candidate: ev.candidate.toJSON() });
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('[call] connection state:', pc.connectionState);
      if (pc.connectionState === 'failed') {
        toast({
          title: 'Call connection failed',
          description: 'Could not establish media. Check your network and try again.',
          variant: 'destructive',
        });
      }
    };
    pc.oniceconnectionstatechange = () => {
      console.log('[call] ice state:', pc.iceConnectionState);
    };

    return stream;
  }, [acquireLocalStream, sendSignal, toast]);

  // Join the per-call broadcast channel
  const joinChannel = useCallback((callId: string, onReady?: () => void) => {
    const ch = supabase.channel(`call:${callId}`, { config: { broadcast: { self: false } } });

    ch.on('broadcast', { event: 'ready' }, async () => {
      // Callee signals they're ready; caller creates offer
      await sendOfferIfNeeded('callee-ready');
    });

    ch.on('broadcast', { event: 'offer' }, async ({ payload }) => {
      const pc = pcRef.current;
      if (!pc) return;
      // Offer arrived — stop the ready-retry loop on the callee side
      if (readyRetryRef.current) {
        window.clearInterval(readyRetryRef.current);
        readyRetryRef.current = null;
      }
      try {
        const remoteDescription = normalizeSessionDescription(payload, 'offer');
        if (!remoteDescription) {
          console.warn('[call] ignoring malformed offer payload', payload);
          return;
        }
        if (pc.signalingState !== 'stable') {
          console.warn('[call] ignoring offer in non-stable state', pc.signalingState);
          return;
        }
        await pc.setRemoteDescription(new RTCSessionDescription(remoteDescription));
        remoteSetRef.current = true;
        for (const c of pendingIceRef.current) {
          try { await pc.addIceCandidate(c); } catch {}
        }
        pendingIceRef.current = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSignal('answer', { sdp: answer });
      } catch (e) { console.error('[call] answer error', e); }
    });

    ch.on('broadcast', { event: 'answer' }, async ({ payload }) => {
      const pc = pcRef.current;
      if (!pc) return;
      try {
        const remoteDescription = normalizeSessionDescription(payload, 'answer');
        if (!remoteDescription) {
          console.warn('[call] ignoring malformed answer payload', payload);
          return;
        }
        if (pc.signalingState !== 'have-local-offer') {
          console.warn('[call] ignoring answer without local offer', pc.signalingState);
          return;
        }
        await pc.setRemoteDescription(new RTCSessionDescription(remoteDescription));
        remoteSetRef.current = true;
        for (const c of pendingIceRef.current) {
          try { await pc.addIceCandidate(c); } catch {}
        }
        pendingIceRef.current = [];
      } catch (e) { console.error('[call] setRemote answer error', e); }
    });

    ch.on('broadcast', { event: 'ice' }, async ({ payload }) => {
      const pc = pcRef.current;
      if (!pc) return;
      const cand = normalizeIceCandidate(payload);
      if (!cand) {
        console.warn('[call] ignoring malformed ice payload', payload);
        return;
      }
      if (!remoteSetRef.current) {
        pendingIceRef.current.push(cand);
        return;
      }
      try { await pc.addIceCandidate(cand); } catch (e) { console.warn('[call] ice add error', e); }
    });

    ch.on('broadcast', { event: 'hangup' }, () => {
      toast({ title: 'Call ended', description: 'The other party hung up.' });
      cleanup();
    });

    ch.on('broadcast', { event: 'busy' }, () => {
      // Callee is already on another call — show a loud unavailable banner
      abandonedRef.current = true;
      try { ringback.stop(); } catch {}
      const peerName = activePeerRef.current?.name || 'They';
      const message = `${peerName} is currently on another call.`;
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(message);
          window.speechSynthesis.speak(u);
        }
      } catch {}
      setUnavailable(message);
      window.setTimeout(() => setUnavailable(null), 6000);
      cleanup();
    });

    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        callerSubscribedRef.current = true;
        const current = activeRef.current;
        if (current?.caller_id === myId) {
          if (offerRetryRef.current) window.clearInterval(offerRetryRef.current);
          offerRetryRef.current = window.setInterval(() => {
            void sendOfferIfNeeded('subscription-retry');
          }, 800);
          window.setTimeout(() => { void sendOfferIfNeeded('subscribed'); }, 150);
        }
        if (onReady) onReady();
      }
    });

    channelRef.current = ch;
  }, [cleanup, myId, sendOfferIfNeeded, sendSignal, toast]);

  // Outgoing call
  const startCall = useCallback(async (calleeAuthId: string, calleeName: string, type: CallType) => {
    if (!myId) {
      toast({ title: 'Not signed in', variant: 'destructive' });
      return;
    }
    if (active || incoming) {
      toast({ title: 'Already in a call', variant: 'destructive' });
      return;
    }
    // A colleague signed in nowhere cannot be rung: say so now instead of ringing for 30 seconds.
    // It is asked while the microphone opens, so it adds no wait; a check that fails or is slow lets the call go ahead.
    const reachCheck = (async (): Promise<{ reach?: string | null; message?: string | null } | null> => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return null;
        const answer = await fetch('/api/public/call-reach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ userId: calleeAuthId }),
          signal: AbortSignal.timeout(2000),
        });
        return answer.ok ? await answer.json() as { reach?: string | null; message?: string | null } : null;
      } catch (e) {
        console.warn('[call] reach check failed', e);
        return null;
      }
    })();
    const [found, localStream] = await Promise.all([reachCheck, acquireLocalStream(type)]);
    if (found?.reach === 'offline') {
      localStream?.getTracks().forEach(t => t.stop());
      toast({ title: `${calleeName || 'This colleague'} is offline`, description: found.message ?? 'They are not signed in right now, so the call cannot ring.' });
      return;
    }
    if (!localStream) return;
    const { data, error } = await supabase
      .from('call_sessions')
      .insert({
        caller_id: myId,
        callee_id: calleeAuthId,
        call_type: type,
        status: 'ringing',
        caller_name: employee?.name || user?.user_metadata?.["name"] || user?.email || null,
      } as any)
      .select()
      .single();
    if (error || !data) {
      localStream.getTracks().forEach(t => t.stop());
      toast({ title: 'Failed to start call', description: error?.message, variant: 'destructive' });
      return;
    }
    const row = data as CallRow;
    const peer = await fetchPeer(calleeAuthId);
    const initials = calleeName.split(' ').map(s => s[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'U';
    setActive(row);
    setActivePeer({ ...peer, name: calleeName || peer.name, avatarInitials: initials });
    setIsInitiator(true);

    const stream = await setupPeer(row.id, type, localStream);
    if (!stream) {
      // Mark as ended
      await supabase.from('call_sessions').update({ status: 'ended', ended_at: new Date().toISOString() }).eq('id', row.id);
      cleanup();
      return;
    }
    joinChannel(row.id);

    // Rings the colleague's phone app when it is closed or the phone is locked. Nothing here waits for it.
    tellPhones(row.id);

    // Fire-and-forget push notification to callee (mobile/Flutter background ringing)
    try {
      supabase.functions.invoke('send-call-push', {
        body: {
          callId: row.id,
          conversationId: null,
          callerName: employee?.name || user?.user_metadata?.["name"] || user?.email || 'Someone',
          callerId: myId,
          kind: type,
          calleeUserIds: [calleeAuthId],
        },
      }).catch((e) => console.warn('[call] send-call-push failed', e));
    } catch (e) {
      console.warn('[call] send-call-push invoke error', e);
    }

    // Start caller-side ringback so the caller hears "ring ring" while waiting.
    try { ringback.start(); } catch {}

    // Ringback / timeout
    setTimeout(async () => {
      // If we never got remote media, treat this as unanswered — no
      // matter what the DB row currently says. This prevents the call
      // from "ringing forever" or auto-picking up at the last second.
      if (answeredAtRef.current) return;
      if (!pcRef.current) return;

      // Mark abandoned FIRST so any in-flight ontrack/ready signals
      // arriving in the next few ms are ignored.
      abandonedRef.current = true;
      // Stop the ringback immediately so the caller doesn't keep
      // hearing "ring ring" while the unavailable banner shows.
      try { ringback.stop(); } catch {}

      try {
        await supabase
          .from('call_sessions')
          .update({ status: 'missed', ended_at: new Date().toISOString() })
          .eq('id', row.id);
      } catch {}
      // A phone still ringing from its alert stops.
      tellPhones(row.id);
      try { sendSignal('hangup', {}); } catch {}
      logCallToChat(calleeAuthId, type, 'missed');
      cleanup();

      // Loud, prominent unavailable banner + spoken announcement
      const message = `${calleeName} is currently unavailable, please try again later.`;
      setUnavailable(message);
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(message);
          u.volume = 1; u.rate = 1; u.pitch = 1;
          window.speechSynthesis.speak(u);
        }
      } catch {}
      window.setTimeout(() => setUnavailable(null), 6000);
    }, 30000);
  }, [myId, active, incoming, toast, acquireLocalStream, setupPeer, joinChannel, cleanup, sendSignal, logCallToChat, employee?.name, user?.user_metadata?.["name"], user?.email]);

  // Shared handler so realtime AND the polling fallback both go through
  // the same code path. We dedupe via a processed-ids set so a single
  // ringing row only ever fires the UI once even if realtime + poll
  // both deliver it.
  const processedIncomingRef = useRef<Set<string>>(new Set());
  const activeRef = useRef<CallRow | null>(null);
  const incomingRef = useRef<CallRow | null>(null);
  useEffect(() => { activeRef.current = active; }, [active]);
  useEffect(() => { incomingRef.current = incoming; }, [incoming]);

  useEffect(() => {
    if (!remoteSetRef.current && !answeredAtRef.current) return;
    if (offerRetryRef.current) {
      window.clearInterval(offerRetryRef.current);
      offerRetryRef.current = null;
    }
  }, [active?.status, remoteStreamVersion]);

  const handleIncomingRow = useCallback(async (row: CallRow) => {
    if (!myId) return;
    if (row.status !== 'ringing') return;
    if (processedIncomingRef.current.has(row.id)) return;
    processedIncomingRef.current.add(row.id);
    // Trim the set so it doesn't grow forever
    if (processedIncomingRef.current.size > 200) {
      processedIncomingRef.current = new Set(
        Array.from(processedIncomingRef.current).slice(-100),
      );
    }
    if (activeRef.current || incomingRef.current) {
            // Auto-decline — but first tell the caller we're busy so they
            // get a clear "on another call" message instead of a generic decline.
            try {
              const busyCh = supabase.channel(`call:${row.id}`, { config: { broadcast: { self: false } } });
              await new Promise<void>((resolve) => {
                let done = false;
                busyCh.subscribe((status) => {
                  if (status === 'SUBSCRIBED' && !done) { done = true; resolve(); }
                });
                setTimeout(() => { if (!done) { done = true; resolve(); } }, 1500);
              });
              await busyCh.send({ type: 'broadcast', event: 'busy', payload: { from: myId } });
              setTimeout(() => { try { supabase.removeChannel(busyCh); } catch {} }, 800);
            } catch {}
            await supabase.from('call_sessions').update({ status: 'declined', ended_at: new Date().toISOString() }).eq('id', row.id);
            return;
          }
          let peer = await fetchPeer(row.caller_id);
          const embeddedName = (row as any).caller_name as string | undefined;
          if (embeddedName && embeddedName.trim()) {
            const safeName = embeddedName.trim();
            const initials = safeName
              .split(' ')
              .map(s => s[0])
              .filter(Boolean)
              .slice(0, 2)
              .join('')
              .toUpperCase() || 'U';
            peer = { ...peer, name: safeName, avatarInitials: initials };
          }
          setIncoming(row);
          setIncomingPeer(peer);
          ringtone.start();

          // Surface an OS-level notification so the user sees the call
          // even when this tab is in the background (e.g. watching a movie
          // on another site). The in-app ringing dialog still shows when
          // they return to the tab.
          showCallNotification({
            title: `Incoming ${row.call_type} call`,
            body: `${peer.name} is calling you`,
            tag: `call-${row.id}`,
          });
          try { window.focus(); } catch {}
  }, [myId, fetchPeer, ringtone]);

  // Incoming call detection (realtime)
  useEffect(() => {
    if (!myId) return;
    const ch = supabase
      .channel(`incoming-calls:${myId}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'call_sessions', filter: `callee_id=eq.${myId}` },
        (payload) => handleIncomingRow(payload.new as CallRow),
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [myId, handleIncomingRow]);

  // Polling fallback — Edge (and Chrome with heavy throttling) can pause
  // or lag the realtime websocket when the tab is backgrounded, so the
  // INSERT event sometimes arrives many seconds late. Poll every 3s for
  // any ringing call addressed to me in the last 60s and run it through
  // the same handler (deduped via processedIncomingRef).
  useEffect(() => {
    if (!myId) return;
    let stopped = false;
    const poll = async () => {
      if (stopped) return;
      if (incomingRef.current || activeRef.current) return;
      try {
        const since = new Date(Date.now() - 60_000).toISOString();
        const { data } = await supabase
          .from('call_sessions')
          .select('*')
          .eq('callee_id', myId)
          .eq('status', 'ringing')
          .gte('started_at', since)
          .order('started_at', { ascending: false })
          .limit(1);
        const row = data?.[0] as CallRow | undefined;
        if (row) await handleIncomingRow(row);
      } catch {}
    };
    const id = window.setInterval(poll, 3000);
    const onVis = () => { if (!document.hidden) poll(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    poll();
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
    };
  }, [myId, handleIncomingRow]);

  // Watch active call for remote-side changes
  useEffect(() => {
    if (!active) return;
    const ch = supabase
      .channel(`call-watch:${active.id}`)
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'call_sessions', filter: `id=eq.${active.id}` },
        (payload) => {
          const row = payload.new as CallRow;
          if (row.status === 'active' && !answeredAtRef.current && !abandonedRef.current) {
            answeredAtRef.current = Date.now();
            // Reflect the answered state locally so the caller's UI
            // stops showing "Ringing…" and switches to "Connected".
            setActive(row);
          }
          if (row.status === 'declined' || row.status === 'ended' || row.status === 'missed') {
            toast({ title: row.status === 'declined' ? 'Call declined' : 'Call ended' });
            sendSignal('hangup', {});
            // Caller logs the outcome so it appears once in the shared chat
            if (isInitiator && active) {
              const peerId = active.caller_id === myId ? active.callee_id : active.caller_id;
              const dur = answeredAtRef.current ? Math.floor((Date.now() - answeredAtRef.current) / 1000) : undefined;
              const outcome: 'declined' | 'missed' | 'ended' =
                row.status === 'declined' ? 'declined'
              : row.status === 'missed'   ? 'missed'
              : 'ended';
              logCallToChat(peerId, active.call_type, outcome, dur);
            }
            cleanup();
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [active, cleanup, sendSignal, toast, isInitiator, myId, logCallToChat]);

  // Watch the incoming (ringing) call so the ringtone stops if the
  // caller hangs up / cancels / times out before the callee answers.
  useEffect(() => {
    if (!incoming) return;
    const incomingId = incoming.id;
    const dismissIfNotRinging = (row: CallRow | null | undefined) => {
      if (!row) return false;
      // A call nobody closed (the caller lost the connection or shut the app) stops ringing here too.
      const stale = ringIsStale(row);
      if (row.status !== 'ringing' || stale) {
        ringtone.stop();
        setIncoming(null);
        setIncomingPeer(null);
        if (row.status === 'missed' || stale) {
          toast({ title: 'Missed call', description: `${incomingPeer?.name || 'Caller'} tried to reach you.` });
        } else if (row.status === 'ended' || row.status === 'declined') {
          toast({ title: 'Call canceled', description: `${incomingPeer?.name || 'Caller'} hung up.` });
        }
        return true;
      }
      return false;
    };
    const ch = supabase
      .channel(`incoming-watch:${incomingId}`)
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'call_sessions', filter: `id=eq.${incomingId}` },
        (payload) => { dismissIfNotRinging(payload.new as CallRow); }
      )
      .subscribe();
    // Polling fallback — Edge/throttled tabs sometimes miss the UPDATE
    // event, leaving the "ringing" popup stuck after the caller hangs up.
    // Re-check the row every 2s as a safety net.
    let stopped = false;
    const poll = async () => {
      if (stopped) return;
      try {
        const { data } = await supabase
          .from('call_sessions')
          .select('*')
          .eq('id', incomingId)
          .maybeSingle();
        dismissIfNotRinging(data as CallRow | null);
      } catch {}
    };
    const id = window.setInterval(poll, 2000);
    return () => {
      stopped = true;
      window.clearInterval(id);
      supabase.removeChannel(ch);
    };
  }, [incoming, incomingPeer, ringtone, toast]);

  const acceptIncoming = useCallback(async () => {
    if (!incoming || !incomingPeer) return;
    ringtone.stop();
    const row = incoming;
    const peer = incomingPeer;
    setActive(row);
    setActivePeer(peer);
    setIsInitiator(false);
    setIncoming(null);
    setIncomingPeer(null);

    const localStream = await acquireLocalStream(row.call_type);
    const stream = await setupPeer(row.id, row.call_type, localStream);
    if (!stream) {
      await supabase.from('call_sessions').update({ status: 'declined', ended_at: new Date().toISOString() }).eq('id', row.id);
      cleanup();
      return;
    }
    await supabase.from('call_sessions').update({ status: 'active', answered_at: new Date().toISOString() }).eq('id', row.id);
    answeredAtRef.current = Date.now();
    joinChannel(row.id, () => {
      // Tell caller we're ready so they create the offer. The caller's
      // channel may not have finished subscribing yet, so retry until
      // we receive the offer (remoteSetRef flips true) or give up.
      sendSignal('ready', {});
      let attempts = 0;
      readyRetryRef.current = window.setInterval(() => {
        attempts += 1;
        if (remoteSetRef.current || attempts > 20) {
          if (readyRetryRef.current) {
            window.clearInterval(readyRetryRef.current);
            readyRetryRef.current = null;
          }
          return;
        }
        sendSignal('ready', {});
      }, 600);
    });
  }, [incoming, incomingPeer, ringtone, acquireLocalStream, setupPeer, joinChannel, sendSignal, cleanup]);

  const declineIncoming = useCallback(async () => {
    if (!incoming) return;
    ringtone.stop();
    const row = incoming;
    await supabase
      .from('call_sessions')
      .update({ status: 'declined', ended_at: new Date().toISOString() })
      .eq('id', row.id);
    setIncoming(null);
    setIncomingPeer(null);
  }, [incoming, ringtone]);

  const hangup = useCallback(async () => {
    if (!active) return;
    const id = active.id;
    const peerId = active.caller_id === myId ? active.callee_id : active.caller_id;
    const dur = answeredAtRef.current ? Math.floor((Date.now() - answeredAtRef.current) / 1000) : undefined;
    const wasInitiator = isInitiator;
    const callType = active.call_type;
    sendSignal('hangup', {});
    await supabase.from('call_sessions').update({ status: 'ended', ended_at: new Date().toISOString() }).eq('id', id);
    // Hung up before the colleague answered: a phone still ringing from its alert stops.
    if (wasInitiator && !answeredAtRef.current) tellPhones(id);
    if (wasInitiator) {
      logCallToChat(peerId, callType, 'ended', dur);
    }
    cleanup();
  }, [active, cleanup, sendSignal, myId, isInitiator, logCallToChat]);

  const toggleMute = useCallback(() => {
    const s = localStreamRef.current;
    if (!s) return;
    s.getAudioTracks().forEach(t => { t.enabled = !t.enabled; });
    setMuted(prev => !prev);
  }, []);

  const toggleCamera = useCallback(() => {
    const s = localStreamRef.current;
    if (!s) return;
    s.getVideoTracks().forEach(t => { t.enabled = !t.enabled; });
    setCameraOff(prev => !prev);
  }, []);

  const value = useMemo<CallContextValue>(() => ({
    startCall,
    inCall: !!active || !!incoming,
  }), [startCall, active, incoming]);

  const isVideo = active?.call_type === 'video';

  // Attach the remote stream to the audio/video sinks whenever either
  // the stream or the elements become available (Radix dialogs mount
  // their content lazily, so refs may be null when ontrack fires).
  useEffect(() => {
    const stream = remoteStreamRef.current;
    if (!stream) return;
    if (remoteAudioRef.current && remoteAudioRef.current.srcObject !== stream) {
      remoteAudioRef.current.srcObject = stream;
      remoteAudioRef.current.volume = 1.0;
      try { (remoteAudioRef.current as any).setSinkId?.('default'); } catch {}
      remoteAudioRef.current.play().catch(err => console.warn('[call] audio play blocked', err));
    }
    if (remoteVideoRef.current && remoteVideoRef.current.srcObject !== stream) {
      remoteVideoRef.current.srcObject = stream;
      remoteVideoRef.current.play().catch(() => {});
    }
    // Opening a minimised call again draws the pictures afresh, so your own camera is attached again too.
    const mine = localStreamRef.current;
    if (mine && localVideoRef.current && localVideoRef.current.srcObject !== mine) localVideoRef.current.srcObject = mine;
  }, [remoteStreamVersion, active, remoteHasVideo, minimized]);

  // Tick once a second to refresh the call duration display
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setTick(t => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const formatDuration = (startMs: number | null) => {
    if (!startMs) return null;
    const total = Math.floor((Date.now() - startMs) / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <CallContext.Provider value={value}>
      {children}

      {/* Incoming call dialog */}
      <Dialog open={!!incoming} onOpenChange={(o) => { if (!o) declineIncoming(); }}>
        <DialogContent className="sm:max-w-sm">
          <div className="flex flex-col items-center gap-4 py-4">
            <PhoneIncoming className="h-8 w-8 text-primary animate-pulse" />
            <Avatar className="h-20 w-20">
              <SignedAvatarImage src={incomingPeer?.avatarUrl!} alt={incomingPeer?.name || 'Caller'} />
              <AvatarFallback className="text-xl bg-primary/10 text-primary">
                {incomingPeer?.avatarInitials || 'U'}
              </AvatarFallback>
            </Avatar>
            <div className="text-center">
              <p className="text-lg font-semibold">{incomingPeer?.name || 'Incoming call'}</p>
              <p className="text-sm text-muted-foreground capitalize">
                Incoming {incoming?.call_type} call…
              </p>
            </div>
            <div className="flex gap-3 mt-2">
              <Button variant="destructive" onClick={declineIncoming} className="rounded-full h-14 w-14 p-0">
                <PhoneOff className="h-6 w-6" />
              </Button>
              <Button onClick={acceptIncoming} className="rounded-full h-14 w-14 p-0 bg-green-600 hover:bg-green-700">
                <Phone className="h-6 w-6" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Active call dialog */}
      {/* Hidden audio sink — always plays the remote stream so audio
          works even when the video element is hidden (audio-only) and
          while the call is minimised, so it lives outside the dialog.
          Using <video> instead of <audio> forces loudspeaker output
          on iOS/Android instead of the earpiece. */}
      {active && (
        <video
          ref={remoteAudioRef}
          autoPlay
          playsInline
          // muted attribute would silence it; we want it audible.
          className="fixed w-0 h-0 opacity-0 pointer-events-none"
        />
      )}

      {/* Minimised call: a small card that stays on every page */}
      {active && minimized && (
        <div className="fixed bottom-4 right-4 z-[100] w-72 max-w-[calc(100vw-2rem)] rounded-xl border bg-card shadow-2xl overflow-hidden animate-in slide-in-from-bottom">
          <div className="flex items-center gap-2 px-3 py-2 bg-primary text-primary-foreground">
            <Phone className="h-4 w-4 shrink-0" />
            <p className="text-xs font-medium truncate min-w-0 flex-1">{activePeer?.name || 'Call'}</p>
            <span className="text-xs font-mono tabular-nums shrink-0">
              {isInitiator && active.status === 'ringing' ? 'Ringing…' : (formatDuration(answeredAtRef.current) || 'Connecting…')}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1 p-2 bg-background">
            <Button size="sm" variant={muted ? 'destructive' : 'secondary'} onClick={toggleMute} className="h-9 w-9 p-0 rounded-full" aria-label={muted ? 'Unmute' : 'Mute'}>
              {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setMinimized(false)} className="h-9 px-3 rounded-full text-xs">
              Open call
            </Button>
            <Button size="sm" variant="destructive" onClick={hangup} className="h-9 px-3 rounded-full text-xs">
              <PhoneOff className="h-4 w-4 mr-1" /> Hang up
            </Button>
          </div>
        </div>
      )}

      <Dialog open={!!active && !minimized} onOpenChange={(o) => { if (!o && active) setMinimized(true); }}>
        <DialogContent
          hideCloseButton
          className="sm:max-w-3xl p-0 overflow-hidden bg-black text-white border-0"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <div className="relative w-full aspect-video bg-neutral-900">

            {/* Remote video / audio-only fallback */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`w-full h-full object-cover ${isVideo && remoteHasVideo ? '' : 'hidden'}`}
            />
            {!(isVideo && remoteHasVideo) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                <Avatar className="h-24 w-24">
                  <SignedAvatarImage src={activePeer?.avatarUrl!} alt={activePeer?.name || 'Caller'} />
                  <AvatarFallback className="text-2xl bg-primary/20 text-primary-foreground">
                    {activePeer?.avatarInitials || 'U'}
                  </AvatarFallback>
                </Avatar>
                <p className="text-lg font-semibold">{activePeer?.name}</p>
                <p className="text-sm text-white/70">
                  {isInitiator && active?.status === 'ringing'
                    ? 'Ringing…'
                    : (formatDuration(answeredAtRef.current) || 'Connecting…')}
                </p>
              </div>
            )}

            {/* Local PIP */}
            {isVideo && (
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className="absolute bottom-4 right-4 w-32 h-24 object-cover rounded-md border border-white/20 bg-black"
              />
            )}

            {/* Header */}
            <div className="absolute top-3 left-4 right-4 flex justify-between items-center text-sm">
              <span className="font-medium">{activePeer?.name}</span>
              <span className="flex items-center gap-2 text-xs opacity-80">
                {answeredAtRef.current && (
                  <span className="font-mono tabular-nums">{formatDuration(answeredAtRef.current)}</span>
                )}
                <span className="uppercase tracking-wide opacity-70">{active?.call_type}</span>
              </span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-center gap-3 p-4 bg-neutral-950">
            <Button
              variant={muted ? 'destructive' : 'secondary'}
              onClick={toggleMute}
              className="rounded-full h-12 w-12 p-0"
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </Button>
            {isVideo && (
              <Button
                variant={cameraOff ? 'destructive' : 'secondary'}
                onClick={toggleCamera}
                className="rounded-full h-12 w-12 p-0"
                aria-label={cameraOff ? 'Camera on' : 'Camera off'}
              >
                {cameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
              </Button>
            )}
            <Button
              variant="destructive"
              onClick={hangup}
              className="rounded-full h-12 w-12 p-0"
              aria-label="Hang up"
            >
              <PhoneOff className="h-5 w-5" />
            </Button>
            <Button
              variant="secondary"
              onClick={() => setMinimized(true)}
              className="rounded-full h-12 w-12 p-0"
              aria-label="Minimise call"
              title="Minimise call to keep working"
            >
              <Minimize2 className="h-5 w-5" />
            </Button>
            <Button
              variant="secondary"
              onClick={() => setEscalateOpen(true)}
              className="rounded-full h-12 w-12 p-0"
              aria-label="Add person to call"
              title="Invite someone else"
            >
              <UserPlus className="h-5 w-5" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Escalate 1:1 call -> group call by inviting more people */}
      <EscalateCallDialog
        open={escalateOpen}
        onClose={() => setEscalateOpen(false)}
        currentPeer={active && activePeer ? {
          userId: active.caller_id === myId ? active.callee_id : active.caller_id,
          name: activePeer.name,
        } : null}
        callType={(active?.call_type as 'audio' | 'video') || 'audio'}
        onEscalate={() => { setEscalateOpen(false); hangup(); }}
      />

      {/* Unavailable banner — shown when ringing times out */}
      <Dialog open={!!unavailable} onOpenChange={(o) => { if (!o) setUnavailable(null); }}>
        <DialogContent className="sm:max-w-md border-destructive">
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <div className="h-16 w-16 rounded-full bg-destructive/10 flex items-center justify-center">
              <PhoneOff className="h-8 w-8 text-destructive" />
            </div>
            <p className="text-xl font-bold text-destructive">
              {unavailable}
            </p>
            <Button onClick={() => setUnavailable(null)} className="mt-2">
              OK
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </CallContext.Provider>
  );
};

export const useCall = () => {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error('useCall must be used within CallProvider');
  return ctx;
};