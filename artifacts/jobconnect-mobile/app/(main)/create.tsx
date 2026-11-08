import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MainHeader } from '@/components/MainHeader';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addUserPost, getCommunityPosts, getUserPosts, loadPostStore, updateUserPost, PostMedia } from '@/lib/postStore';
import { getAccountKey, getCurrentUser, subscribeToAccount } from '@/lib/accountStore';

export default function CreatePostScreen() {
  "use no memo";
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editId = typeof edit === 'string' ? edit : undefined;
  const account = useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [post, setPost] = useState('');
  const [message, setMessage] = useState('');
  const [media, setMedia] = useState<PostMedia>();
  const [loadingEdit, setLoadingEdit] = useState(!!editId);
  const [savingPost, setSavingPost] = useState(false);
  useEffect(() => {
    let active = true;
    const actor = getAccountKey();
    setPost(''); setMedia(undefined); setMessage(''); setLoadingEdit(!!editId);
    if (editId) void loadPostStore().then(() => {
      if (!active || actor !== getAccountKey()) return;
      const localPost = getUserPosts().find(post => post.id === editId && post.ownerId === actor);
      const sharedPost = getCommunityPosts().find(post => post.clientId === editId && post.ownerId === account?.publicId);
      setPost(localPost?.body ?? sharedPost?.body ?? '');
      setMedia(localPost?.media);
      setLoadingEdit(false);
      if (!localPost && !sharedPost) setMessage('This post cannot be edited.');
    });
    return () => { active = false; };
  }, [editId, account?.publicId]);

  const pickMedia = async (type: PostMedia['type']) => {
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      mediaTypes: type === 'image' ? ['images'] : ['videos'],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setMedia({ uri: result.assets[0].uri, type });
      setMessage('');
    }
  };

  const handlePost = async () => {
    if (loadingEdit || savingPost) return;
    if (!getCurrentUser()) {
      setMessage('Log in before uploading a post.');
      return;
    }
    if (!post.trim() && !media) {
      setMessage('Add a message, picture, or video before uploading.');
      return;
    }

    setSavingPost(true);
    try {
      if (editId) {
        if (!await updateUserPost(editId, post, media)) {
          setMessage(media
            ? 'Photo and video posts cannot be shared between accounts yet. Remove the attachment to edit this post.'
            : 'Could not update this post. Check your connection and try again.');
          return;
        }
        router.setParams({ edit: undefined });
      } else {
        await addUserPost({
          id: `user-${Date.now()}`,
          body: post.trim(),
          media,
          posted: 'Just now',
          likes: 0,
          comments: 0,
          shares: 0,
          isJob: true,
          available: true,
        });
      }
      setPost('');
      setMedia(undefined);
      setMessage('');
      router.replace('/home');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not share your post. Check your connection and try again.');
    } finally {
      setSavingPost(false);
    }
  };

  return (
    <KeyboardAwareScrollViewCompat
      bottomOffset={40}
      contentContainerStyle={[
        styles.content,
        {
          paddingBottom: insets.bottom + 30,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <MainHeader
        title={editId ? 'Edit post' : 'Create a post'}
      />
      {editId && <Pressable accessibilityRole="button" accessibilityLabel="Cancel post edit" onPress={() => { router.setParams({ edit: undefined }); setPost(''); setMedia(undefined); router.back(); }} style={{ paddingHorizontal: 20, paddingVertical: 12 }}><Text style={{ color: colors.primary }}>Cancel</Text></Pressable>}

      <View style={styles.form}>
        <Text style={[styles.label, { color: colors.foreground }]}>
          What would you like to share?
        </Text>
        <TextInput
          editable={!loadingEdit}
          multiline
          onChangeText={(value) => {
            setPost(value);
            setMessage('');
          }}
          maxLength={500}
          placeholder="Describe the opportunity or help you need..."
          placeholderTextColor={colors.mutedForeground}
          style={[
            styles.input,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              color: colors.foreground,
            },
          ]}
          textAlignVertical="top"
          value={post}
        />
        <View style={styles.counterRow}>
          <Text style={[styles.helper, { color: colors.mutedForeground }]}>
            You can add a picture or video to your post.
          </Text>
          <Text style={[styles.counter, { color: colors.mutedForeground }]}>
            {post.length}/500
          </Text>
        </View>

        <View style={styles.mediaActions}>
          <Pressable
            accessibilityLabel="Add picture"
            accessibilityRole="button"
            onPress={() => void pickMedia('image')}
            style={({ pressed }) => [
              styles.mediaButton,
              {
                backgroundColor: colors.secondary,
                borderColor: colors.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Feather name="image" size={17} color={colors.primary} />
            <Text style={[styles.mediaLabel, { color: colors.secondaryForeground }]}>
              Add picture
            </Text>
          </Pressable>
          <Pressable
            accessibilityLabel="Add video"
            accessibilityRole="button"
            onPress={() => void pickMedia('video')}
            style={({ pressed }) => [
              styles.mediaButton,
              {
                backgroundColor: colors.secondary,
                borderColor: colors.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Feather name="video" size={17} color={colors.primary} />
            <Text style={[styles.mediaLabel, { color: colors.secondaryForeground }]}>
              Add video
            </Text>
          </Pressable>
        </View>

        {media ? (
          <View style={[styles.selectedMedia, { backgroundColor: colors.secondary }]}>
            <Feather
              name={media.type === 'image' ? 'image' : 'video'}
              size={17}
              color={colors.primary}
            />
            <Text style={[styles.selectedMediaText, { color: colors.secondaryForeground }]}>
              {media.type === 'image' ? 'Picture attached' : 'Video attached'}
            </Text>
            <Pressable
              accessibilityLabel="Remove attached media"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setMedia(undefined)}
            >
              <Feather name="x" size={18} color={colors.mutedForeground} />
            </Pressable>
          </View>
        ) : null}

        {message ? (
          <Text
            style={[
              styles.message,
              {
                color: colors.destructive,
              },
            ]}
          >
            {message}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editId ? 'Save post changes' : 'Share post'}
          onPress={handlePost}
          disabled={loadingEdit || savingPost}
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: colors.primary,
              opacity: pressed ? 0.78 : 1,
            },
          ]}
        >
          <Text style={[styles.buttonLabel, { color: colors.primaryForeground }]}>
            {editId ? 'Save changes' : 'Upload'}
          </Text>
        </Pressable>
      </View>
    </KeyboardAwareScrollViewCompat>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
  form: {
    paddingHorizontal: 20,
    gap: 12,
  },
  label: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  input: {
    minHeight: 170,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 22,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  helper: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 18,
  },
  counter: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
  },
  mediaActions: {
    flexDirection: 'row',
    gap: 10,
  },
  mediaButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  mediaLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  selectedMedia: {
    minHeight: 46,
    borderRadius: 13,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectedMediaText: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  message: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    lineHeight: 19,
  },
  button: {
    minHeight: 56,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  buttonLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
});