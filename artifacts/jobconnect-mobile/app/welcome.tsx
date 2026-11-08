import { router } from 'expo-router';
import BrandedWelcomeScreen from '@/components/BrandedWelcomeScreen';

export default function WelcomeScreen() {
  return (
    <BrandedWelcomeScreen actions={[
      {
        label: 'Sign Up',
        onPress: () => router.push({ pathname: '/auth', params: { mode: 'sign-up' } }),
      },
      {
        label: 'Log In',
        variant: 'secondary',
        onPress: () => router.push({ pathname: '/auth', params: { mode: 'log-in' } }),
      },
    ]} />
  );
}
