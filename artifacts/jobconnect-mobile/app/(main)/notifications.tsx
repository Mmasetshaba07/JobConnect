import { Feather } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MainHeader } from '@/components/MainHeader';
import { useColors } from '@/hooks/useColors';
import { useSyncExternalStore } from 'react';
import { router } from 'expo-router';
import {
  getAccountUsername,
  getCurrentUser,
  subscribeToAccount,
} from '@/lib/accountStore';
import { getActivityNotifications, getPostVersion, markActivityRead, subscribeToPosts } from '@/lib/postStore';

export default function NotificationsScreen() {
  "use no memo";
  const colors = useColors();
  useSyncExternalStore(
    subscribeToAccount,
    getCurrentUser,
    getCurrentUser,
  );
  useSyncExternalStore(subscribeToPosts, getPostVersion, getPostVersion);
  const notifications = getActivityNotifications();

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <MainHeader
        title="Notifications"
        rightAction={
          <Pressable accessibilityRole="button" accessibilityLabel="Mark all notifications read" disabled={!notifications.some((event) => !event.read)} onPress={markActivityRead}>
            <Text style={{ color: colors.primary }}>Mark all read</Text>
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.list}>
        {notifications.length === 0 ? <Text style={{ color: colors.mutedForeground }}>When someone likes, comments on or shares your posts, you’ll see it here.</Text> : null}
        {notifications.map((notification) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View your posts"
            onPress={() => router.push('/profile')}
            key={notification.id}
            style={[
              styles.notification,
              { backgroundColor: notification.read ? colors.card : colors.secondary, borderColor: colors.border },
            ]}
          >
            <View style={[styles.iconCircle, { backgroundColor: colors.secondary }]}>
              <Feather
                name={notification.kind === 'like' ? 'heart' : notification.kind === 'comment' ? 'message-circle' : 'share-2'}
                size={18}
                color={colors.primary}
              />
            </View>
            <View style={styles.copy}>
              <Text style={[styles.title, { color: colors.foreground }]}>
                {getAccountUsername(notification.actorId, notification.actorName)} {notification.kind === 'like' ? 'liked' : notification.kind === 'comment' ? 'commented on' : 'shared'} your post
              </Text>
              <Text style={[styles.body, { color: colors.mutedForeground }]}>
                {notification.body}
              </Text>
              <Text style={[styles.time, { color: colors.mutedForeground }]}>
                {new Date(notification.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  list: {
    paddingHorizontal: 20,
    gap: 12,
  },
  notification: {
    flexDirection: 'row',
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    marginLeft: 12,
  },
  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
  },
  time: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: 8,
  },
});