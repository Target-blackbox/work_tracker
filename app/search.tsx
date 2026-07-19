import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../src/context/ThemeContext';
import { searchEntries, WorkEntry } from '../src/database/sqlite';
import { TimelineCard } from '../src/components/TimelineCard';
import { ArrowLeft, Search, X, FileSearch } from 'lucide-react-native';

export default function SearchScreen() {
  const { colors, styles: globalStyles } = useTheme();
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<WorkEntry[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    // Perform search
    if (query.trim() === '') {
      setResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    // SQLite queries run synchronously on the database thread, which is extremely fast.
    // We add a tiny delay to prevent typing stutter.
    const delayDebounce = setTimeout(() => {
      try {
        const matchingEntries = searchEntries(query.trim());
        setResults(matchingEntries);
      } catch (e) {
        console.error('Search failed: ', e);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(delayDebounce);
  }, [query]);

  const handleClear = () => {
    setQuery('');
    setResults([]);
  };

  return (
    <SafeAreaView style={[globalStyles.safeContainer, { backgroundColor: colors.background }]}>
      {/* Search Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.text} />
        </TouchableOpacity>

        <View style={[styles.searchBar, { borderColor: colors.border, backgroundColor: colors.surfaceVariant }]}>
          <Search size={18} color={colors.textMuted} style={styles.searchIcon} />
          <TextInput
            style={[styles.input, { color: colors.text }]}
            value={query}
            onChangeText={setQuery}
            placeholder="Search notes, projects, tags, files, dates..."
            placeholderTextColor={colors.textMuted}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={handleClear} style={styles.clearBtn}>
              <X size={16} color={colors.text} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Results */}
      {searching ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : query.trim() === '' ? (
        // Idle state
        <View style={styles.centerContainer}>
          <View style={styles.infoBox}>
            <Search size={48} color={colors.textMuted} style={styles.infoIcon} />
            <Text style={[styles.infoTitle, { color: colors.text }]}>Global Search</Text>
            <Text style={[styles.infoSubtitle, { color: colors.textMuted }]}>
              Enter keywords to search notes, projects, tags, AI summaries, dates, or attachment file names.
            </Text>
          </View>
        </View>
      ) : results.length === 0 ? (
        // Empty state
        <View style={styles.centerContainer}>
          <View style={styles.infoBox}>
            <FileSearch size={48} color={colors.textMuted} style={styles.infoIcon} />
            <Text style={[styles.infoTitle, { color: colors.text }]}>No Results Found</Text>
            <Text style={[styles.infoSubtitle, { color: colors.textMuted }]}>
              Could not find any entries matching "{query}". Check spelling or try other keywords.
            </Text>
          </View>
        </View>
      ) : (
        // Results List
        <FlatList
          data={results}
          renderItem={({ item, index }) => (
            <TimelineCard entry={item} isLast={index === results.length - 1} />
          )}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  searchIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
  },
  clearBtn: {
    padding: 6,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  infoBox: {
    alignItems: 'center',
    width: '100%',
    padding: 20,
  },
  infoIcon: {
    marginBottom: 16,
    opacity: 0.6,
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
  },
  infoSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },
});
