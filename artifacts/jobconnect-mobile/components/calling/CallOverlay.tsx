import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useCalling } from './CallingContext';
import { useColors } from '@/hooks/useColors';

function Media({ stream, muted, label }: { stream: MediaStream | null; muted: boolean; label: string }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.srcObject = stream;
    setBlocked(false);
    if (stream) void element.play().catch(() => setBlocked(true));
    return () => { element.srcObject = null; };
  }, [stream]);
  return <View style={{ width: '100%' }}>
    <video ref={ref} aria-label={label} autoPlay playsInline muted={muted} style={{
      width: '100%', maxHeight: muted ? 120 : 260, borderRadius: 14, background: '#12241F',
      display: stream?.getVideoTracks().length ? 'block' : 'none', objectFit: 'cover',
    }} />
    {blocked && !muted && <Pressable accessibilityRole="button" onPress={() => {
      void ref.current?.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
    }} style={styles.control}><Text>Tap to enable call audio</Text></Pressable>}
  </View>;
}
const phases = {
  incoming: 'Incoming call', preparing: 'Requesting microphone / camera…', ringing: 'Ringing…',
  connecting: 'Connecting…', connected: 'Connected', reconnecting: 'Reconnecting…',
};
export function CallOverlay({ local, remote }: { local: MediaStream | null; remote: MediaStream | null }) {
  const colors = useColors();
  const calling = useCalling();
  const call = calling.call;
  if (!call) return null;
  const incoming = call.phase === 'incoming';
  return <Modal visible transparent animationType="fade" onRequestClose={() => calling.end(incoming)}>
    <View style={styles.scrim}>
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <Feather name={call.mode === 'video' ? 'video' : 'phone'} size={26} color={colors.primary} />
        <Text style={[styles.heading, { color: colors.foreground }]}>{call.peer.name}</Text>
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }}>@{call.peer.username} · {call.mode === 'video' ? 'Video' : 'Voice'} call</Text>
        <Text accessibilityLiveRegion="polite" style={[styles.status, { color: colors.primary }]}>{phases[call.phase]}</Text>
        {!incoming && <>
          <Media stream={remote} muted={false} label="Other participant video" />
          <Media stream={local} muted label="Your camera preview" />
        </>}
        <View style={styles.controls}>
          {incoming ? <>
            <Pressable accessibilityRole="button" accessibilityLabel="Answer call" onPress={() => void calling.answer()} style={[styles.action, { backgroundColor: colors.primary }]}>
              <Feather name="phone" size={20} color="white" /><Text style={styles.actionText}>Answer</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Decline call" onPress={() => calling.end(true)} style={[styles.action, { backgroundColor: '#BA3030' }]}>
              <Feather name="phone-off" size={20} color="white" /><Text style={styles.actionText}>Decline</Text>
            </Pressable>
          </> : <>
            {local && <Pressable accessibilityRole="button" accessibilityLabel={calling.muted ? 'Unmute microphone' : 'Mute microphone'} onPress={calling.toggleMute} style={[styles.control, { backgroundColor: colors.secondary }]}>
              <Feather name={calling.muted ? 'mic-off' : 'mic'} size={20} color={colors.foreground} />
            </Pressable>}
            {call.mode === 'video' && local && <Pressable accessibilityRole="button" accessibilityLabel={calling.cameraOff ? 'Turn camera on' : 'Turn camera off'} onPress={calling.toggleCamera} style={[styles.control, { backgroundColor: colors.secondary }]}>
              <Feather name={calling.cameraOff ? 'video-off' : 'video'} size={20} color={colors.foreground} />
            </Pressable>}
            <Pressable accessibilityRole="button" accessibilityLabel="Hang up call" onPress={() => calling.end()} style={[styles.action, { backgroundColor: '#BA3030' }]}>
              <Feather name="phone-off" size={20} color="white" /><Text style={styles.actionText}>Hang up</Text>
            </Pressable>
          </>}
        </View>
        <Text style={[styles.note, { color: colors.mutedForeground }]}>Keep JobConnect open during the call.</Text>
      </View>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 18 },
  card: { borderRadius: 24, padding: 22, alignItems: 'center', gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  heading: { fontFamily: 'Inter_700Bold', fontSize: 24, textAlign: 'center' },
  status: { fontFamily: 'Inter_600SemiBold', fontSize: 16, marginBottom: 8 },
  controls: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 10 },
  action: { minHeight: 48, paddingHorizontal: 18, borderRadius: 25, flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionText: { color: 'white', fontFamily: 'Inter_600SemiBold' },
  control: { minHeight: 48, minWidth: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  note: { fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'center' },
});
