import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { closeCurrentAccount } from '@/lib/accountStore';
import { removeAccountContent } from '@/lib/postStore';

export function ProfileAccountMenu({ initialAction, onClose }: { initialAction?: 'delete' | 'deactivate'; onClose?: () => void } = {}) {
  const colors = useColors();
  const [open, setOpen] = useState(!!initialAction);
  const [action, setAction] = useState<'delete' | 'deactivate' | undefined>(initialAction);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => {
    if (busy) return;
    setOpen(false);
    setAction(undefined);
    setPassword('');
    setError('');
    onClose?.();
  };
  const confirm = async () => {
    if (!action) return;
    setBusy(true);
    try {
      const result = await closeCurrentAccount(action, password);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (action === 'delete' && result.key) removeAccountContent(result.key);
      setOpen(false);
      router.replace('/');
    } catch {
      setError('Could not update your account. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {!initialAction && <Pressable accessibilityRole="button" accessibilityLabel="Open settings" testID="settings-button" hitSlop={10} onPress={() => router.push('/settings')}>
        <Feather name="more-vertical" size={21} color={colors.primary} />
      </Pressable>}
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {action ? (
              <>
                <Text style={[styles.title, { color: colors.foreground }]}>{action === 'delete' ? 'Delete account permanently?' : 'Deactivate account?'}</Text>
                <Text style={{ color: colors.mutedForeground, lineHeight: 22 }}>
                  {action === 'delete'
                    ? 'This permanently deletes your local account, profile, posts and comments from this device. This cannot be undone.'
                    : 'Your account and posts will be hidden. Your profile and posts are kept, and logging in again will reactivate your account.'}
                </Text>
                <TextInput
                  accessibilityLabel="Confirm current password"
                  placeholder="Current password"
                  placeholderTextColor={colors.mutedForeground}
                  secureTextEntry
                  autoCapitalize="none"
                  value={password}
                  onChangeText={(text) => { setPassword(text); setError(''); }}
                  style={[styles.password, { color: colors.foreground, borderColor: colors.border }]}
                />
                {error ? <Text style={{ color: colors.destructive }}>{error}</Text> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={action === 'delete' ? 'Confirm delete account' : 'Confirm deactivate account'}
                  disabled={busy || !password}
                  onPress={() => void confirm()}
                  style={[styles.row, { opacity: busy || !password ? 0.4 : 1 }]}
                >
                  <Text style={{ color: colors.destructive }}>{busy ? 'Please wait...' : action === 'delete' ? 'Delete account permanently' : 'Deactivate account'}</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={[styles.title, { color: colors.foreground }]}>Account menu</Text>
                <Pressable accessibilityRole="button" onPress={() => { close(); router.push('/settings'); }} style={styles.row}>
                  <Text style={{ color: colors.foreground }}>Settings</Text>
                </Pressable>
              </>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel="Cancel account menu" onPress={close} disabled={busy} style={styles.row}>
              <Text style={{ color: colors.primary }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  panel: { width: '100%', maxWidth: 400, borderRadius: 20, padding: 22, borderWidth: 1, gap: 12 },
  title: { fontSize: 19, fontFamily: 'Inter_700Bold' },
  row: { paddingVertical: 12, minHeight: 44 },
  password: { borderWidth: 1, borderRadius: 12, padding: 14, minHeight: 50 },
});
