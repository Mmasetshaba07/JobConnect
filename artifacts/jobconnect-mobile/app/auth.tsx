import { useLocalSearchParams, router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { useColors } from '@/hooks/useColors';
import {
  loginAccount,
  beginVerifiedRegistration,
  finishVerifiedRegistration,
  beginPasswordReset,
  finishPasswordReset,
} from '@/lib/accountStore';

type AuthMode = 'sign-up' | 'log-in';
type AuthMethod = 'email' | 'phone';
type AuthScreen = 'form' | 'forgot' | 'verify';

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(value.trim());
}

function isValidPhone(value: string) {
  const normalized = value.replace(/[\s\-().]/g, '');

  if (!/^\+?[1-9]\d{6,14}$/.test(normalized)) {
    return false;
  }

  if (/^(\d)\1+$/.test(normalized.replace('+', ''))) {
    return false;
  }

  return true;
}

function getContactError(method: AuthMethod, value: string) {
  if (!value.trim()) {
    return `Enter your ${method === 'email' ? 'email address' : 'phone number'}.`;
  }

  if (method === 'email' && !isValidEmail(value)) {
    return 'Enter a valid email address, such as you@example.com.';
  }

  if (method === 'phone' && !isValidPhone(value)) {
    return 'Enter a valid phone number with 7 to 15 digits.';
  }

  return null;
}

function MethodToggle({
  method,
  onChange,
}: {
  method: AuthMethod;
  onChange: (value: AuthMethod) => void;
}) {
  const colors = useColors();

  return (
    <View
      accessibilityRole="radiogroup"
      style={[styles.methodToggle, { backgroundColor: colors.secondary }]}
    >
      {(['email', 'phone'] as AuthMethod[]).map((option) => {
        const selected = method === option;

        return (
          <Pressable
            accessibilityLabel={`Use ${option === 'email' ? 'email address' : 'phone number'}`}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            key={option}
            onPress={() => onChange(option)}
            style={({ pressed }) => [
              styles.methodOption,
              {
                backgroundColor: selected ? colors.card : 'transparent',
                borderColor: selected ? colors.border : 'transparent',
                opacity: pressed ? 0.7 : 1,
              },
            ]}
            testID={`${option}-method-button`}
          >
            <Text
              style={[
                styles.methodLabel,
                {
                  color: selected
                    ? colors.primary
                    : colors.mutedForeground,
                },
              ]}
            >
              {option === 'email' ? 'Email address' : 'Phone number'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  colors,
  autoCapitalize,
  secureTextEntry = false,
  keyboardType = 'default',
  autoComplete,
  testID,
  multiline = false,
  maxLength,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  colors: ReturnType<typeof useColors>;
  autoCapitalize?: 'none' | 'sentences';
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  autoComplete?: 'email' | 'tel' | 'password' | 'new-password' | 'name' | 'username';
  testID: string;
  multiline?: boolean;
  maxLength?: number;
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
      <TextInput
        autoCapitalize={autoCapitalize ?? (secureTextEntry ? 'none' : 'sentences')}
        autoComplete={autoComplete}
        keyboardType={keyboardType}
        multiline={multiline}
        maxLength={maxLength}
        textAlignVertical={multiline ? 'top' : 'auto'}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        secureTextEntry={secureTextEntry}
        style={[
          styles.input,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            color: colors.foreground,
          },
        ]}
        testID={testID}
        value={value}
      />
    </View>
  );
}

export default function AuthScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string }>();
  const initialMode: AuthMode =
    params.mode === 'sign-up' ? 'sign-up' : 'log-in';

  const [authMode, setAuthMode] = useState<AuthMode>(initialMode);
  const [screen, setScreen] = useState<AuthScreen>('form');
  const [method, setMethod] = useState<AuthMethod>('email');
  const [contact, setContact] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationPurpose, setVerificationPurpose] = useState<'signup' | 'reset'>('signup');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<'error' | 'success'>('error');
  const [duplicateContact, setDuplicateContact] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isSignUp = authMode === 'sign-up';
  const contactLabel = method === 'email' ? 'Email address' : 'Phone number';
  const contactPlaceholder =
    method === 'email' ? 'you@example.com' : '+27 71 234 5678';

  const resetMessages = () => {
    setMessage('');
    setMessageTone('error');
    setDuplicateContact(false);
  };

  const switchToLogInFromDuplicate = () => {
    setAuthMode('log-in');
    setScreen('form');
    setPassword('');
    setConfirmPassword('');
    resetMessages();
  };

  const handleMethodChange = (value: AuthMethod) => {
    setMethod(value);
    setContact('');
    resetMessages();
  };

  const handlePrimarySubmit = async () => {
    setMessageTone('error');
    setDuplicateContact(false);
    const submittedContact =
      isSignUp || method === 'email' ? contact.trim().toLowerCase() : contact;
    const contactError = getContactError(isSignUp ? 'email' : method, submittedContact);

    if (contactError) {
      setMessage(contactError);
      return;
    }

    if (!password.trim()) {
      setMessage('Enter your password.');
      return;
    }

    if (password.length < 8) {
      setMessage('Your password must be at least 8 characters.');
      return;
    }

    if (isSignUp) {
      if (!name.trim() || !username.trim()) {
        setMessage('Enter your name and username to continue.');
        return;
      }

      if (!confirmPassword.trim()) {
        setMessage('Confirm your password to continue.');
        return;
      }

      if (password !== confirmPassword) {
        setMessage('Passwords do not match.');
        return;
      }

      setIsSubmitting(true);
      const result = await beginVerifiedRegistration({
        email: submittedContact.trim().toLowerCase(),
        phoneNumber,
        name: name.trim(),
        username: username.trim().replace(/^@+/, ''),
        password,
      });
      setIsSubmitting(false);
      if (!result.ok) {
        setMessageTone('error');
        setDuplicateContact(result.message.includes('already registered'));
        setMessage(result.message);
        return;
      }
      setVerificationPurpose('signup');
      setScreen('verify');
      setMessageTone('success');
      setMessage('Enter the six-digit code sent to your email.');
      return;
    }

    setIsSubmitting(true);
    const result = await loginAccount(method, submittedContact, password);
    setIsSubmitting(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success,
    );
    router.replace('/home');
  };

  const handleResetPassword = async () => {
    setMessageTone('error');
    setDuplicateContact(false);
    const contactError = getContactError('email', contact);

    if (contactError) {
      setMessage(contactError);
      return;
    }

    if (!password.trim() || !confirmPassword.trim()) {
      setMessage('Enter and confirm your new password.');
      return;
    }

    if (password.length < 8) {
      setMessage('Your new password must be at least 8 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setMessage('New passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await beginPasswordReset(contact.trim().toLowerCase());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send a verification code. Try again.');
      setIsSubmitting(false);
      return;
    }
    setIsSubmitting(false);
    setVerificationPurpose('reset');
    setScreen('verify');
    setMessageTone('success');
    setMessage('If that email belongs to an account, a code has been sent.');
  };

  const handleVerifyCode = async () => {
    if (!/^\d{6}$/.test(verificationCode)) { setMessage('Enter the six-digit code from your email.'); return; }
    setIsSubmitting(true);
    try {
      if (verificationPurpose === 'signup') {
        await finishVerifiedRegistration({ email: contact.trim().toLowerCase(), phoneNumber, name: name.trim(), username: username.trim().replace(/^@+/, ''), password, bio }, verificationCode);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.replace('/home');
      } else {
        await finishPasswordReset(contact.trim().toLowerCase(), verificationCode, password);
        setVerificationCode('');
        setPassword('');
        setConfirmPassword('');
        setAuthMode('log-in');
        setScreen('form');
        setMessageTone('success');
        setMessage('Password reset. Log in with your new password.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'That code is invalid or expired. Request a new one.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBack = () => {
    if (screen !== 'form') {
      setScreen('form');
      resetMessages();
      return;
    }

    if (router.canGoBack()) router.back();
    else router.replace('/welcome');
  };

  const title =
    screen === 'verify'
      ? 'Verify your email'
      : screen === 'forgot'
      ? 'Reset your password'
      : isSignUp
        ? 'Create your account'
        : 'Welcome back';

  const subtitle =
    screen === 'forgot'
      ? 'Enter your email and new password. We will send a verification code.'
      : '';

  return (
    <>
    <KeyboardAwareScrollViewCompat
      bottomOffset={40}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: insets.top + 18,
          paddingBottom: insets.bottom + 26,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          hitSlop={12}
          onPress={handleBack}
          style={({ pressed }) => [
            styles.backButton,
            { opacity: pressed ? 0.55 : 1 },
          ]}
        >
          <Text style={[styles.backIcon, { color: colors.foreground }]}>‹</Text>
        </Pressable>

        <Text style={[styles.headerBrand, { color: colors.foreground }]}>
          Job<Text style={{ color: colors.primary }}>Connect</Text>
        </Text>

        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.formIntro}>
        <Text style={[styles.title, { color: colors.foreground }]}>
          {title}
        </Text>
        {subtitle ? <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {subtitle}
        </Text> : null}
      </View>

      {screen === 'verify' ? <View /> : screen === 'form' ? (
        <View style={styles.form}>
          {!isSignUp ? <MethodToggle method={method} onChange={handleMethodChange} /> : null}

          <FormField
            autoCapitalize="none"
            autoComplete={isSignUp || method === 'email' ? 'email' : 'tel'}
            colors={colors}
            keyboardType={
              isSignUp || method === 'email' ? 'email-address' : 'phone-pad'
            }
            label={isSignUp ? 'Email address' : contactLabel}
            onChangeText={(value) => {
              setContact(value);
              resetMessages();
            }}
            placeholder={isSignUp ? 'you@example.com' : contactPlaceholder}
            testID="contact-input"
            value={contact}
          />

          {isSignUp ? (
            <>
              <FormField
                autoComplete="name"
                colors={colors}
                label="Full name"
                onChangeText={(value) => {
                  setName(value);
                  resetMessages();
                }}
                placeholder="Enter your full name"
                testID="name-input"
                value={name}
              />

              <FormField
                autoCapitalize="none"
                autoComplete="username"
                colors={colors}
                label="Username"
                onChangeText={(value) => {
                  setUsername(value);
                  resetMessages();
                }}
                placeholder="@yourusername"
                testID="username-input"
                value={username}
              />
              <FormField autoCapitalize="none" autoComplete="tel" colors={colors} keyboardType="phone-pad" label="Phone number (optional)" onChangeText={setPhoneNumber} placeholder="+27 71 234 5678" testID="optional-phone-input" value={phoneNumber} />
              <FormField
                colors={colors}
                label="Bio"
                multiline
                maxLength={500}
                onChangeText={setBio}
                placeholder="Tell the community about yourself and your skills..."
                testID="bio-input"
                value={bio}
              />
            </>
          ) : null}

          <FormField
            autoComplete={isSignUp ? 'new-password' : 'password'}
            colors={colors}
            label="Password"
            onChangeText={(value) => {
              setPassword(value);
              resetMessages();
            }}
            placeholder={isSignUp ? 'Create a password' : 'Enter your password'}
            secureTextEntry
            testID="password-input"
            value={password}
          />

          {isSignUp ? (
            <FormField
              autoComplete="new-password"
              colors={colors}
              label="Confirm password"
              onChangeText={(value) => {
                setConfirmPassword(value);
                resetMessages();
              }}
              placeholder="Re-enter your password"
              secureTextEntry
              testID="confirm-password-input"
              value={confirmPassword}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Forgot password"
              onPress={() => {
                setScreen('forgot');
                setPassword('');
                setConfirmPassword('');
                resetMessages();
              }}
              style={({ pressed }) => [
                styles.forgotLink,
                { opacity: pressed ? 0.55 : 1 },
              ]}
              testID="forgot-password-button"
            >
              <Text style={[styles.forgotLabel, { color: colors.primary }]}>
                Forgot your password?
              </Text>
            </Pressable>
          )}

          {message ? (
            <Text
              style={[
                styles.message,
                {
                    color: messageTone === 'success' ? colors.primary : colors.destructive,
                },
              ]}
              accessibilityLiveRegion="polite"
              testID="auth-message"
            >
              {duplicateContact && isSignUp
                ? message.replace(/ Log in instead\.$/, '')
                : message}
              {duplicateContact && isSignUp ? (
                <Text
                  accessibilityRole="link"
                  accessibilityLabel="Log in with this contact"
                  onPress={switchToLogInFromDuplicate}
                  style={[styles.messageLink, { color: colors.destructive }]}
                  testID="duplicate-login-link"
                >
                  {' '}Log in instead.
                </Text>
              ) : null}
            </Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isSignUp ? 'Sign up' : 'Log in'}
            onPress={handlePrimarySubmit}
            disabled={isSubmitting}
            style={({ pressed }) => [
              styles.continueButton,
              {
                backgroundColor: colors.primary,
                opacity: isSubmitting ? 0.5 : pressed ? 0.78 : 1,
              },
            ]}
            testID="continue-button"
          >
            <Text
              style={[
                styles.continueLabel,
                { color: colors.primaryForeground },
              ]}
            >
              {isSignUp ? 'Sign Up' : 'Log In'}
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.form}>
          <FormField
            autoComplete="email"
            colors={colors}
            keyboardType="email-address"
            label="Email address"
            onChangeText={(value) => {
              setContact(value);
              resetMessages();
            }}
            placeholder="you@example.com"
            testID="forgot-contact-input"
            value={contact}
          />

          <FormField
            autoComplete="new-password"
            colors={colors}
            label="New password"
            onChangeText={(value) => {
              setPassword(value);
              resetMessages();
            }}
            placeholder="Enter a new password"
            secureTextEntry
            testID="new-password-input"
            value={password}
          />

          <FormField
            autoComplete="new-password"
            colors={colors}
            label="Confirm new password"
            onChangeText={(value) => {
              setConfirmPassword(value);
              resetMessages();
            }}
            placeholder="Re-enter your new password"
            secureTextEntry
            testID="confirm-new-password-input"
            value={confirmPassword}
          />

          {message ? (
            <Text style={[styles.message, { color: colors.destructive }]}>
              {message}
            </Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset password"
            onPress={handleResetPassword}
            disabled={isSubmitting}
            style={({ pressed }) => [
              styles.continueButton,
              {
                backgroundColor: colors.primary,
                opacity: isSubmitting ? 0.5 : pressed ? 0.78 : 1,
              },
            ]}
            testID="reset-password-button"
          >
            <Text
              style={[
                styles.continueLabel,
                { color: colors.primaryForeground },
              ]}
            >
              Reset password
            </Text>
          </Pressable>
        </View>
      )}
    </KeyboardAwareScrollViewCompat>
    <Modal
      animationType="fade"
      onRequestClose={handleBack}
      transparent
      visible={screen === 'verify'}
    >
      <View style={styles.verificationBackdrop}>
        <View
          accessibilityViewIsModal
          style={[styles.verificationCard, { backgroundColor: colors.background }]}
        >
          <Text style={[styles.title, { color: colors.foreground }]}>Verify your email</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Enter the six-digit code sent to {contact.trim().toLowerCase()}. Codes expire after 10 minutes and can only be used once.
          </Text>
          <FormField colors={colors} label="Email verification code" placeholder="123456" keyboardType="phone-pad" autoCapitalize="none" maxLength={6} testID="verification-code-input" value={verificationCode} onChangeText={value => { setVerificationCode(value.replace(/\D/g, '')); resetMessages(); }} />
          {message ? <Text style={[styles.message, { color: messageTone === 'success' ? colors.primary : colors.destructive }]}>{message}</Text> : null}
          <Pressable accessibilityRole="button" onPress={() => void handleVerifyCode()} disabled={isSubmitting} style={[styles.continueButton, { backgroundColor: colors.primary, opacity: isSubmitting ? 0.5 : 1 }]} testID="verify-email-button">
            <Text style={[styles.continueLabel, { color: colors.primaryForeground }]}>{isSubmitting ? 'Verifying…' : verificationPurpose === 'signup' ? 'Verify and Sign Up' : 'Verify and Continue'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  verificationBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.48)',
  },
  verificationCard: {
    width: '100%',
    maxWidth: 440,
    padding: 24,
    borderRadius: 20,
    gap: 14,
    elevation: 12,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
  },
  header: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontFamily: 'Inter_400Regular',
    fontSize: 35,
    lineHeight: 36,
  },
  headerBrand: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    letterSpacing: -0.4,
  },
  headerSpacer: {
    width: 38,
  },
  formIntro: {
    marginTop: 50,
    marginBottom: 32,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 30,
    letterSpacing: -0.8,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 12,
    maxWidth: 340,
  },
  form: {
    gap: 19,
  },
  methodToggle: {
    minHeight: 52,
    borderRadius: 16,
    padding: 4,
    flexDirection: 'row',
    gap: 4,
  },
  methodOption: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  fieldGroup: {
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
  forgotLink: {
    alignSelf: 'flex-end',
    marginTop: -5,
  },
  forgotLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  message: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    lineHeight: 20,
    marginTop: -2,
  },
  messageLink: {
    fontFamily: 'Inter_700Bold',
    textDecorationLine: 'underline',
  },
  continueButton: {
    minHeight: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 3,
  },
  continueLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
  },
});