import { Feather } from '@expo/vector-icons';
import { useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { getFeedPosts } from './home';
import { getPostInteraction, getPostVersion, isPostAvailable, registerPostSummary, subscribeToPosts } from '@/lib/postStore';
import { getCurrentUser, subscribeToAccount } from '@/lib/accountStore';
import { MainHeader } from '@/components/MainHeader';
import { useColors } from '@/hooks/useColors';

export default function SearchScreen() {
  "use no memo";
  const colors = useColors();
  const [query, setQuery] = useState('');

  useSyncExternalStore(subscribeToPosts, getPostVersion, getPostVersion);
  useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  const filteredOpportunities = (() => {
    const normalizedQuery = query.trim().toLowerCase();
    return getFeedPosts().filter(post => {
      registerPostSummary({ id: post.id, author: post.author, body: post.body ?? post.description, posted: post.posted, ownerId: post.ownerId });
      const flags = getPostInteraction(post.id);
      return post.isJob !== false && !flags.blocked && !flags.restricted && !flags.muted
        && `${post.role} ${post.location} ${post.tags.join(' ')} ${post.body ?? post.description}`.toLowerCase().includes(normalizedQuery);
    });
  })();

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <MainHeader
        title="Search"
      />

      <View style={styles.content}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Feather name="search" size={19} color={colors.mutedForeground} />
          <TextInput
            autoCapitalize="none"
            onChangeText={setQuery}
            placeholder="Search opportunities"
            placeholderTextColor={colors.mutedForeground}
            style={[styles.searchInput, { color: colors.foreground }]}
            value={query}
          />
        </View>

        <ScrollView contentContainerStyle={styles.results}>
          {filteredOpportunities.map((opportunity) => (
            <Pressable
              key={opportunity.id}
              accessibilityRole="button"
              accessibilityLabel={`View details for ${opportunity.role}`}
              onPress={() => router.push({ pathname: '/opportunity', params: { post: opportunity.id } })}
              style={[
                styles.result,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.resultTitle, { color: colors.foreground }]}>
                {opportunity.role}
              </Text>
              <Text style={[styles.resultMeta, { color: colors.mutedForeground }]}>
                {opportunity.location} · {opportunity.tags.join(' · ')}
              </Text>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 10 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: isPostAvailable(opportunity.id, opportunity.available) ? colors.primary : colors.destructive }} />
                <Text style={{ color: isPostAvailable(opportunity.id, opportunity.available) ? colors.primary : colors.destructive }}>{isPostAvailable(opportunity.id, opportunity.available) ? 'Available' : 'Unavailable'}</Text>
              </View>
            </Pressable>
          ))}

          {filteredOpportunities.length === 0 ? (
            <Text style={[styles.empty, { color: colors.mutedForeground }]}>
              No opportunities found yet.
            </Text>
          ) : null}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  searchBox: {
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
  },
  results: {
    gap: 12,
    marginTop: 18,
  },
  result: {
    borderRadius: 17,
    borderWidth: 1,
    padding: 16,
  },
  resultTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
  resultMeta: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginTop: 6,
  },
  empty: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 24,
  },
});