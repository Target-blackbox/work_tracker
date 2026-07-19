import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme } from '../../src/context/ThemeContext';
import { getEntriesByDate, getProjects, WorkEntry } from '../../src/database/sqlite';
import { TimelineCard } from '../../src/components/TimelineCard';
import { Plus, Search, Calendar, BarChart3, Clock, Folder } from 'lucide-react-native';

export default function TimelineScreen() {
  const { colors, styles: globalStyles } = useTheme();
  const router = useRouter();

  const [entries, setEntries] = useState<WorkEntry[]>([]);
  const [projects, setProjects] = useState<string[]>([]);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const todayStr = new Date().toISOString().split('T')[0];

  // Refresh entries and projects on screen focus
  useFocusEffect(
    useCallback(() => {
      const loadTodayData = () => {
        setLoading(true);
        const todayEntries = getEntriesByDate(todayStr);
        const allProjects = getProjects();
        setEntries(todayEntries);
        setProjects(allProjects);
        setLoading(false);
      };
      loadTodayData();
    }, [todayStr])
  );

  // Format today's date: Sunday, Jul 19
  const formattedDate = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const filteredEntries = selectedProject
    ? entries.filter((e) => e.project === selectedProject)
    : entries;

  const toggleProjectFilter = (proj: string) => {
    setSelectedProject((prev) => (prev === proj ? null : proj));
  };

  return (
    <SafeAreaView style={[globalStyles.safeContainer, { backgroundColor: colors.background }]}>
      {/* Header bar */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View>
          <Text style={[styles.headerDate, { color: colors.textMuted }]}>{formattedDate}</Text>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Today's Journal</Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={[styles.headerBtn, { backgroundColor: colors.surfaceVariant }]}
            onPress={() => router.push('/search')}
          >
            <Search size={18} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.headerBtn, { backgroundColor: colors.surfaceVariant }]}
            onPress={() => router.push('/(tabs)/calendar')}
          >
            <Calendar size={18} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.headerBtn, { backgroundColor: colors.surfaceVariant }]}
            onPress={() => router.push('/(tabs)/dashboard')}
          >
            <BarChart3 size={18} color={colors.text} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Horizontal Projects Chip List */}
      <View style={styles.filterContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          <TouchableOpacity
            style={[
              styles.chip,
              {
                backgroundColor: selectedProject === null ? colors.primary : colors.surfaceCard,
                borderColor: selectedProject === null ? colors.primary : colors.border,
              },
            ]}
            onPress={() => setSelectedProject(null)}
          >
            <Text style={[styles.chipText, { color: selectedProject === null ? '#FFFFFF' : colors.text }]}>
              All Activities
            </Text>
          </TouchableOpacity>

          {projects.map((proj) => {
            const isActive = selectedProject === proj;
            return (
              <TouchableOpacity
                {...({ key: proj } as any)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: isActive ? colors.primary : colors.surfaceCard,
                    borderColor: isActive ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => toggleProjectFilter(proj)}
              >
                <Folder size={12} color={isActive ? '#FFFFFF' : colors.textMuted} style={styles.chipIcon} />
                <Text style={[styles.chipText, { color: isActive ? '#FFFFFF' : colors.text }]}>
                  {proj}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Timeline List */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : filteredEntries.length === 0 ? (
        <View style={styles.centerContainer}>
          <View style={[styles.emptyCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
            <Clock size={48} color={colors.textMuted} style={styles.emptyIcon} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No Entries Logged</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
              You haven't documented any work activities for today yet.
            </Text>
            <TouchableOpacity
              style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
              onPress={() => router.push('/new-entry')}
            >
              <Plus size={18} color="#FFFFFF" style={styles.emptyBtnIcon} />
              <Text style={styles.emptyBtnText}>Start Today's Log</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <FlatList
          data={filteredEntries}
          renderItem={({ item, index }) => (
            <TimelineCard entry={item} isLast={index === filteredEntries.length - 1} />
          )}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
        />
      )}

      {/* Floating Action Button (FAB) */}
      <TouchableOpacity
        activeOpacity={0.85}
        style={[styles.fab, { backgroundColor: colors.primary }]}
        onPress={() => router.push('/new-entry')}
      >
        <Plus size={24} color="#FFFFFF" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerDate: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterContainer: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  filterScroll: {
    paddingHorizontal: 20,
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipIcon: {
    marginRight: 6,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 120, // Spacing above floating tab bar
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    width: '100%',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  emptyIcon: {
    marginBottom: 16,
    opacity: 0.6,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  emptyBtnIcon: {
    marginRight: 6,
  },
  emptyBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  fab: {
    position: 'absolute',
    bottom: 96, // Shifted up above floating tab bar
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 6,
  },
});
