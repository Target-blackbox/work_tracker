import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme } from '../../src/context/ThemeContext';
import { getEntriesByDate, db, WorkEntry } from '../../src/database/sqlite';
import { TimelineCard } from '../../src/components/TimelineCard';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Plus } from 'lucide-react-native';

export default function CalendarScreen() {
  const { colors, styles: globalStyles } = useTheme();
  const router = useRouter();

  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [entries, setEntries] = useState<WorkEntry[]>([]);
  
  // Maps date string (YYYY-MM-DD) to count of entries
  const [activityMap, setActivityMap] = useState<Record<string, number>>({});

  // Reload data when calendar is focused or selectedDate/currentMonth changes
  useFocusEffect(
    useCallback(() => {
      // 1. Fetch entries for selected date
      const selectedEntries = getEntriesByDate(selectedDate);
      setEntries(selectedEntries);

      // 2. Fetch counts of entries for the current month to display calendar dots
      const monthStr = `${currentMonth.getFullYear()}-${(currentMonth.getMonth() + 1)
        .toString()
        .padStart(2, '0')}`;
      
      const rows = db.getAllSync<{ date: string; count: number }>(
        "SELECT date, COUNT(*) as count FROM entries WHERE date LIKE ? GROUP BY date",
        [`${monthStr}%`]
      );

      const counts: Record<string, number> = {};
      for (const row of rows) {
        counts[row.date] = row.count;
      }
      setActivityMap(counts);
    }, [selectedDate, currentMonth])
  );

  // Calendar calculations
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth(); // 0-indexed

  const firstDayOfMonth = new Date(year, month, 1).getDay(); // Day of week (0-6)
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const handlePrevMonth = () => {
    setCurrentMonth(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(new Date(year, month + 1, 1));
  };

  // Generate days array
  const calendarCells: { dateStr: string | null; label: number | null }[] = [];
  
  // Pad beginning with empty cells
  for (let i = 0; i < firstDayOfMonth; i++) {
    calendarCells.push({ dateStr: null, label: null });
  }

  // Populate actual days
  for (let day = 1; day <= daysInMonth; day++) {
    const dStr = `${year}-${(month + 1).toString().padStart(2, '0')}-${day
      .toString()
      .padStart(2, '0')}`;
    calendarCells.push({ dateStr: dStr, label: day });
  }

  // Format month title: e.g. July 2026
  const monthTitle = currentMonth.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const formattedSelectedDate = new Date(selectedDate).toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const handleSelectDate = (dateStr: string) => {
    setSelectedDate(dateStr);
  };

  // Render day cell
  const renderDayCell = (cell: typeof calendarCells[0], index: number) => {
    if (!cell.dateStr || !cell.label) {
      return (
        <View
          {...({ key: `empty-${index}` } as any)}
          style={styles.dayCell}
        />
      );
    }

    const isSelected = cell.dateStr === selectedDate;
    const isToday = cell.dateStr === new Date().toISOString().split('T')[0];
    const entryCount = activityMap[cell.dateStr] || 0;

    return (
      <TouchableOpacity
        {...({ key: cell.dateStr } as any)}
        style={[
          styles.dayCell,
          isSelected && [styles.selectedDayCell, { backgroundColor: colors.primary }],
          isToday && !isSelected && [styles.todayCell, { borderColor: colors.primary }],
        ]}
        onPress={() => handleSelectDate(cell.dateStr!)}
      >
        <Text
          style={[
            styles.dayLabel,
            { color: isSelected ? '#FFFFFF' : colors.text },
            isToday && !isSelected && { color: colors.primary, fontWeight: '700' },
          ]}
        >
          {cell.label}
        </Text>
        
        {/* Entry counts indicator dot */}
        {entryCount > 0 && (
          <View
            style={[
              styles.dot,
              { backgroundColor: isSelected ? '#FFFFFF' : colors.secondary },
            ]}
          />
        )}
      </TouchableOpacity>
    );
  };

  // Split calendar cells into rows of 7
  const calendarRows: typeof calendarCells[] = [];
  for (let i = 0; i < calendarCells.length; i += 7) {
    calendarRows.push(calendarCells.slice(i, i + 7));
  }

  return (
    <SafeAreaView style={[globalStyles.safeContainer, { backgroundColor: colors.background }]}>
      {/* Calendar Header */}
      <View style={styles.calendarContainer}>
        <View style={styles.monthHeader}>
          <TouchableOpacity onPress={handlePrevMonth} style={styles.monthNavBtn}>
            <ChevronLeft size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.monthTitleText, { color: colors.text }]}>{monthTitle}</Text>
          <TouchableOpacity onPress={handleNextMonth} style={styles.monthNavBtn}>
            <ChevronRight size={20} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* Days of Week Header */}
        <View style={styles.daysOfWeekRow}>
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
            <Text
              {...({ key: d } as any)}
              style={[styles.dayOfWeekText, { color: colors.textMuted }]}
            >
              {d}
            </Text>
          ))}
        </View>

        {/* Month grid */}
        <View style={styles.grid}>
          {calendarRows.map((row, rIdx) => (
            <View
              {...({ key: `row-${rIdx}` } as any)}
              style={styles.weekRow}
            >
              {row.map((cell, cIdx) => renderDayCell(cell, rIdx * 7 + cIdx))}
            </View>
          ))}
        </View>
      </View>

      {/* Selected date entry header */}
      <View style={[styles.detailsHeader, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
        <Text style={[styles.detailsTitle, { color: colors.text }]}>
          {formattedSelectedDate}
        </Text>
      </View>

      {/* Entries List for selected Date */}
      {entries.length === 0 ? (
        <View style={styles.emptyContainer}>
          <CalendarIcon size={32} color={colors.textMuted} style={styles.emptyIcon} />
          <Text style={[styles.emptyText, { color: colors.textMuted }]}>
            No activities logged for this date.
          </Text>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.primary }]}
            onPress={() =>
              router.push({
                pathname: '/new-entry',
                params: { initialDate: selectedDate },
              })
            }
          >
            <Plus size={16} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Log Activity</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={entries}
          renderItem={({ item, index }) => (
            <TimelineCard entry={item} isLast={index === entries.length - 1} />
          )}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  calendarContainer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 15,
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  monthTitleText: {
    fontSize: 17,
    fontWeight: '800',
  },
  monthNavBtn: {
    padding: 8,
  },
  daysOfWeekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  dayOfWeekText: {
    width: 40,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 12,
  },
  grid: {
    gap: 8,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayCell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  dayLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  selectedDayCell: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  todayCell: {
    borderWidth: 1.5,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    position: 'absolute',
    bottom: 4,
    alignSelf: 'center',
  },
  detailsHeader: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: 'rgba(0,0,0,0.01)',
  },
  detailsTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 100, // Spacing above floating tab bar
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 35,
  },
  emptyIcon: {
    marginBottom: 10,
    opacity: 0.6,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 15,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
});
