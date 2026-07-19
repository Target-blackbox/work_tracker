import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Dimensions,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useTheme } from '../../src/context/ThemeContext';
import { getDashboardStats, DashboardStats, getEntriesInPastDays } from '../../src/database/sqlite';
import { generateWeeklyMonthlySummary } from '../../src/lib/ai';
import * as SecureStore from 'expo-secure-store';
import {
  BookOpen,
  Calendar,
  Image as ImageIcon,
  Mic,
  FileText,
  Briefcase,
  Hash,
  Activity,
  Files,
  Brain,
  Sparkles,
} from 'lucide-react-native';

const GEMINI_KEY_STORE = 'workvault_gemini_api_key';

export default function DashboardScreen() {
  const { colors, styles: globalStyles } = useTheme();
  const [stats, setStats] = useState<DashboardStats | null>(null);

  // AI Summary states
  const [selectedPeriod, setSelectedPeriod] = useState<'week' | 'month'>('week');
  const [summarizing, setSummarizing] = useState(false);
  const [report, setReport] = useState('');

  const handleCompileReport = async () => {
    setSummarizing(true);
    setReport('');
    try {
      const days = selectedPeriod === 'week' ? 7 : 30;
      const entries = getEntriesInPastDays(days);
      
      const apiKey = await SecureStore.getItemAsync(GEMINI_KEY_STORE);
      const res = await generateWeeklyMonthlySummary(
        entries,
        selectedPeriod === 'week' ? 'Week' : 'Month',
        apiKey || undefined
      );
      setReport(res);
    } catch (e: any) {
      Alert.alert('Compilation Failed', e.message || 'An error occurred.');
    } finally {
      setSummarizing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      const loadStats = () => {
        const data = getDashboardStats();
        setStats(data);
      };
      loadStats();
    }, [])
  );

  if (!stats) {
    return (
      <SafeAreaView style={[globalStyles.safeContainer, styles.loading]}>
        <Text style={{ color: colors.text }}>Loading statistics...</Text>
      </SafeAreaView>
    );
  }

  // Calculate stats for chart
  const maxMonthlyCount = Math.max(...stats.monthlyActivity.map((m) => m.count), 1);
  const chartHeight = 160;

  // Format month label from "YYYY-MM" to "MMM" (e.g. "Jul")
  const formatMonthLabel = (monthStr: string) => {
    const [year, month] = monthStr.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1, 1);
    return date.toLocaleDateString(undefined, { month: 'short' });
  };

  const totalAttachments = stats.totalPhotos + stats.totalAudio + stats.totalDocs;

  return (
    <SafeAreaView style={[globalStyles.safeContainer, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Performance Insights</Text>
        <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>Local metrics of your workday</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Core Stats Grid */}
        <View style={styles.gridRow}>
          <View style={[styles.statCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
            <View style={[styles.iconBox, { backgroundColor: 'rgba(99, 102, 241, 0.1)' }]}>
              <BookOpen size={20} color={colors.primary} />
            </View>
            <Text style={[styles.statValue, { color: colors.text }]}>{stats.totalEntries}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Total Entries</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
            <View style={[styles.iconBox, { backgroundColor: 'rgba(139, 92, 246, 0.1)' }]}>
              <Calendar size={20} color={colors.secondary} />
            </View>
            <Text style={[styles.statValue, { color: colors.text }]}>{stats.daysLogged}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Days Logged</Text>
          </View>
        </View>

        {/* Evidence Attachments Summary */}
        <View style={[styles.wideCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <View style={styles.wideCardHeader}>
            <View style={styles.wideCardHeaderLeft}>
              <Files size={18} color={colors.accent} />
              <Text style={[styles.wideCardTitle, { color: colors.text }]}>Evidence Saved</Text>
            </View>
            <Text style={[styles.wideCardBadge, { color: colors.accent, backgroundColor: 'rgba(6, 182, 212, 0.1)' }]}>
              {totalAttachments} items
            </Text>
          </View>

          <View style={styles.attachmentBreakdown}>
            <View style={styles.breakdownItem}>
              <ImageIcon size={18} color={colors.primary} />
              <Text style={[styles.breakdownValue, { color: colors.text }]}>{stats.totalPhotos}</Text>
              <Text style={[styles.breakdownLabel, { color: colors.textMuted }]}>Photos</Text>
            </View>
            <View style={[styles.breakdownDivider, { backgroundColor: colors.border }]} />
            <View style={styles.breakdownItem}>
              <Mic size={18} color={colors.secondary} />
              <Text style={[styles.breakdownValue, { color: colors.text }]}>{stats.totalAudio}</Text>
              <Text style={[styles.breakdownLabel, { color: colors.textMuted }]}>Audio Memos</Text>
            </View>
            <View style={[styles.breakdownDivider, { backgroundColor: colors.border }]} />
            <View style={styles.breakdownItem}>
              <FileText size={18} color={colors.accent} />
              <Text style={[styles.breakdownValue, { color: colors.text }]}>{stats.totalDocs}</Text>
              <Text style={[styles.breakdownLabel, { color: colors.textMuted }]}>Documents</Text>
            </View>
          </View>
        </View>

        {/* Highlights Row */}
        <View style={styles.gridRow}>
          <View style={[styles.statCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
            <View style={[styles.iconBox, { backgroundColor: 'rgba(16, 185, 129, 0.1)' }]}>
              <Briefcase size={20} color={colors.success} />
            </View>
            <Text style={[styles.highlightTitle, { color: colors.text }]} numberOfLines={1}>
              {stats.mostActiveProject.split(' ')[0]}
            </Text>
            <Text style={[styles.highlightSubText, { color: colors.textMuted }]}>
              {stats.mostActiveProject.includes('(') ? stats.mostActiveProject.substring(stats.mostActiveProject.indexOf('(')) : ''}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textMuted, marginTop: 4 }]}>Active Project</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
            <View style={[styles.iconBox, { backgroundColor: 'rgba(245, 158, 11, 0.1)' }]}>
              <Hash size={20} color={colors.warning} />
            </View>
            <Text style={[styles.highlightTitle, { color: colors.text }]} numberOfLines={1}>
              {stats.mostUsedTag.split(' ')[0]}
            </Text>
            <Text style={[styles.highlightSubText, { color: colors.textMuted }]}>
              {stats.mostUsedTag.includes('(') ? stats.mostUsedTag.substring(stats.mostUsedTag.indexOf('(')) : ''}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textMuted, marginTop: 4 }]}>Most Used Tag</Text>
          </View>
        </View>

        {/* AI Periodical Reports Section */}
        <View style={[styles.wideCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <View style={styles.wideCardHeader}>
            <View style={styles.wideCardHeaderLeft}>
              <Brain size={18} color={colors.secondary} />
              <Text style={[styles.wideCardTitle, { color: colors.text }]}>AI Period Reports</Text>
            </View>
            <View style={styles.periodTabs}>
              <TouchableOpacity
                style={[styles.periodTab, selectedPeriod === 'week' && { backgroundColor: colors.surfaceVariant }]}
                onPress={() => {
                  setSelectedPeriod('week');
                  setReport('');
                }}
              >
                <Text style={[styles.periodTabText, { color: colors.text, fontWeight: selectedPeriod === 'week' ? '700' : '500' }]}>Week</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.periodTab, selectedPeriod === 'month' && { backgroundColor: colors.surfaceVariant }]}
                onPress={() => {
                  setSelectedPeriod('month');
                  setReport('');
                }}
              >
                <Text style={[styles.periodTabText, { color: colors.text, fontWeight: selectedPeriod === 'month' ? '700' : '500' }]}>Month</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={[styles.aiSubtitle, { color: colors.textMuted }]}>
            Compile and summarize your work timeline for the last {selectedPeriod === 'week' ? '7 days' : '30 days'} into an executive report.
          </Text>

          {report !== '' ? (
            <ScrollView style={[styles.reportContainer, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]} nestedScrollEnabled>
              <Text style={[styles.reportText, { color: colors.text }]}>{report}</Text>
            </ScrollView>
          ) : (
            <View style={[styles.reportPlaceholder, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
              <Text style={{ color: colors.textMuted, fontStyle: 'italic', fontSize: 13 }}>No report compiled yet.</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.compileBtn, { backgroundColor: colors.primary }]}
            onPress={handleCompileReport}
            disabled={summarizing}
          >
            {summarizing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <View style={styles.compileBtnContent}>
                <Sparkles size={16} color="#FFFFFF" />
                <Text style={styles.compileBtnText}>Compile AI Executive Report</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Monthly Activity Bar Chart */}
        <View style={[styles.wideCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border, marginBottom: 100 }]}>
          <View style={styles.wideCardHeader}>
            <View style={styles.wideCardHeaderLeft}>
              <Activity size={18} color={colors.primary} />
              <Text style={[styles.wideCardTitle, { color: colors.text }]}>Monthly Activity Logs</Text>
            </View>
          </View>

          {stats.monthlyActivity.length === 0 ? (
            <View style={styles.emptyChartContainer}>
              <Text style={{ color: colors.textMuted, fontStyle: 'italic' }}>
                Insufficient data to plot chart. Add entries across months.
              </Text>
            </View>
          ) : (
            <View style={styles.chartContainer}>
              <View style={styles.chartBarsRow}>
                {stats.monthlyActivity.map((monthData) => {
                  const pct = monthData.count / maxMonthlyCount;
                  const barHeight = Math.max(pct * chartHeight, 8); // Minimum 8px height so bar displays

                  return (
                    <View
                      {...({ key: monthData.month } as any)}
                      style={styles.chartBarCol}
                    >
                      <View style={styles.barWrapper}>
                        <Text style={[styles.barValueText, { color: colors.text }]}>
                          {monthData.count}
                        </Text>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: barHeight,
                              backgroundColor: colors.primary,
                              shadowColor: colors.primary,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.barLabel, { color: colors.textMuted }]}>
                        {formatMonthLabel(monthData.month)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loading: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  headerSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 16,
  },
  statCard: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    shadowOpacity: 0.02,
    elevation: 1,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  statValue: {
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  highlightTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  highlightSubText: {
    fontSize: 11,
    marginTop: 2,
  },
  wideCard: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    shadowOpacity: 0.02,
    elevation: 1,
  },
  wideCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  wideCardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wideCardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  wideCardBadge: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
  },
  attachmentBreakdown: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  breakdownItem: {
    flex: 1,
    alignItems: 'center',
  },
  breakdownValue: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
  },
  breakdownLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  breakdownDivider: {
    width: 1,
    height: '80%',
    alignSelf: 'center',
  },
  emptyChartContainer: {
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chartContainer: {
    marginTop: 15,
    paddingBottom: 5,
  },
  chartBarsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 200,
  },
  chartBarCol: {
    alignItems: 'center',
    width: 44,
  },
  barWrapper: {
    justifyContent: 'flex-end',
    alignItems: 'center',
    height: 180,
    width: '100%',
  },
  barValueText: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 6,
  },
  barFill: {
    width: 18,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
  },
  barLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 8,
  },
  periodTabs: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  periodTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  periodTabText: {
    fontSize: 12,
  },
  aiSubtitle: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 16,
  },
  reportContainer: {
    maxHeight: 200,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  reportText: {
    fontSize: 13,
    lineHeight: 20,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  reportPlaceholder: {
    height: 120,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  compileBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compileBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compileBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
