import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';

export function LogoutConfirmation({
  visible,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const colors = useColors();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel logout"
          onPress={onCancel}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          testID="logout-confirmation"
          style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>Log out?</Text>
          <Text style={[styles.message, { color: colors.mutedForeground }]}>Are you sure you want to log out?</Text>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              testID="logout-cancel-button"
              style={[styles.button, { borderColor: colors.border, borderWidth: 1 }]}
            >
              <Text style={[styles.label, { color: colors.foreground }]}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onConfirm}
              testID="logout-confirm-button"
              style={[styles.button, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.label, { color: colors.primaryForeground }]}>Log out</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  panel: { width: '100%', maxWidth: 400, borderRadius: 20, padding: 22, borderWidth: 1, gap: 12 },
  title: { fontSize: 19, fontFamily: 'Inter_700Bold' },
  message: { fontSize: 15, lineHeight: 22, fontFamily: 'Inter_400Regular' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 8 },
  button: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
});
