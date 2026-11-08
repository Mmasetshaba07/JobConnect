import { router } from 'expo-router';
import BrandedWelcomeScreen from '@/components/BrandedWelcomeScreen';

export default function AccessScreen() {
  return (
    <BrandedWelcomeScreen actions={[
      {
        label: 'User',
        testID: 'access-user-button',
        onPress: () => router.push('/welcome'),
      },
      {
        label: 'Admin',
        variant: 'secondary',
        testID: 'access-admin-button',
        onPress: () => router.push('/admin-login'),
      },
    ]} />
  );
}
