import { router, useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import AdminDashboard from '@/components/AdminOperationsDashboard';
import { LogoutConfirmation } from '@/components/LogoutConfirmation';
import { useColors } from '@/hooks/useColors';
import { type AdminSession, adminErrorMessage, adminRevoke, adminSignIn, adminVerify } from '@/lib/adminApi';

export default function AdminLoginScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<AdminSession | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const sessionRef = useRef<AdminSession | null>(null);
  const attemptRef = useRef(0);
  const busyRef = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);

  const endSession = useCallback((msg = '') => {
    attemptRef.current++;
    controllerRef.current?.abort();
    controllerRef.current = null;
    busyRef.current = false;
    const current = sessionRef.current;
    sessionRef.current = null;
    if (current) void adminRevoke(current.token);
    setSession(null);
    setConfirmLogout(false);
    setBusy(false);
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setMessage(msg);
  }, []);

  useFocusEffect(
    useCallback(() => {
      endSession();
      return () => endSession();
    }, [endSession]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') endSession();
    });
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') endSession();
    };
    const onPageHide = () => endSession();
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    if (web) {
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', onPageHide);
    }
    return () => {
      subscription.remove();
      if (web) {
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', onPageHide);
      }
    };
  }, [endSession]);

  useEffect(() => {
    if (!session) return;
    const remaining = session.expiresAt - Date.now();
    const expire = () => endSession('Your admin session expired. Log in again.');
    if (remaining <= 0) { expire(); return; }
    const timer = setTimeout(expire, remaining);
    return () => clearTimeout(timer);
  }, [session, endSession]);

  const handleSubmit = async () => {
    if (busyRef.current || sessionRef.current) return;
    const trimmed = email.trim();
    if (!trimmed || !password) {
      setMessage('Enter your email address and password.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(trimmed)) {
      setMessage('Enter a valid email address, such as you@example.com.');
      return;
    }
    const attempt = ++attemptRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    busyRef.current = true;
    setBusy(true);
    setMessage('');
    const submittedPassword = password;
    let pendingToken: string | null = null;
    try {
      const created = await adminSignIn(trimmed, submittedPassword, controller.signal);
      pendingToken = created.token;
      if (attempt !== attemptRef.current) return;
      const verified = await adminVerify(created.token, controller.signal);
      if (attempt !== attemptRef.current) return;
      const expiresAt = Math.min(created.expiresAt, verified.expiresAt);
      if (verified.role !== 'admin' || !verified.email || !(expiresAt > Date.now())) {
        throw new Error('Admin session could not be verified.');
      }
      const next: AdminSession = { token: created.token, email: verified.email, expiresAt };
      pendingToken = null;
      sessionRef.current = next;
      setSession(next);
      setEmail('');
      setShowPassword(false);
    } catch (error) {
      if (attempt === attemptRef.current) setMessage(adminErrorMessage(error));
    } finally {
      if (pendingToken) void adminRevoke(pendingToken);
      if (attempt === attemptRef.current) {
        busyRef.current = false;
        controllerRef.current = null;
        setBusy(false);
        setPassword('');
      }
    }
  };

  const handleLogout = () => {
    endSession();
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  };

  const inputStyle = [styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID={session ? 'admin-authenticated' : 'admin-login'}>
      {session ? (
        <AdminDashboard session={session} onLogout={() => setConfirmLogout(true)} />
      ) : (
        <KeyboardAwareScrollViewCompat
          bottomOffset={40}
          contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 26 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          hitSlop={12}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={({ pressed }) => [styles.backButton, { opacity: pressed ? 0.55 : 1 }]}
          testID="admin-back-button"
        >
          <Text style={[styles.backIcon, { color: colors.foreground }]}>‹</Text>
        </Pressable>
        <Text style={[styles.headerBrand, { color: colors.foreground }]}>
          Job<Text style={{ color: colors.primary }}>Connect</Text>
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.formIntro}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>Admin Log In</Text>
      </View>

      <View style={styles.form}>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.foreground }]}>Email address</Text>
          <TextInput
            accessibilityLabel="Admin email address"
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect={false}
            editable={!busy}
            importantForAutofill="no"
            keyboardType="email-address"
            onChangeText={(v) => { setEmail(v); setMessage(''); }}
            placeholder="you@example.com"
            placeholderTextColor={colors.mutedForeground}
            style={inputStyle}
            testID="admin-email-input"
            textContentType="none"
            value={email}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.foreground }]}>Password</Text>
          <View>
            <TextInput
              accessibilityLabel="Admin password"
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect={false}
              editable={!busy}
              importantForAutofill="no"
              onChangeText={(v) => { setPassword(v); setMessage(''); }}
              onSubmitEditing={() => { void handleSubmit(); }}
              placeholder="Enter your password"
              placeholderTextColor={colors.mutedForeground}
              secureTextEntry={!showPassword}
              style={[inputStyle, styles.passwordInput]}
              testID="admin-password-input"
              textContentType="none"
              value={password}
            />
            <Pressable
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setShowPassword((s) => !s)}
              style={styles.eyeButton}
              testID="admin-toggle-password"
            >
              <Feather name={showPassword ? 'eye-off' : 'eye'} size={19} color={colors.mutedForeground} />
            </Pressable>
          </View>
        </View>

        {message ? (
          <Text accessibilityLiveRegion="polite" style={[styles.message, { color: colors.destructive }]} testID="admin-message">
            {message}
          </Text>
        ) : null}

        <Pressable
          accessibilityLabel="Admin log in"
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={() => { void handleSubmit(); }}
          style={({ pressed }) => [styles.continueButton, { backgroundColor: colors.primary, opacity: busy ? 0.6 : pressed ? 0.78 : 1 }]}
          testID="admin-login-button"
        >
          <Text style={[styles.continueLabel, { color: colors.primaryForeground }]}>{busy ? 'Logging In…' : 'Log In'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Preview the admin dashboard with sample data"
          onPress={() => router.push('/admin-preview')}
          style={({ pressed }) => [styles.previewButton, { borderColor: colors.border, opacity: pressed ? 0.65 : 1 }]}
          testID="admin-preview-button"
        >
          <Text style={[styles.previewLabel, { color: colors.foreground }]}>Preview admin dashboard</Text>
          <Text style={[styles.previewHint, { color: colors.mutedForeground }]}>Sample data only · no login needed</Text>
        </Pressable>
      </View>
        </KeyboardAwareScrollViewCompat>
      )}
      <LogoutConfirmation
        visible={confirmLogout && !!session}
        onCancel={() => setConfirmLogout(false)}
        onConfirm={handleLogout}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1, paddingHorizontal: 24 },
  header: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontFamily: 'Inter_400Regular', fontSize: 35, lineHeight: 36 },
  headerBrand: { fontFamily: 'Inter_700Bold', fontSize: 18, letterSpacing: -0.4 },
  headerSpacer: { width: 38 },
  formIntro: { marginTop: 50, marginBottom: 32 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 30, letterSpacing: -0.8 },
  form: { gap: 19 },
  fieldGroup: { gap: 9 },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  input: { borderWidth: 1, borderRadius: 16, minHeight: 56, paddingHorizontal: 16, fontFamily: 'Inter_400Regular', fontSize: 15 },
  passwordInput: { paddingRight: 52 },
  eyeButton: { position: 'absolute', right: 6, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center' },
  message: { fontFamily: 'Inter_500Medium', fontSize: 13, lineHeight: 20, marginTop: -2 },
  continueButton: { minHeight: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  continueLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 16 },
  previewButton: { minHeight: 58, borderWidth: 1, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 3, marginTop: 2 },
  previewLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  previewHint: { fontFamily: 'Inter_400Regular', fontSize: 11 },
  sessionEmail: { fontFamily: 'Inter_500Medium', fontSize: 15 },
});
