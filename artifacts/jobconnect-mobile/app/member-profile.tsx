import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { getCurrentUser, getPublicAccount, subscribeToAccount } from '@/lib/accountStore';
import { getPostVersion, registerPostSummary, subscribeToPosts } from '@/lib/postStore';
import { FeedCard, getFeedPosts, POSTS } from './(main)/home';
import { ProfileShare } from '@/components/ProfileShare';

const SAMPLE_BIOS: Record<string, string> = {
  'Thando M.': 'I’m an outgoing, organised person who enjoys bringing people together. I love music, local events and meeting new people, and I’m happiest when working with a team.',
  'Lerato K.': 'I’m a patient, hands-on person who loves gardening and spending time outdoors. I enjoy growing vegetables, learning new skills and helping out in my community.',
  'Mpho N.': 'I’m friendly, practical and always ready to lend a hand. I enjoy playing football, exploring my neighbourhood and finding simple solutions to everyday problems.',
  'Nomsa D.': 'I’m a warm, hardworking person who enjoys cooking and meeting new people. I take pride in being dependable and love spending time with family and friends.',
};

export default function MemberProfileScreen() {
  "use no memo";
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { member } = useLocalSearchParams<{ member?: string }>();
  useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  useSyncExternalStore(subscribeToPosts, getPostVersion, getPostVersion);
  const sampleName = member?.startsWith('sample:') ? member.slice(7) : undefined;
  const sample = POSTS.find((post) => post.author === sampleName);
  const account = member ? getPublicAccount(member) : undefined;
  const name = account?.name ?? sample?.author;
  const bio = account ? account.bio : sample ? SAMPLE_BIOS[sample.author] : undefined;
  const posts = getFeedPosts().filter((post) => account ? post.ownerId === account.ownerId : sample ? post.author === sample.author && post.trainingExample : false);
  posts.forEach((post) => registerPostSummary({ id: post.id, author: post.author, body: post.body ?? post.description, posted: post.posted, ownerId: post.ownerId }));
  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 30, paddingHorizontal: 20, gap: 18, backgroundColor: colors.background, flexGrow: 1 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to previous page" onPress={() => router.back()}>
        <Feather name="arrow-left" size={24} color={colors.primary} />
      </Pressable>
      {!name ? <Text style={{ color: colors.mutedForeground }}>This profile is no longer available.</Text> : (
        <>
          {account?.pictureUri ? <Image source={{ uri: account.pictureUri }} style={{ width: 96, height: 96, borderRadius: 48, alignSelf: 'center' }} /> : (
            <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.accent, alignSelf: 'center', justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ fontSize: 28, color: colors.accentForeground }}>{name.slice(0, 2).toUpperCase()}</Text>
            </View>
          )}
          <Text style={{ fontSize: 24, fontFamily: 'Inter_700Bold', color: colors.foreground, textAlign: 'center' }}>{name}</Text>
          <Text style={{ color: colors.primary, textAlign: 'center' }}>@{account?.username ?? sample?.author.toLowerCase().replace(/[^a-z]/g, '')}</Text>
          <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{bio || 'No bio yet.'}</Text>
          {member && <View style={{ gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Message ${name}`} onPress={() => router.push({ pathname: '/inbox', params: { member } })} style={{ backgroundColor: colors.primary, borderRadius: 14, padding: 14, alignItems: 'center' }}>
              <Text style={{ color: colors.primaryForeground }}>Message</Text>
            </Pressable>
            <ProfileShare member={member} name={name} />
          </View>}
          <Text style={{ fontSize: 20, fontFamily: 'Inter_600SemiBold', color: colors.foreground }}>Posts ({posts.length})</Text>
          {posts.length === 0 ? <Text style={{ color: colors.mutedForeground }}>No posts yet.</Text> : posts.map((post) => <FeedCard key={post.id} post={post} />)}
        </>
      )}
    </ScrollView>
  );
}
