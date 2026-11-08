import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { FeedCard, getFeedPosts } from './(main)/home';
import { getPostInteraction, getPostVersion, registerPostSummary, subscribeToPosts } from '@/lib/postStore';
import { getCurrentUser, subscribeToAccount } from '@/lib/accountStore';

export default function OpportunityScreen() {
  "use no memo";
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { post: id } = useLocalSearchParams<{ post: string }>();
  useSyncExternalStore(subscribeToPosts, getPostVersion, getPostVersion);
  useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  const post = getFeedPosts().find(candidate => candidate.id === id);
  if (post) registerPostSummary({ id: post.id, author: post.author, body: post.body ?? post.description, posted: post.posted, ownerId: post.ownerId });
  const flags = post ? getPostInteraction(post.id) : undefined;
  const visible = post && !flags?.restricted && !flags?.blocked && !flags?.muted;
  return <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 30, gap: 20 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Back to search" onPress={() => router.back()}><Feather name="arrow-left" size={24} color={colors.primary} /></Pressable>
    <Text style={{ fontSize: 26, fontFamily: 'Inter_700Bold', color: colors.foreground }}>Opportunity details</Text>
    {visible ? <FeedCard post={post} /> : <Text style={{ color: colors.mutedForeground }}>This opportunity is no longer visible.</Text>}
  </ScrollView>;
}
