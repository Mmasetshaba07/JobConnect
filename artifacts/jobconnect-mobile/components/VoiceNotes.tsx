import { Feather } from '@expo/vector-icons';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { CallingContext } from '@/components/calling/CallingContext';

const durationText = (milliseconds: number) => {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export function VoiceNoteRecorder({ onRecorded, onError, onStarted }: {
  onRecorded: (uri: string, duration: number) => void | Promise<void>;
  onError: (message: string) => void;
  onStarted?: () => void;
}) {
  "use no memo";
  const colors = useColors();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const status = useAudioRecorderState(recorder);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const calling = useContext(CallingContext);
  const blocked = useRef(false);
  const interrupted = useRef(false);
  blocked.current = !!calling?.call;
  useEffect(() => {
    if (!blocked.current) { interrupted.current = false; return; }
    if (!status.isRecording || interrupted.current) return;
    interrupted.current = true;
    void (async () => {
      try {
        if (recorder.isRecording) await recorder.stop();
        onError('Voice-note recording was canceled for the incoming call. No recording was sent.');
      } catch { onError('Could not stop the voice recording. Leave this conversation to stop it.'); }
      finally {
        await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        setBusy(false);
      }
    })();
  }, [calling?.call, status.isRecording, recorder]);
  useFocusEffect(useCallback(() => {
    active.current = true;
    return () => {
      active.current = false;
      void (async () => {
        try { if (recorder.isRecording) await recorder.stop(); }
        catch (error) { console.error('Could not stop recording:', error); }
        finally {
          await setAudioModeAsync({ allowsRecording: false }).catch((error) => console.error('Could not reset audio mode:', error));
        }
      })();
    };
  }, [recorder]));
  const start = async () => {
    setBusy(true);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        onError('Allow microphone access to record a voice note.');
        return;
      }
      if (!active.current || blocked.current) return;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (active.current && !blocked.current) { recorder.record(); onStarted?.(); }
      else await setAudioModeAsync({ allowsRecording: false });
    } catch {
      if (recorder.isRecording) await recorder.stop().catch(() => {});
      await setAudioModeAsync({ allowsRecording: false }).catch((error) => console.error('Could not reset audio mode:', error));
      onError('Could not start recording. Check microphone permission and try again.');
    } finally { setBusy(false); }
  };
  const stop = async (send: boolean) => {
    setBusy(true);
    try {
      const duration = status.durationMillis;
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (send && active.current && !blocked.current) {
        if (!recorder.uri) throw new Error('No recording was captured.');
        await onRecorded(recorder.uri, duration);
      }
    } catch {
      onError('Could not finish the recording. Please try again.');
    } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 12, marginTop: 18 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={status.isRecording ? 'Stop and send voice note' : 'Record voice note'} disabled={busy} onPress={() => void (status.isRecording ? stop(true) : start())} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 }}>
        <Feather name={status.isRecording ? 'square' : 'mic'} size={20} color={status.isRecording ? colors.destructive : colors.primary} />
        <Text style={{ color: colors.primary }}>{busy ? 'Please wait...' : status.isRecording ? `Recording ${durationText(status.durationMillis)} · Stop and send` : 'Record voice note'}</Text>
      </Pressable>
      {status.isRecording ? <Pressable accessibilityRole="button" accessibilityLabel="Cancel voice recording" disabled={busy} onPress={() => void stop(false)}><Text style={{ color: colors.destructive }}>Cancel recording</Text></Pressable> : null}
    </View>
  );
}

export function VoiceNotePlayback({ uri, duration, onError }: { uri: string; duration: number; onError: (message: string) => void }) {
  "use no memo";
  const colors = useColors();
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const calling = useContext(CallingContext);
  useEffect(() => {
    if (calling?.call) { try { player.pause(); } catch { /* Already disposed. */ } }
  }, [calling?.call, player]);
  useFocusEffect(useCallback(() => () => {
    try { player.pause(); } catch { /* The player may already have been disposed on unmount. */ }
  }, [player]));
  const toggle = async () => {
    try {
      if (status.playing) player.pause();
      else {
        if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration)) await player.seekTo(0);
        player.play();
      }
    } catch { onError('Could not play this voice note. Please try again.'); }
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause voice note' : 'Play voice note'} onPress={() => void toggle()} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 }}>
      <Feather name={status.playing ? 'pause' : 'play'} size={20} color={colors.primary} />
      <Text style={{ color: colors.foreground }}>Voice note · {durationText(status.playing ? status.currentTime * 1000 : duration)}</Text>
    </Pressable>
  );
}
