import { Feather } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useSyncExternalStore } from 'react';
import { getCurrentUser, subscribeToAccount } from '@/lib/accountStore';
import { getActivityNotifications, getPostVersion, subscribeToPosts } from '@/lib/postStore';

export default function MainTabLayout() {
  "use no memo";
  const colors = useColors();
  useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  useSyncExternalStore(subscribeToPosts, getPostVersion, getPostVersion);
  const unread = getActivityNotifications().filter((event) => !event.read).length;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarShowLabel: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 84,
          paddingBottom: Platform.OS === 'web' ? 27 : 8,
          paddingTop: 5,
        },
        tabBarItemStyle: {
          height: 52,
        },
        tabBarLabelStyle: {
          fontFamily: 'Inter_500Medium',
          fontSize: 10,
          lineHeight: 13,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Feather name="home" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Notification',
          tabBarBadge: unread || undefined,
          tabBarIcon: ({ color, size }) => (
            <Feather name="bell" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="create"
        options={{
          title: '+',
          tabBarIcon: ({ color, size }) => (
            <Feather name="plus-circle" color={color} size={size + 2} />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Search',
          tabBarIcon: ({ color, size }) => (
            <Feather name="search" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Feather name="user" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}