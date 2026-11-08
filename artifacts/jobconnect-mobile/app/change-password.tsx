import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { useColors } from '@/hooks/useColors';
import { updateCurrentPassword } from '@/lib/accountStore';

export default function ChangePasswordScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const changePassword = async () => {
    if (busy) return;
    if (!currentPassword || !newPassword || !confirmPassword) {
      setMessage('Complete all password fields.');
      setSuccess(false);
      return;
    }
    if (currentPassword.length > 128 || newPassword.length > 128) {
      setMessage('Passwords must be no more than 128 characters.');
      setSuccess(false);
      return;
    }
    if (newPassword.length < 8) {
      setMessage('Your new password must be at least 8 characters.');
      setSuccess(false);
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage('New passwords do not match.');
      setSuccess(false);
      return;
    }

    setBusy(true);
    try {
      const updated = await updateCurrentPassword(currentPassword, newPassword);
      if (!updated) {
        setMessage('You need to be logged in to change your password.');
        setSuccess(false);
        return;
      }
      setMessage('Password changed successfully. Use your new password next time you log in.');
      setSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not change your password. Please try again.');
      setSuccess(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAwareScrollViewCompat
      bottomOffset={40}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 28 },
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.brand, { color: colors.foreground }]}>
          Job<Text style={{ color: colors.primary }}>Connect</Text>
        </Text>
        <View style={styles.spacer} />
      </View>

      <Text style={[styles.title, { color: colors.foreground }]}>Password</Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        Update your password to keep your account secure.
      </Text>

      <View style={styles.form}>
        <PasswordField
          colors={colors}
          label="Current password"
          onChangeText={(value) => {
            setCurrentPassword(value);
            setMessage('');
          }}
          value={currentPassword}
        />
        <PasswordField
          colors={colors}
          label="New password"
          onChangeText={(value) => {
            setNewPassword(value);
            setMessage('');
          }}
          value={newPassword}
        />
        <PasswordField
          colors={colors}
          label="Confirm new password"
          onChangeText={(value) => {
            setConfirmPassword(value);
            setMessage('');
          }}
          value={confirmPassword}
        />
        {message ? (
          <Text
            style={[
              styles.message,
              { color: success ? colors.accentForeground : colors.destructive },
            ]}
          >
            {message}
          </Text>
        ) : null}
        <Pressable
          accessibilityLabel="Change password"
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void changePassword()}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: colors.primary, opacity: busy ? 0.55 : pressed ? 0.78 : 1 },
          ]}
        >
          <Text style={[styles.buttonLabel, { color: colors.primaryForeground }]}>
            {busy ? 'Changing password…' : 'Change password'}
          </Text>
        </Pressable>
      </View>
    </KeyboardAwareScrollViewCompat>
  );
}

function PasswordField({
  colors,
  label,
  onChangeText,
  value,
}: {
  colors: ReturnType<typeof useColors>;
  label: string;
  onChangeText: (value: string) => void;
  value: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
      <TextInput
        autoCapitalize="none"
        autoComplete={label === 'Current password' ? 'current-password' : 'new-password'}
        maxLength={128}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor={colors.mutedForeground}
        secureTextEntry
        style={[
          styles.input,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            color: colors.foreground,
          },
        ]}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
  },
  header: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    letterSpacing: -0.4,
  },
  spacer: {
    width: 22,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 30,
    letterSpacing: -0.8,
    marginTop: 44,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  form: {
    gap: 18,
    marginTop: 30,
  },
  field: {
    gap: 9,
  },
  label: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    minHeight: 56,
    paddingHorizontal: 16,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
  },
  message: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    lineHeight: 20,
  },
  button: {
    minHeight: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
  },
});