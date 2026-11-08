import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAccountKey, getCurrentUser, markCallingEnabled, subscribeToAccount } from '@/lib/accountStore';
import { registerCallingLifecycle } from '@/lib/callingLifecycle';
import { callingError, callingOptions, callingTimeout, connectCalling, disconnectCalling, inviteCall, pollCalls, updateCall, type CallingCandidate, type CallingDescription, type CallingEvent, type CallingMember } from '@/lib/callingApi';
import { CallingContext, type CallMode, type CallView } from './CallingContext';
import { CallOverlay } from './CallOverlay';

export function CallingProvider({ children }: { children: React.ReactNode }) {
  'use no memo';
  useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  const accountKey = getAccountKey();
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [members, setMembers] = useState<CallingMember[]>([]);
  const [error, setError] = useState('');
  const [call, setCall] = useState<CallView | null>(null);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const token = useRef('');
  const pendingConnection = useRef<Promise<void> | null>(null);
  const cursor = useRef(0);
  const current = useRef<CallView | null>(null);
  const description = useRef<CallingDescription | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const pendingIce = useRef<CallingCandidate[]>([]);
  const outgoingIce = useRef<CallingCandidate[]>([]);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);
  const requesting = useRef(false);
  const handlers = useRef<(event: CallingEvent) => Promise<void>>(async () => {});
  const supported = typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  function show(next: CallView | null) { current.current = next; setCall(next); }
  function clear() {
    generation.current++;
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = null;
    if (pc.current) { pc.current.onconnectionstatechange = null; pc.current.onicecandidate = null; pc.current.ontrack = null; pc.current.close(); pc.current = null; }
    localRef.current?.getTracks().forEach(t => t.stop());
    localRef.current = null; setLocal(null); setRemote(null);
    pendingIce.current = []; outgoingIce.current = []; description.current = null;
    show(null); setMuted(false); setCameraOff(false); setBusy(false);
  }
  function end(decline = false) {
    const active = current.current;
    const auth = token.current;
    clear();
    if (active?.id && auth) void updateCall(active.id, { action: decline ? 'decline' : 'end' }, callingOptions(auth)).catch(e => {
      if ((e as { status?: number }).status !== 404) setError(callingError(e));
    });
  }
  function disconnect() {
    const auth = token.current;
    token.current = '';
    clear(); setConnected(false); setMembers([]);
    if (auth) void disconnectCalling(callingOptions(auth)).catch(() => {});
  }
  useEffect(() => registerCallingLifecycle(() => token.current, () => pendingConnection.current), []);
  useEffect(() => {
    disconnect();
    return disconnect;
    // A login/logout change must revoke the old caller's session and stop media.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountKey]);
  useEffect(() => {
    if (!connected) return;
    let cancelled = false, polling = false, failures = 0;
    const poll = async () => {
      if (polling || requesting.current || !token.current || cancelled) return;
      polling = true;
      const auth = token.current;
      try {
        const result = await pollCalls({ after: cursor.current }, callingOptions(auth));
        if (cancelled || auth !== token.current) return;
        failures = 0; cursor.current = result.cursor; setMembers(result.members);
        for (const event of result.events) await handlers.current(event);
      } catch (e) {
        if (cancelled) return;
        if ((e as { status?: number }).status === 401 || ++failures >= 3) {
          setError('Calling connection was lost. Reconnect to receive calls.');
          disconnect();
        }
      } finally { polling = false; }
    };
    void poll();
    const interval = setInterval(() => void poll(), 1000);
    const unload = () => {
      localRef.current?.getTracks().forEach(t => t.stop());
      pc.current?.close();
      if (token.current) void disconnectCalling({ ...callingOptions(token.current), keepalive: true }).catch(() => {});
    };
    window.addEventListener('pagehide', unload);
    return () => { cancelled = true; clearInterval(interval); window.removeEventListener('pagehide', unload); };
    // Latest event handler lives in a ref; polling must not restart on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  function connect(password?: string): Promise<void> {
    if (pendingConnection.current) return pendingConnection.current;
    const task = connectAccount(password);
    pendingConnection.current = task;
    void task.finally(() => { pendingConnection.current = null; });
    return task;
  }
  async function connectAccount(password?: string) {
    const user = getCurrentUser();
    if (!user || !supported || busy) return;
    const key = getAccountKey(user);
    setBusy(true); setError('');
    try {
      const session = await connectCalling({ method: user.method, contact: user.contact, password: password || user.password, name: user.name, username: user.username }, { signal: callingTimeout() });
      if (key !== getAccountKey()) {
        void disconnectCalling(callingOptions(session.token)).catch(() => {}); return;
      }
      await markCallingEnabled(key);
      if (key !== getAccountKey()) {
        void disconnectCalling(callingOptions(session.token)).catch(() => {}); return;
      }
      token.current = session.token; cursor.current = session.cursor; setConnected(true);
    } catch (e) { setError(callingError(e)); }
    finally { setBusy(false); }
  }
  async function flushIce() {
    const peer = pc.current;
    if (!peer?.remoteDescription) return;
    for (const candidate of pendingIce.current.splice(0)) await peer.addIceCandidate(candidate);
  }
  async function sendIce(candidate: CallingCandidate) {
    const id = current.current?.id;
    if (!id) { outgoingIce.current.push(candidate); return; }
    const auth = token.current;
    await updateCall(id, { action: 'ice', candidate }, callingOptions(auth));
  }
  async function prepare(mode: CallMode, expected: number) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true, video: mode === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false,
    });
    if (expected !== generation.current) { stream.getTracks().forEach(t => t.stop()); throw new Error('Call canceled'); }
    localRef.current = stream; setLocal(stream);
    const peer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    pc.current = peer;
    stream.getTracks().forEach(track => peer.addTrack(track, stream));
    peer.onicecandidate = event => {
      if (event.candidate) void sendIce({
        candidate: event.candidate.candidate,
        sdpMid: event.candidate.sdpMid,
        sdpMLineIndex: event.candidate.sdpMLineIndex,
      }).catch(e => {
        if (current.current && (e as { status?: number }).status !== 404) setError(callingError(e));
      });
    };
    peer.ontrack = event => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      setRemote(previous => {
        if (event.streams[0]) return stream;
        if (!previous) return stream;
        if (!previous.getTracks().some(t => t.id === event.track.id)) previous.addTrack(event.track);
        return previous;
      });
    };
    peer.onconnectionstatechange = () => {
      if (pc.current !== peer || !current.current) return;
      if (peer.connectionState === 'connected') {
        if (timeout.current) clearTimeout(timeout.current);
        show({ ...current.current, phase: 'connected' }); setError('');
      } else if (peer.connectionState === 'disconnected') {
        show({ ...current.current, phase: 'reconnecting' });
      } else if (peer.connectionState === 'failed') {
        end(); setError('This network could not connect the call. Try the same Wi-Fi network; some networks need a relay service.');
      }
    };
    return peer;
  }
  function connectionTimeout() {
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = setTimeout(() => {
      if (current.current && current.current.phase !== 'connected') {
        end(); setError('The call could not connect on this network. Try the same Wi-Fi network. A relay service may be needed.');
      }
    }, 25000);
  }
  async function start(member: CallingMember, mode: CallMode) {
    if (!connected || current.current || requesting.current) return;
    const expected = ++generation.current;
    requesting.current = true; setBusy(true); setError('');
    show({ id: '', mode, peer: member, phase: 'preparing' });
    try {
      const peer = await prepare(mode, expected);
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      if (expected !== generation.current) return;
      const result = await inviteCall({ recipientId: member.id, mode, description: { type: 'offer', sdp: offer.sdp! } }, callingOptions(token.current));
      if (expected !== generation.current) {
        void updateCall(result.callId, { action: 'end' }, callingOptions(token.current)).catch(() => {}); return;
      }
      show({ id: result.callId, mode, peer: member, phase: 'ringing' });
      for (const candidate of outgoingIce.current.splice(0)) await sendIce(candidate);
    } catch (e) { if (expected === generation.current) { end(); setError(callingError(e)); } }
    finally { requesting.current = false; setBusy(false); }
  }
  async function answer() {
    const active = current.current, offer = description.current;
    if (!active || active.phase !== 'incoming' || !offer || requesting.current) return;
    const expected = ++generation.current;
    requesting.current = true; setBusy(true); setError('');
    show({ ...active, phase: 'preparing' });
    try {
      const peer = await prepare(active.mode, expected);
      await peer.setRemoteDescription(offer);
      await flushIce();
      const response = await peer.createAnswer();
      await peer.setLocalDescription(response);
      if (expected !== generation.current) return;
      await updateCall(active.id, { action: 'answer', description: { type: 'answer', sdp: response.sdp! } }, callingOptions(token.current));
      if (expected !== generation.current) return;
      show({ ...active, phase: peer.connectionState === 'connected' ? 'connected' : 'connecting' });
      if (peer.connectionState !== 'connected') connectionTimeout();
    } catch (e) {
      if (expected === generation.current) {
        if ((e as { status?: number }).status === 409) clear();
        else end();
        setError(callingError(e));
      }
    }
    finally { requesting.current = false; setBusy(false); }
  }
  handlers.current = async event => {
    if (event.kind === 'incoming') {
      if (current.current || !event.peer || !event.mode || !event.description) return;
      description.current = event.description; setError('');
      show({ id: event.callId, mode: event.mode, peer: event.peer, phase: 'incoming' });
      return;
    }
    if (event.callId !== current.current?.id) return;
    if (event.kind === 'ended') {
      clear(); setError(`Last call: ${event.reason ?? 'Call ended.'}`); return;
    }
    try {
      if (event.kind === 'accepted' && event.description && pc.current) {
        await pc.current.setRemoteDescription(event.description); await flushIce();
        if (current.current && pc.current.connectionState !== 'connected') {
          show({ ...current.current, phase: 'connecting' }); connectionTimeout();
        }
      } else if (event.kind === 'ice' && event.candidate) {
        pendingIce.current.push(event.candidate); await flushIce();
      }
    } catch (e) { end(); setError(callingError(e)); }
  };
  function toggleMute() {
    const track = localRef.current?.getAudioTracks()[0];
    if (track) { track.enabled = !track.enabled; setMuted(!track.enabled); }
  }
  function toggleCamera() {
    const track = localRef.current?.getVideoTracks()[0];
    if (track) { track.enabled = !track.enabled; setCameraOff(!track.enabled); }
  }
  return <CallingContext.Provider value={{ supported, connected, busy, members, error, call, muted, cameraOff, connect, disconnect, start, answer, end, toggleMute, toggleCamera }}>
    {children}
    <CallOverlay local={local} remote={remote} />
  </CallingContext.Provider>;
}
