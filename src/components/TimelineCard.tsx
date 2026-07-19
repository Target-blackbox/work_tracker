import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../context/ThemeContext';
import { WorkEntry } from '../database/sqlite';
import { Image as ImageIcon, Mic, FileText, MapPin, Brain } from 'lucide-react-native';

interface TimelineCardProps {
  entry: WorkEntry;
  isLast?: boolean;
}

export const TimelineCard: React.FC<TimelineCardProps> = ({ entry, isLast = false }) => {
  const { colors } = useTheme();
  const router = useRouter();

  // Time format e.g. 09:30 AM
  const timeStr = new Date(entry.timestamp).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const showEdited = entry.lastEdited > entry.timestamp + 5000;
  const editedTimeStr = new Date(entry.lastEdited).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  // Extract attachment counts
  const photosCount = entry.attachments.filter((a) => a.type === 'photo').length;
  const audioCount = entry.attachments.filter((a) => a.type === 'audio').length;
  const docsCount = entry.attachments.filter((a) => a.type === 'document').length;

  const handlePress = () => {
    router.push(`/entry/${entry.id}`);
  };

  return (
    <View style={styles.container}>
      {/* Timeline Node Column */}
      <View style={styles.timelineCol}>
        <View style={[styles.node, { backgroundColor: colors.primary, borderColor: colors.background }]} />
        {!isLast && <View style={[styles.line, { backgroundColor: colors.border }]} />}
      </View>

      {/* Timeline Card Body Column */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={handlePress}
        style={[
          styles.card,
          {
            backgroundColor: colors.surfaceCard,
            borderColor: colors.border,
            shadowColor: colors.cardShadow,
          },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[styles.timeText, { color: colors.primary }]}>{timeStr}</Text>
            {showEdited && (
              <Text style={{ fontSize: 10, color: colors.textMuted, fontStyle: 'italic' }}>
                (Edited {editedTimeStr})
              </Text>
            )}
          </View>
          {entry.project && (
            <View style={[styles.projectBadge, { backgroundColor: colors.surfaceVariant }]}>
              <Text style={[styles.projectText, { color: colors.text }]}>{entry.project}</Text>
            </View>
          )}
        </View>

        {entry.tags.length > 0 && (
          <View style={styles.tagContainer}>
            {entry.tags.map((tag) => (
              <View
                {...({ key: tag } as any)}
                style={[styles.tagBadge, { backgroundColor: colors.background, borderColor: colors.border }]}
              >
                <Text style={[styles.tagText, { color: colors.textMuted }]}>{tag}</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={[styles.notesText, { color: colors.text }]} numberOfLines={3}>
          {entry.notes}
        </Text>

        {entry.aiSummary && (
          <View style={[styles.aiSummaryContainer, { backgroundColor: colors.background, borderLeftColor: colors.secondary }]}>
            <View style={styles.aiHeader}>
              <Brain size={14} color={colors.secondary} />
              <Text style={[styles.aiTitle, { color: colors.secondary }]}>AI Summary</Text>
            </View>
            <Text style={[styles.aiText, { color: colors.textMuted }]} numberOfLines={2}>
              {entry.aiSummary}
            </Text>
          </View>
        )}

        {/* Location Stamp */}
        {entry.locationAddress && (
          <View style={styles.locationContainer}>
            <MapPin size={12} color={colors.textMuted} />
            <Text style={[styles.locationText, { color: colors.textMuted }]} numberOfLines={1}>
              {entry.locationAddress}
            </Text>
          </View>
        )}

        {/* Footer indicators (Media) */}
        {(photosCount > 0 || audioCount > 0 || docsCount > 0) && (
          <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
            <View style={styles.mediaIndicators}>
              {photosCount > 0 && (
                <View style={styles.mediaBadge}>
                  <ImageIcon size={13} color={colors.primary} />
                  <Text style={[styles.mediaText, { color: colors.text }]}>{photosCount}</Text>
                </View>
              )}
              {audioCount > 0 && (
                <View style={styles.mediaBadge}>
                  <Mic size={13} color={colors.secondary} />
                  <Text style={[styles.mediaText, { color: colors.text }]}>{audioCount}</Text>
                </View>
              )}
              {docsCount > 0 && (
                <View style={styles.mediaBadge}>
                  <FileText size={13} color={colors.accent} />
                  <Text style={[styles.mediaText, { color: colors.text }]}>{docsCount}</Text>
                </View>
              )}
            </View>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  timelineCol: {
    alignItems: 'center',
    width: 32,
    marginRight: 8,
  },
  node: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    zIndex: 1,
    marginTop: 18,
  },
  line: {
    width: 2,
    flex: 1,
    marginTop: 4,
  },
  card: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  timeText: {
    fontSize: 15,
    fontWeight: '700',
  },
  projectBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  projectText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  tagContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  tagBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '600',
  },
  notesText: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  aiSummaryContainer: {
    borderRadius: 10,
    padding: 10,
    borderLeftWidth: 3,
    marginBottom: 12,
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  aiTitle: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  aiText: {
    fontSize: 12,
    fontStyle: 'italic',
    lineHeight: 16,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  locationText: {
    fontSize: 11,
    flex: 1,
  },
  cardFooter: {
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 4,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  mediaIndicators: {
    flexDirection: 'row',
    gap: 12,
  },
  mediaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  mediaText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
