import { router } from 'expo-router';
import AdminDashboard from '@/components/AdminOperationsDashboard';

export default function AdminPreviewScreen() {
  return <AdminDashboard session={null} preview onLogout={() => router.back()} />;
}
