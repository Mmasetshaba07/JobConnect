import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { useColors } from '@/hooks/useColors';
import { getCurrentUser, getIdentityNextChange, getProfileIdentity, ProfileIdentity, subscribeToAccount, updateProfile } from '@/lib/accountStore';

export default function EditProfileScreen() {
  "use no memo";
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const account = useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  const [identity, setIdentity] = useState<ProfileIdentity>(() => getProfileIdentity(account));
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const [bio, setBio] = useState(account?.bio ?? '');
  const [pictureUri, setPictureUri] = useState(account?.pictureUri);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pickPicture = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setMessage('Allow photo access to change your profile picture.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.45, base64: true,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setPictureUri(asset.base64 ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` : asset.uri);
        setMessage('');
      }
    } catch {
      setMessage('Could not open your photos. Please try again.');
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      await updateProfile(bio, pictureUri, identity);
      router.back();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save your profile. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <KeyboardAwareScrollViewCompat bottomOffset={40} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 28 }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel profile changes" onPress={() => router.back()} hitSlop={10}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={{ color: colors.primary, fontFamily: 'Inter_700Bold', fontSize: 18 }}>JobConnect</Text>
        <View style={{ width: 22 }} />
      </View>
      <Text style={[styles.title, { color: colors.foreground }]}>Edit profile</Text>
      <Image source={pictureUri ? { uri: pictureUri } : require('../assets/images/profile-avatar.jpeg')} style={styles.picture} />
      <Pressable accessibilityRole="button" accessibilityLabel="Change profile picture" onPress={() => void pickPicture()} style={styles.pictureAction}>
        <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>Change profile picture</Text>
      </Pressable>
      {pictureUri ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Remove profile picture" disabled={busy} onPress={() => { setPictureUri(undefined); setMessage(''); }} style={styles.pictureAction}>
          <Text style={{ color: colors.destructive, fontFamily: 'Inter_600SemiBold' }}>Remove profile picture</Text>
        </Pressable>
      ) : null}
      {([
        ['username', 'Username'],
        ['firstName', 'First name'],
        ['lastName', 'Last name'],
      ] as const).map(([field, label]) => {
        const nextChange = getIdentityNextChange(field, account);
        const locked = now < nextChange;
        return (
          <View key={field} style={{ gap: 8 }}>
            <Text style={{ color: colors.foreground, fontFamily: 'Inter_600SemiBold' }}>{label}</Text>
            <TextInput
              accessibilityLabel={label}
              editable={!locked && !busy}
              value={identity[field]}
              onChangeText={(value) => { setIdentity((current) => ({ ...current, [field]: value })); setMessage(''); }}
              autoCapitalize={field === 'username' ? 'none' : 'words'}
              autoCorrect={field !== 'username'}
              maxLength={field === 'username' ? 30 : 80}
              placeholder={label}
              placeholderTextColor={colors.mutedForeground}
              style={[styles.identityInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: locked ? colors.secondary : colors.card, opacity: locked ? 0.65 : 1 }]}
            />
            {locked ? <Text style={{ color: colors.mutedForeground }}>Change again on {new Date(nextChange).toLocaleString()}.</Text> : null}
          </View>
        );
      })}
      <Text style={{ color: colors.foreground, fontFamily: 'Inter_600SemiBold' }}>Bio</Text>
      <TextInput
        accessibilityLabel="Profile bio"
        multiline
        maxLength={500}
        value={bio}
        onChangeText={setBio}
        textAlignVertical="top"
        placeholder="Tell the community about yourself and your skills..."
        placeholderTextColor={colors.mutedForeground}
        style={[styles.bio, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
      />
      <Text style={{ color: colors.mutedForeground, textAlign: 'right' }}>{bio.length}/500</Text>
      {message ? <Text style={{ color: colors.destructive }}>{message}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Save profile" onPress={() => void save()} disabled={busy || !account} style={[styles.save, { backgroundColor: colors.primary, opacity: busy || !account ? 0.5 : 1 }]}>
        <Text style={{ color: colors.primaryForeground, fontFamily: 'Inter_600SemiBold' }}>{busy ? 'Saving...' : 'Save profile'}</Text>
      </Pressable>
    </KeyboardAwareScrollViewCompat>
  );
}
const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: 24, gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 28, fontFamily: 'Inter_700Bold', marginTop: 24 },
  picture: { width: 100, height: 100, borderRadius: 50, alignSelf: 'center', marginTop: 15 },
  pictureAction: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  bio: { minHeight: 150, borderWidth: 1, borderRadius: 16, padding: 16, fontSize: 15 },
  identityInput: { minHeight: 52, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, fontSize: 15 },
  save: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 16, marginTop: 10 },
});
