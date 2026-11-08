import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSyncExternalStore } from 'react';
import { MainHeader } from '@/components/MainHeader';
import { useColors } from '@/hooks/useColors';
import { getAccountKey, getCurrentUser, getProfileId, getProfileIdentity, subscribeToAccount } from '@/lib/accountStore';
import { ProfileShare } from '@/components/ProfileShare';
import { getUserPosts, getPostVersion, subscribeToPosts, isPostAvailable, setJobAvailability } from '@/lib/postStore';
import { ProfileAccountMenu } from '@/components/ProfileAccountMenu';
import { formatPostTime } from '@/lib/postTime';

export default function ProfileScreen() {
  "use no memo";
  const colors = useColors();
  const account = useSyncExternalStore(
    subscribeToAccount,
    getCurrentUser,
    getCurrentUser,
  );
  const posts = useSyncExternalStore(subscribeToPosts, getUserPosts, getUserPosts);
  useSyncExternalStore(subscribeToPosts, getPostVersion, getPostVersion);
  const profilePosts = posts.filter((post) => post.ownerId === getAccountKey(account));

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <MainHeader
        title="Profile"
        rightAction={<ProfileAccountMenu />}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.profileHeader}>
          <Image
            accessibilityLabel="Profile picture"
            source={account?.pictureUri ? { uri: account.pictureUri } : require('../../assets/images/profile-avatar.jpeg')}
            style={styles.profileImage}
          />
          <Text style={[styles.username, { color: colors.primary }]}>
            @{account?.username ?? 'jobconnect_member'}
          </Text>
          <Text style={[styles.fullName, { color: colors.foreground }]}>
            {account?.name ?? 'JobConnect Member'}
          </Text>
          <Text style={[styles.postCount, { color: colors.mutedForeground }]}>
            {profilePosts.length} posts
          </Text>
        </View>

        <Text style={[styles.bio, { color: colors.mutedForeground }]}>
          {account?.bio || 'No bio yet.'}
        </Text>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
            onPress={() => router.push('/edit-profile')}
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: colors.primary,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Text style={[styles.actionLabel, { color: colors.primaryForeground }]}>
              Edit profile
            </Text>
          </Pressable>
          {account && <ProfileShare member={getProfileId(getAccountKey(account), account.name)} name={account.name} />}
        </View>

        <View style={styles.postsHeader}>
          <Text style={[styles.postsTitle, { color: colors.foreground }]}>
            Posts
          </Text>
          <Text style={[styles.postsCount, { color: colors.mutedForeground }]}>
            {profilePosts.length}
          </Text>
        </View>

        <View style={styles.posts}>
          {profilePosts.length === 0 ? <Text style={{ color: colors.mutedForeground }}>Your posts will appear here.</Text> : null}
          {profilePosts.map((post) => (
            <View
              key={post.id}
              style={[
                styles.postCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.postTopRow}>
                <Text style={[styles.postTitle, { color: colors.foreground }]}>
                  {post.isJob ? 'Job opportunity' : 'Community post'}
                </Text>
                {post.isJob ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={isPostAvailable(post.id) ? 'Mark job unavailable' : 'Mark job available'} onPress={() => setJobAvailability(post.id, !isPostAvailable(post.id))} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: isPostAvailable(post.id) ? colors.primary : colors.destructive }} />
                    <Text style={{ color: colors.mutedForeground, fontSize: 11 }}>{isPostAvailable(post.id) ? 'Available' : 'Unavailable'}</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={[styles.postBody, { color: colors.mutedForeground }]}>
                {post.body}
              </Text>
              <Text style={[styles.postTime, { color: colors.mutedForeground }]}>
                {formatPostTime(post)}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  profileHeader: {
    alignItems: 'center',
  },
  profileImage: {
    width: 112,
    height: 112,
    borderRadius: 56,
    marginTop: 2,
  },
  username: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    marginTop: 15,
  },
  fullName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    letterSpacing: -0.5,
    marginTop: 5,
  },
  postCount: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginTop: 6,
  },
  bio: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 18,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
  },
  actionButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  postsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 32,
    marginBottom: 12,
  },
  postsTitle: {
    flex: 1,
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    letterSpacing: -0.3,
  },
  postsCount: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  posts: {
    gap: 12,
  },
  postCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  postTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  postTitle: {
    flex: 1,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    lineHeight: 20,
  },
  postBody: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 9,
  },
  postTime: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: 11,
  },
});