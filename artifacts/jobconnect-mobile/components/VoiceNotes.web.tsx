import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CallingContext } from '@/components/calling/CallingContext';
import { useColors } from '@/hooks/useColors';

const time = (milliseconds: number) => {
  const seconds = Number.isFinite(milliseconds) ? Math.max(0, Math.floor(milliseconds / 1000)) : 0;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
type Capture = { recorder: MediaRecorder; stream: MediaStream; send: boolean; started: number };

export function VoiceNoteRecorder({ onRecorded, onError, onStarted }: {
  onRecorded: (uri: string, duration: number) => void | Promise<void>;
  onError: (message: string) => void;
  onStarted?: () => void;
}) {
  "use no memo";
  const colors = useColors();
  const call = useContext(CallingContext)?.call;
  const blocked = useRef(false);
  blocked.current = !!call;
  const focused = useRef(false);
  const generation = useRef(0);
  const capture = useRef<Capture | undefined>(undefined);
  const lock = useRef(false);
  const callbacks = useRef({ onRecorded, onError, onStarted });
  callbacks.current = { onRecorded, onError, onStarted };
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const cancel = useCallback(() => {
    generation.current++;
    const current = capture.current;
    if (current) {
      current.send = false;
      if (current.recorder.state !== 'inactive') current.recorder.stop();
      current.stream.getTracks().forEach(track => track.stop());
    }
    if (focused.current) { setRecording(false); setElapsed(0); }
  }, []);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; cancel(); };
  }, [cancel]));
  useEffect(() => {
    if (!call) return;
    const wasRecording = !!capture.current || lock.current;
    cancel();
    if (wasRecording) callbacks.current.onError('Voice-note recording was canceled for the incoming call. No recording was sent.');
  }, [!!call, cancel]);
  useEffect(() => {
    if (!recording) return;
    const interval = setInterval(() => {
      if (capture.current) setElapsed(Date.now() - capture.current.started);
    }, 200);
    return () => clearInterval(interval);
  }, [recording]);
  const start = async () => {
    if (lock.current || capture.current || blocked.current || !focused.current) return;
    lock.current = true; setBusy(true);
    const expected = ++generation.current;
    let stream: MediaStream | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('unsupported');
      // One capture request: a separate permission probe can stop the input before recording.
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (expected !== generation.current || blocked.current || !focused.current) { stream.getTracks().forEach(track => track.stop()); return; }
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const current: Capture = { recorder, stream, send: false, started: Date.now() };
      const chunks: BlobPart[] = [];
      capture.current = current;
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        current.send = false;
        current.stream.getTracks().forEach(track => track.stop());
        if (capture.current === current) capture.current = undefined;
        if (focused.current) { setRecording(false); setBusy(false); callbacks.current.onError('Recording stopped unexpectedly. Please try again.'); }
      };
      recorder.onstop = async () => {
        const duration = Date.now() - current.started;
        current.stream.getTracks().forEach(track => track.stop());
        if (capture.current === current) capture.current = undefined;
        if (focused.current) { setRecording(false); setElapsed(0); }
        let uri: string | undefined;
        try {
          if (!current.send || !focused.current || blocked.current || expected !== generation.current) return;
          const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
          if (!blob.size) throw new Error('No audio was recorded.');
          uri = URL.createObjectURL(blob);
          await callbacks.current.onRecorded(uri, duration);
        } catch (error) {
          if (focused.current) callbacks.current.onError(error instanceof Error ? error.message : 'Could not save the recording.');
        } finally {
          if (uri) URL.revokeObjectURL(uri);
          lock.current = false;
          if (focused.current) setBusy(false);
        }
      };
      recorder.start();
      callbacks.current.onStarted?.();
      setRecording(true); setElapsed(0);
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      capture.current = undefined;
      if (focused.current) {
        setRecording(false);
        callbacks.current.onError(error instanceof Error && error.message === 'unsupported'
          ? 'Voice recording is not supported by this browser.'
          : 'Could not start recording. Allow microphone access, or open the app in its own browser tab.');
      }
    } finally {
      lock.current = false;
      if (focused.current) setBusy(false);
    }
  };
  const stop = (send: boolean) => {
    const current = capture.current;
    if (!current || lock.current) return;
    lock.current = true; setBusy(true);
    current.send = send;
    if (current.recorder.state !== 'inactive') current.recorder.stop();
    current.stream.getTracks().forEach(track => track.stop());
  };
  return <View style={{ gap: 12, marginTop: 18 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={recording ? 'Stop and send voice note' : 'Record voice note'} disabled={busy || !!call} onPress={() => recording ? stop(true) : void start()} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 }}>
      <Feather name={recording ? 'square' : 'mic'} size={20} color={recording ? colors.destructive : colors.primary} />
      <Text style={{ color: colors.primary }}>{busy ? 'Please wait...' : recording ? `Recording ${time(elapsed)} · Stop and send` : 'Record voice note'}</Text>
    </Pressable>
    {recording && <Pressable accessibilityRole="button" accessibilityLabel="Cancel voice recording" disabled={busy} onPress={() => stop(false)}><Text style={{ color: colors.destructive }}>Cancel recording</Text></Pressable>}
  </View>;
}

export function VoiceNotePlayback({ uri, duration, onError }: { uri: string; duration: number; onError: (message: string) => void }) {
  const colors = useColors();
  const call = useContext(CallingContext)?.call;
  const audio = useRef<HTMLAudioElement>(null);
  const blocked = useRef(false);
  blocked.current = !!call;
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  useFocusEffect(useCallback(() => () => { audio.current?.pause(); }, []));
  useEffect(() => { if (call) audio.current?.pause(); }, [!!call]);
  const toggle = async () => {
    const player = audio.current;
    if (!player || blocked.current) return;
    try {
      if (!player.paused) player.pause();
      else { if (player.ended) player.currentTime = 0; await player.play(); if (blocked.current) player.pause(); }
    } catch { onError('Could not play this voice note. Please try again.'); }
  };
  return <View>
    <audio ref={audio} src={uri} preload="metadata" style={{ display: 'none' }} onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={event => setPosition(event.currentTarget.currentTime)} onError={() => { setPlaying(false); onError('This voice note could not be loaded.'); }} />
    <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause voice note' : 'Play voice note'} disabled={!!call} onPress={() => void toggle()} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 }}>
      <Feather name={playing ? 'pause' : 'play'} size={20} color={colors.primary} />
      <Text style={{ color: colors.foreground }}>Voice note · {time(position * 1000)} / {time(duration)}</Text>
    </Pressable>
  </View>;
}
