import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Switch,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as SecureStore from 'expo-secure-store';
import { useTheme, ThemeType } from '../../src/context/ThemeContext';
import { disableSecurity, isSecurityEnabled, isBiometricEnabled, setBiometricEnabled, checkBiometricsAvailable } from '../../src/lib/security';
import { getStorageInfo, formatBytes, StorageInfo, initDirectories, deleteFile } from '../../src/lib/storage';
import { backupAllData, restoreDataFromZip } from '../../src/lib/export';
import { deleteAllData, getDeletedEntries, restoreEntry, permanentlyDeleteEntry, WorkEntry } from '../../src/database/sqlite';
import { scheduleDailyReminder, cancelAllReminders } from '../../src/lib/notifications';
import {
  Moon,
  Sun,
  ShieldAlert,
  Fingerprint,
  FileArchive,
  RefreshCw,
  Trash2,
  HardDrive,
  Brain,
  ChevronRight,
  Eye,
  EyeOff,
  Bell,
  Trash,
  ArrowUpLeft,
} from 'lucide-react-native';

const GEMINI_KEY_STORE = 'workvault_gemini_api_key';

export default function SettingsScreen() {
  const { colors, themeSetting, setThemeSetting, styles: globalStyles } = useTheme();
  const router = useRouter();

  // Settings State
  const [securityEnabled, setSecurityEnabled] = useState(false);
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const [biometricsEnabled, setBiometricsEnabledState] = useState(false);

  // Daily Reminders State
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState({ hour: 18, minute: 0 });
  const [timePickerVisible, setTimePickerVisible] = useState(false);

  // Trash Bin State
  const [trashVisible, setTrashVisible] = useState(false);
  const [deletedEntriesList, setDeletedEntriesList] = useState<WorkEntry[]>([]);

  // Storage info
  const [storage, setStorage] = useState<StorageInfo | null>(null);

  // Gemini API Key
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  // Operations state
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    loadSettingsData();
  }, []);

  const loadSettingsData = async () => {
    // 1. Load security settings
    const sec = await isSecurityEnabled();
    setSecurityEnabled(sec);

    const bioAvail = await checkBiometricsAvailable();
    setBiometricsAvailable(bioAvail.hasHardware && bioAvail.isEnrolled);

    const bioEnabled = await isBiometricEnabled();
    setBiometricsEnabledState(bioEnabled);

    // 2. Load Daily Reminders
    const remEnabled = await SecureStore.getItemAsync('workvault_reminder_enabled');
    setRemindersEnabled(remEnabled === 'true');
    const remHour = await SecureStore.getItemAsync('workvault_reminder_hour');
    const remMin = await SecureStore.getItemAsync('workvault_reminder_minute');
    if (remHour !== null && remMin !== null) {
      setReminderTime({ hour: parseInt(remHour), minute: parseInt(remMin) });
    }

    // 3. Load storage footprints
    const space = await getStorageInfo();
    setStorage(space);

    // 4. Load Gemini API Key
    const key = await SecureStore.getItemAsync(GEMINI_KEY_STORE);
    if (key) setApiKey(key);
  };

  const handleToggleSecurity = async (value: boolean) => {
    if (value) {
      // Go to setup screen
      router.push({
        pathname: '/security',
        params: { mode: 'setup' },
      });
    } else {
      // Confirm disable
      Alert.alert(
        'Disable Lock',
        'Are you sure you want to disable PIN and biometric security locks?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Disable',
            style: 'destructive',
            onPress: async () => {
              await disableSecurity();
              setSecurityEnabled(false);
              setBiometricsEnabledState(false);
            },
          },
        ]
      );
    }
  };

  const handleToggleBiometrics = async (value: boolean) => {
    await setBiometricEnabled(value);
    setBiometricsEnabledState(value);
  };

  const handleToggleReminders = async (value: boolean) => {
    setRemindersEnabled(value);
    await SecureStore.setItemAsync('workvault_reminder_enabled', value ? 'true' : 'false');
    if (value) {
      try {
        await scheduleDailyReminder(reminderTime.hour, reminderTime.minute);
      } catch (err: any) {
        Alert.alert('Permission Required', err.message || 'Please enable notification permissions in your OS settings.');
        setRemindersEnabled(false);
        await SecureStore.setItemAsync('workvault_reminder_enabled', 'false');
      }
    } else {
      await cancelAllReminders();
    }
  };

  const handleUpdateTime = async (hour: number, minute: number) => {
    setReminderTime({ hour, minute });
    await SecureStore.setItemAsync('workvault_reminder_hour', hour.toString());
    await SecureStore.setItemAsync('workvault_reminder_minute', minute.toString());
    if (remindersEnabled) {
      try {
        await scheduleDailyReminder(hour, minute);
      } catch (_) {}
    }
    setTimePickerVisible(false);
  };

  const handleOpenTrash = () => {
    const items = getDeletedEntries();
    setDeletedEntriesList(items);
    setTrashVisible(true);
  };

  const handleRestoreEntry = (id: string) => {
    restoreEntry(id);
    setDeletedEntriesList(getDeletedEntries());
    loadSettingsData();
    Alert.alert('Restored', 'Work entry restored to your timeline.');
  };

  const handlePurgeEntry = (id: string) => {
    Alert.alert(
      'Delete Permanently',
      'Are you sure you want to permanently delete this entry? This will erase all photos, audio recordings, and documents associated with it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const filesToClean = permanentlyDeleteEntry(id);
            for (const f of filesToClean) {
              try { await deleteFile(f.fileUri); } catch (_) {}
            }
            setDeletedEntriesList(getDeletedEntries());
            loadSettingsData();
          }
        }
      ]
    );
  };

  const handleEmptyTrash = () => {
    if (deletedEntriesList.length === 0) return;
    Alert.alert(
      'Empty Trash Bin',
      'Are you sure you want to permanently delete all items in the Trash? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Empty Trash',
          style: 'destructive',
          onPress: async () => {
            for (const entry of deletedEntriesList) {
              const filesToClean = permanentlyDeleteEntry(entry.id);
              for (const f of filesToClean) {
                try { await deleteFile(f.fileUri); } catch (_) {}
              }
            }
            setDeletedEntriesList([]);
            loadSettingsData();
          }
        }
      ]
    );
  };

  const handleSaveApiKey = async () => {
    try {
      if (apiKey.trim()) {
        await SecureStore.setItemAsync(GEMINI_KEY_STORE, apiKey.trim());
        Alert.alert('Key Saved', 'Google Gemini API Key has been updated successfully.');
      } else {
        await SecureStore.deleteItemAsync(GEMINI_KEY_STORE);
        Alert.alert('Key Cleared', 'Google Gemini API Key has been removed.');
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to store key.');
    }
  };

  const handleBackup = async () => {
    setBackingUp(true);
    try {
      await backupAllData();
    } catch (e) {
      Alert.alert('Backup Failed', 'An error occurred during ZIP creation.');
    } finally {
      setBackingUp(false);
    }
  };

  const handleRestore = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'application/zip',
        copyToCacheDirectory: true,
      });

      if (res.canceled || !res.assets || res.assets.length === 0) return;

      const file = res.assets[0];

      Alert.alert(
        'Confirm Restore',
        'Restoring will overwrite your current database and extract backup files. Do you want to continue?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore',
            style: 'destructive',
            onPress: async () => {
              setRestoring(true);
              try {
                await restoreDataFromZip(file.uri);
                // Force load directories just in case
                await initDirectories();
                // Refresh settings data
                await loadSettingsData();
                Alert.alert(
                  'Restore Successful',
                  'Database and attachments restored. Please restart the app to apply all data refreshes.'
                );
              } catch (e: any) {
                Alert.alert('Restore Failed', e.message || 'The ZIP file could not be parsed.');
              } finally {
                setRestoring(false);
              }
            },
          },
        ]
      );
    } catch (e) {
      Alert.alert('Error', 'Failed to select backup document.');
    }
  };

  const handleClearAll = () => {
    Alert.alert(
      'FACTORY RESET',
      'This will permanently delete all entries, projects, tags, drafts, and all media files (Photos, Audio, Documents) stored on this device. This action CANNOT BE UNDONE.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'WIPE EVERYTHING',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Final Confirmation',
              'Are you absolutely sure? All local files will be deleted.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'PERFORM RESET',
                  style: 'destructive',
                  onPress: async () => {
                    // Wipe database records
                    deleteAllData();
                    // Wipe directories by re-creating them empty
                    await disableSecurity();
                    // Reload storage
                    const space = await getStorageInfo();
                    setStorage(space);
                    setSecurityEnabled(false);
                    setBiometricsEnabledState(false);
                    setApiKey('');
                    await SecureStore.deleteItemAsync(GEMINI_KEY_STORE);
                    Alert.alert('Reset Complete', 'All WorkVault data has been deleted.');
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const handleThemeChange = (newTheme: ThemeType) => {
    setThemeSetting(newTheme);
  };

  return (
    <SafeAreaView style={[globalStyles.safeContainer, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Theme Settings */}
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>Appearance</Text>
        <View style={[styles.settingsGroup, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <View style={styles.themeOptions}>
            {(['light', 'dark', 'system'] as ThemeType[]).map((theme) => {
              const active = themeSetting === theme;
              return (
                <TouchableOpacity
                  {...({ key: theme } as any)}
                  style={[
                    styles.themeBtn,
                    active && [styles.themeBtnActive, { borderColor: colors.primary }],
                    { backgroundColor: colors.surfaceVariant },
                  ]}
                  onPress={() => handleThemeChange(theme)}
                >
                  {theme === 'light' ? (
                    <Sun size={18} color={active ? colors.primary : colors.textMuted} />
                  ) : theme === 'dark' ? (
                    <Moon size={18} color={active ? colors.primary : colors.textMuted} />
                  ) : (
                    <HardDrive size={18} color={active ? colors.primary : colors.textMuted} />
                  )}
                  <Text style={[styles.themeBtnText, { color: active ? colors.primary : colors.text }, styles.capitalize]}>
                    {theme}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Security Settings */}
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>Security Locks</Text>
        <View style={[styles.settingsGroup, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <View style={styles.settingsRow}>
            <View style={styles.rowLabelGroup}>
              <ShieldAlert size={18} color={colors.text} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>PIN Code Gate</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>Require PIN on application start</Text>
              </View>
            </View>
            <Switch
              value={securityEnabled}
              onValueChange={handleToggleSecurity}
              thumbColor={securityEnabled ? colors.primary : colors.border}
              trackColor={{ true: 'rgba(99, 102, 241, 0.4)', false: colors.surfaceVariant }}
            />
          </View>

          {securityEnabled && biometricsAvailable && (
            <>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.settingsRow}>
                <View style={styles.rowLabelGroup}>
                  <Fingerprint size={18} color={colors.text} />
                  <View style={styles.rowTexts}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>Biometrics</Text>
                    <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>Use Fingerprint / FaceID to unlock</Text>
                  </View>
                </View>
                <Switch
                  value={biometricsEnabled}
                  onValueChange={handleToggleBiometrics}
                  thumbColor={biometricsEnabled ? colors.primary : colors.border}
                  trackColor={{ true: 'rgba(99, 102, 241, 0.4)', false: colors.surfaceVariant }}
                />
              </View>
            </>
          )}
        </View>

        {/* Reminders Configuration */}
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>Daily Reminders</Text>
        <View style={[styles.settingsGroup, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <View style={styles.settingsRow}>
            <View style={styles.rowLabelGroup}>
              <Bell size={18} color={colors.text} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Daily Alert</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Schedule daily alert to write your work log
                </Text>
              </View>
            </View>
            <Switch
              value={remindersEnabled}
              onValueChange={handleToggleReminders}
              thumbColor={remindersEnabled ? colors.primary : colors.border}
              trackColor={{ true: 'rgba(99, 102, 241, 0.4)', false: colors.surfaceVariant }}
            />
          </View>

          {remindersEnabled && (
            <>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <TouchableOpacity style={styles.settingsRow} onPress={() => setTimePickerVisible(true)}>
                <View style={styles.rowLabelGroup}>
                  <HardDrive size={18} color={colors.text} />
                  <View style={styles.rowTexts}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>Reminder Time</Text>
                    <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                      Currently scheduled for {reminderTime.hour.toString().padStart(2, '0')}:{reminderTime.minute.toString().padStart(2, '0')}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* AI Key Settings */}
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>AI Configuration</Text>
        <View style={[styles.settingsGroup, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <View style={styles.aiHeader}>
            <Brain size={18} color={colors.secondary} />
            <Text style={[styles.rowTitle, { color: colors.text }]}>Google Gemini API Key</Text>
          </View>
          <Text style={[styles.aiSubtitleText, { color: colors.textMuted }]}>
            Save a Gemini API key to enable premium, auto-updating workday descriptions. Leaves logs 100% offline if blank.
          </Text>
          <View style={styles.apiInputRow}>
            <View style={[styles.inputWrapper, { borderColor: colors.border, backgroundColor: colors.surfaceVariant }]}>
              <TextInput
                style={[styles.apiKeyInput, { color: colors.text }]}
                value={apiKey}
                onChangeText={setApiKey}
                placeholder="Enter Gemini API Key"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showKey}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity onPress={() => setShowKey(!showKey)} style={styles.eyeBtn}>
                {showKey ? <EyeOff size={16} color={colors.textMuted} /> : <Eye size={16} color={colors.textMuted} />}
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[styles.saveKeyBtn, { backgroundColor: colors.primary }]}
              onPress={handleSaveApiKey}
            >
              <Text style={styles.saveKeyText}>Update</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Storage Footprints */}
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>Local Storage Footprint</Text>
        <View style={[styles.settingsGroup, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          {storage ? (
            <View style={styles.storageStats}>
              {/* Storage visual progress bar */}
              <View style={[styles.storageProgressContainer, { backgroundColor: colors.surfaceVariant }]}>
                {storage.totalSize > 0 ? (
                  <>
                    <View style={[styles.progressSegment, { width: `${(storage.photosSize / storage.totalSize) * 100}%`, backgroundColor: colors.primary }]} />
                    <View style={[styles.progressSegment, { width: `${(storage.audioSize / storage.totalSize) * 100}%`, backgroundColor: colors.secondary }]} />
                    <View style={[styles.progressSegment, { width: `${(storage.docsSize / storage.totalSize) * 100}%`, backgroundColor: colors.accent }]} />
                    <View style={[styles.progressSegment, { width: `${(storage.databaseSize / storage.totalSize) * 100}%`, backgroundColor: '#F59E0B' }]} />
                  </>
                ) : (
                  <View style={[styles.progressSegment, { width: '100%', backgroundColor: colors.border }]} />
                )}
              </View>
              <View style={styles.storageLegendRow}>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: colors.primary }]} /><Text style={[styles.legendText, { color: colors.text }]}>Photos</Text></View>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: colors.secondary }]} /><Text style={[styles.legendText, { color: colors.text }]}>Audio</Text></View>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: colors.accent }]} /><Text style={[styles.legendText, { color: colors.text }]}>Docs</Text></View>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} /><Text style={[styles.legendText, { color: colors.text }]}>Database</Text></View>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              
              <View style={styles.storageRow}>
                <Text style={[styles.storageName, { color: colors.text }]}>Photos Folder</Text>
                <Text style={[styles.storageValue, { color: colors.textMuted }]}>{formatBytes(storage.photosSize)}</Text>
              </View>
              <View style={styles.storageRow}>
                <Text style={[styles.storageName, { color: colors.text }]}>Audio Recordings</Text>
                <Text style={[styles.storageValue, { color: colors.textMuted }]}>{formatBytes(storage.audioSize)}</Text>
              </View>
              <View style={styles.storageRow}>
                <Text style={[styles.storageName, { color: colors.text }]}>Documents Folder</Text>
                <Text style={[styles.storageValue, { color: colors.textMuted }]}>{formatBytes(storage.docsSize)}</Text>
              </View>
              <View style={styles.storageRow}>
                <Text style={[styles.storageName, { color: colors.text }]}>SQLite database</Text>
                <Text style={[styles.storageValue, { color: colors.textMuted }]}>{formatBytes(storage.databaseSize)}</Text>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={[styles.storageRow, styles.storageTotalRow]}>
                <Text style={[styles.storageTotalLabel, { color: colors.text }]}>Total Footprint</Text>
                <Text style={[styles.storageTotalValue, { color: colors.primary }]}>{formatBytes(storage.totalSize)}</Text>
              </View>
            </View>
          ) : (
            <ActivityIndicator size="small" color={colors.primary} />
          )}
        </View>

        {/* Backups Management */}
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>Backup & Recovery</Text>
        <View style={[styles.settingsGroup, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <TouchableOpacity style={styles.settingsRow} onPress={handleBackup} disabled={backingUp}>
            <View style={styles.rowLabelGroup}>
              <FileArchive size={18} color={colors.text} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Export All as ZIP</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>Bundles SQLite data + media files</Text>
              </View>
            </View>
            {backingUp ? <ActivityIndicator size="small" color={colors.primary} /> : <ChevronRight size={18} color={colors.textMuted} />}
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <TouchableOpacity style={styles.settingsRow} onPress={handleRestore} disabled={restoring}>
            <View style={styles.rowLabelGroup}>
              <RefreshCw size={18} color={colors.text} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Restore from ZIP Backup</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>Uploads ZIP to replace current database</Text>
              </View>
            </View>
            {restoring ? <ActivityIndicator size="small" color={colors.primary} /> : <ChevronRight size={18} color={colors.textMuted} />}
          </TouchableOpacity>
        </View>

        {/* Trash Bin soft-delete management */}
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>Administration & Trash</Text>
        <View style={[styles.settingsGroup, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <TouchableOpacity style={styles.settingsRow} onPress={handleOpenTrash}>
            <View style={styles.rowLabelGroup}>
              <Trash2 size={18} color={colors.text} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Trash Bin</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>View soft-deleted entries and restore them</Text>
              </View>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Reset Settings */}
        <Text style={[styles.sectionTitle, { color: colors.error }]}>System Actions</Text>
        <View style={[styles.settingsGroup, { backgroundColor: colors.surfaceCard, borderColor: colors.error, borderWidth: 1 }]}>
          <TouchableOpacity style={styles.settingsRow} onPress={handleClearAll}>
            <View style={styles.rowLabelGroup}>
              <Trash2 size={18} color={colors.error} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.error }]}>Delete All Data</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>Erase database records and all local files</Text>
              </View>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={styles.bottomGap} />
      </ScrollView>

      {/* Custom Time Picker Modal */}
      <Modal visible={timePickerVisible} transparent animationType="slide">
        <View style={styles.pickerModalOverlay}>
          <View style={[styles.pickerModalContent, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.pickerModalTitle, { color: colors.text }]}>Select Reminder Time</Text>
            <ScrollView style={{ maxHeight: 240 }} contentContainerStyle={{ paddingBottom: 10 }}>
              {Array.from({ length: 24 }).map((_, h) => {
                const displayH = h.toString().padStart(2, '0') + ':00';
                return (
                  <TouchableOpacity
                    {...({ key: h } as any)}
                    style={[styles.pickerTimeRow, { borderBottomColor: colors.border }]}
                    onPress={() => handleUpdateTime(h, 0)}
                  >
                    <Text style={[styles.pickerTimeText, { color: colors.text }]}>{displayH}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity style={[styles.pickerCloseBtn, { borderColor: colors.border }]} onPress={() => setTimePickerVisible(false)}>
              <Text style={{ color: colors.textMuted, fontWeight: '700' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Trash Bin Modal list view */}
      <Modal visible={trashVisible} transparent animationType="slide">
        <View style={styles.trashModalOverlay}>
          <View style={[styles.trashModalContent, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <View style={[styles.trashHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.trashTitle, { color: colors.text }]}>🗑️ Trash Bin</Text>
              <TouchableOpacity style={styles.trashEmptyBtn} onPress={handleEmptyTrash} disabled={deletedEntriesList.length === 0}>
                <Text style={{ color: deletedEntriesList.length > 0 ? colors.error : colors.textMuted, fontWeight: '700', fontSize: 13 }}>Empty Trash</Text>
              </TouchableOpacity>
            </View>

            {deletedEntriesList.length === 0 ? (
              <View style={styles.trashEmptyState}>
                <Trash2 size={48} color={colors.textMuted} style={{ marginBottom: 12 }} />
                <Text style={{ color: colors.textMuted, fontStyle: 'italic' }}>Trash Bin is empty.</Text>
              </View>
            ) : (
              <FlatList
                data={deletedEntriesList}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: 16, gap: 12 }}
                renderItem={({ item }) => (
                  <View style={[styles.trashCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
                    <View style={styles.trashCardInfo}>
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>{item.date}</Text>
                      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }} numberOfLines={1}>
                        {item.notes || '[No notes text]'}
                      </Text>
                    </View>
                    <View style={styles.trashCardActions}>
                      <TouchableOpacity style={[styles.trashActionBtn, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]} onPress={() => handleRestoreEntry(item.id)}>
                        <ArrowUpLeft size={16} color="#10B981" />
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.trashActionBtn, { backgroundColor: 'rgba(239, 68, 68, 0.15)' }]} onPress={() => handlePurgeEntry(item.id)}>
                        <Trash size={16} color={colors.error} />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              />
            )}

            <TouchableOpacity style={[styles.trashCloseBtn, { backgroundColor: colors.surface, borderTopColor: colors.border }]} onPress={() => setTrashVisible(false)}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>Close Trash Bin</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  scrollContent: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 20,
    marginBottom: 8,
    paddingLeft: 4,
  },
  settingsGroup: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    shadowOpacity: 0.01,
    elevation: 1,
  },
  settingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  rowLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  rowTexts: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  themeOptions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  themeBtnActive: {
    borderWidth: 1.5,
  },
  themeBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  capitalize: {
    textTransform: 'capitalize',
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  aiSubtitleText: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 16,
  },
  apiInputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  apiKeyInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
  },
  eyeBtn: {
    padding: 8,
  },
  saveKeyBtn: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  saveKeyText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  storageStats: {
    gap: 10,
  },
  storageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  storageName: {
    fontSize: 13,
    fontWeight: '600',
  },
  storageValue: {
    fontSize: 13,
  },
  storageTotalRow: {
    marginTop: 4,
  },
  storageTotalLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  storageTotalValue: {
    fontSize: 15,
    fontWeight: '800',
  },
  bottomGap: {
    height: 120,
  },
  storageProgressContainer: {
    height: 10,
    borderRadius: 5,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 12,
    marginTop: 4,
  },
  progressSegment: {
    height: '100%',
  },
  storageLegendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
  },
  pickerModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  pickerModalContent: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  pickerModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 16,
    textAlign: 'center',
  },
  pickerTimeRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    alignItems: 'center',
  },
  pickerTimeText: {
    fontSize: 16,
    fontWeight: '600',
  },
  pickerCloseBtn: {
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  trashModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  trashModalContent: {
    height: '75%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  trashHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  trashTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  trashEmptyBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  trashEmptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  trashCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  trashCardInfo: {
    flex: 1,
    marginRight: 16,
  },
  trashCardActions: {
    flexDirection: 'row',
    gap: 10,
  },
  trashActionBtn: {
    padding: 10,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  trashCloseBtn: {
    paddingVertical: 16,
    borderTopWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
