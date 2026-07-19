import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { useTheme } from '../../src/context/ThemeContext';
import {
  getEntryById,
  saveEntry,
  deleteEntry,
  getProjects,
  getTags,
  addProject,
  addTag,
  Attachment,
  WorkEntry,
} from '../../src/database/sqlite';
import { saveFileLocally, deleteFile } from '../../src/lib/storage';
import { generateSummary, transcribeAudio, performOCR } from '../../src/lib/ai';
import { CustomCamera } from '../../src/components/CustomCamera';
import { AudioRecorder } from '../../src/components/AudioRecorder';
import { DocumentList } from '../../src/components/DocumentList';
import {
  X,
  Camera as CameraIcon,
  Mic,
  FileUp,
  MapPin,
  Save,
  Plus,
  Trash2,
  Brain,
  Share2,
} from 'lucide-react-native';
import { exportDayAsPdf } from '../../src/lib/export';

const generateId = () => Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
const GEMINI_KEY_STORE = 'workvault_gemini_api_key';

export default function EditEntryScreen() {
  const { colors, styles: globalStyles } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const entryId = params.id as string;

  // Loaded Entry
  const [originalEntry, setOriginalEntry] = useState<WorkEntry | null>(null);

  // Form Fields
  const [notes, setNotes] = useState('');
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [locationAddress, setLocationAddress] = useState<string>('');
  const [locationCoords, setLocationCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [aiSummary, setAiSummary] = useState('');

  // Dropdown Lists
  const [projectsList, setProjectsList] = useState<string[]>([]);
  const [tagsList, setTagsList] = useState<string[]>([]);

  // Replacement target state
  const [replacingAttachment, setReplacingAttachment] = useState<Attachment | null>(null);
  const [transcribingId, setTranscribingId] = useState<string | null>(null);
  const [ocringId, setOcringId] = useState<string | null>(null);

  // Modal Triggers
  const [cameraVisible, setCameraVisible] = useState(false);
  const [recorderVisible, setRecorderVisible] = useState(false);

  // Loaders
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Custom Prompt Modal State (Android support for Alert.prompt)
  const [promptVisible, setPromptVisible] = useState(false);
  const [promptType, setPromptType] = useState<'project' | 'tag'>('project');
  const [promptValue, setPromptValue] = useState('');

  useEffect(() => {
    // Load lists
    setProjectsList(getProjects());
    setTagsList(getTags());

    // Load entry
    const entry = getEntryById(entryId);
    if (entry) {
      setOriginalEntry(entry);
      setNotes(entry.notes);
      setSelectedProject(entry.project || '');
      setSelectedTags(entry.tags);
      setLocationAddress(entry.locationAddress || '');
      if (entry.locationLat !== undefined && entry.locationLng !== undefined) {
        setLocationCoords({ lat: entry.locationLat, lng: entry.locationLng });
      }
      setAttachments(entry.attachments);
      setAiSummary(entry.aiSummary || '');
    } else {
      Alert.alert('Not Found', 'Work entry not found in database.', [{ text: 'OK', onPress: () => router.back() }]);
    }
    setLoading(false);
  }, [entryId]);

  // Projects Inline Creation
  // Projects Inline Creation
  const handleCreateProject = () => {
    setPromptType('project');
    setPromptValue('');
    setPromptVisible(true);
  };

  // Tags Inline Creation
  const handleCreateTag = () => {
    setPromptType('tag');
    setPromptValue('');
    setPromptVisible(true);
  };

  const handlePromptSubmit = () => {
    const name = promptValue.trim();
    if (!name) return;

    if (promptType === 'project') {
      const added = addProject(name);
      if (added) {
        setProjectsList(getProjects());
        setSelectedProject(name);
      } else {
        Alert.alert('Duplicate', 'This project already exists.');
      }
    } else {
      const added = addTag(name);
      if (added) {
        setTagsList(getTags());
        if (!selectedTags.includes(name)) {
          setSelectedTags((prev) => [...prev, name]);
        }
      } else {
        Alert.alert('Duplicate', 'This tag already exists.');
      }
    }
    setPromptVisible(false);
    setPromptValue('');
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  // GPS Location handler
  const handleFetchLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'WorkVault needs location access to resolve GPS coordinates.');
        setLocating(false);
        return;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { latitude, longitude } = loc.coords;
      setLocationCoords({ lat: latitude, lng: longitude });

      const geo = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });

      if (geo.length > 0) {
        const place = geo[0];
        const addressParts = [
          place.name,
          place.street,
          place.city,
          place.region,
        ].filter((p) => p && p !== '');
        setLocationAddress(addressParts.join(', '));
      } else {
        setLocationAddress(`Lat: ${latitude.toFixed(4)}, Lng: ${longitude.toFixed(4)}`);
      }
    } catch (e) {
      Alert.alert('Location Error', 'Could not retrieve GPS coordinates.');
    } finally {
      setLocating(false);
    }
  };

  // Replace Attachment Trigger
  const handleReplaceRequested = (item: Attachment) => {
    setReplacingAttachment(item);
    if (item.type === 'photo') {
      setCameraVisible(true);
    } else if (item.type === 'audio') {
      setRecorderVisible(true);
    } else {
      handleReplaceDocument(item);
    }
  };

  // Document Replace Picker
  const handleReplaceDocument = async (oldItem: Attachment) => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });

      if (res.canceled || !res.assets || res.assets.length === 0) {
        setReplacingAttachment(null);
        return;
      }

      const file = res.assets[0];
      const saved = await saveFileLocally(file.uri, 'document', file.name);

      // Delete physical old file
      await deleteFile(oldItem.fileUri);

      // Swap in state
      const swapped: Attachment = {
        ...oldItem,
        fileUri: saved.fileUri,
        fileName: saved.fileName,
        mimeType: file.mimeType,
      };

      setAttachments((prev) => prev.map((a) => (a.id === oldItem.id ? swapped : a)));
      setReplacingAttachment(null);
    } catch (e) {
      Alert.alert('Error', 'Failed to replace document.');
      setReplacingAttachment(null);
    }
  };

  // Camera Capture Handler (Handles new and replacement capture)
  const handlePhotoCaptured = async (uri: string) => {
    setCameraVisible(false);
    try {
      const saved = await saveFileLocally(uri, 'photo');

      if (replacingAttachment) {
        // Delete old file
        await deleteFile(replacingAttachment.fileUri);

        const swapped: Attachment = {
          ...replacingAttachment,
          fileUri: saved.fileUri,
          fileName: saved.fileName,
        };

        setAttachments((prev) => prev.map((a) => (a.id === replacingAttachment.id ? swapped : a)));
        setReplacingAttachment(null);
      } else {
        const att: Attachment = {
          id: generateId(),
          entryId,
          type: 'photo',
          fileUri: saved.fileUri,
          fileName: saved.fileName,
        };
        setAttachments((prev) => [...prev, att]);
      }
    } catch (e) {
      Alert.alert('Save Failed', 'Could not store image locally.');
      setReplacingAttachment(null);
    }
  };

  // Audio Recorder Handler (Handles new and replacement recordings)
  const handleAudioRecorded = async (uri: string, durationSec: number, fileName: string) => {
    setRecorderVisible(false);
    try {
      const saved = await saveFileLocally(uri, 'audio', fileName);

      if (replacingAttachment) {
        // Delete old file
        await deleteFile(replacingAttachment.fileUri);

        const swapped: Attachment = {
          ...replacingAttachment,
          fileUri: saved.fileUri,
          fileName: saved.fileName,
          durationSec,
        };

        setAttachments((prev) => prev.map((a) => (a.id === replacingAttachment.id ? swapped : a)));
        setReplacingAttachment(null);
      } else {
        const att: Attachment = {
          id: generateId(),
          entryId,
          type: 'audio',
          fileUri: saved.fileUri,
          fileName: saved.fileName,
          durationSec,
        };
        setAttachments((prev) => [...prev, att]);
      }
    } catch (e) {
      Alert.alert('Save Failed', 'Could not store recording locally.');
      setReplacingAttachment(null);
    }
  };

  // New Document Picker Handler
  const handleUploadDocument = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });

      if (res.canceled || !res.assets || res.assets.length === 0) {
        setReplacingAttachment(null);
        return;
      }

      const file = res.assets[0];
      const saved = await saveFileLocally(file.uri, 'document', file.name);

      if (replacingAttachment) {
        // Delete old file
        await deleteFile(replacingAttachment.fileUri);

        const swapped: Attachment = {
          ...replacingAttachment,
          fileUri: saved.fileUri,
          fileName: saved.fileName,
          mimeType: file.mimeType,
        };

        setAttachments((prev) => prev.map((a) => (a.id === replacingAttachment.id ? swapped : a)));
        setReplacingAttachment(null);
      } else {
        const att: Attachment = {
          id: generateId(),
          entryId,
          type: 'document',
          fileUri: saved.fileUri,
          fileName: saved.fileName,
          mimeType: file.mimeType,
        };

        setAttachments((prev) => [...prev, att]);
      }
    } catch (e) {
      Alert.alert('Upload Failed', 'Could not parse document.');
      setReplacingAttachment(null);
    }
  };


  const handleTranscribeRequested = async (item: Attachment) => {
    setTranscribingId(item.id);
    try {
      const apiKey = await SecureStore.getItemAsync(GEMINI_KEY_STORE);
      if (!apiKey || apiKey.trim() === '') {
        Alert.alert('API Key Required', 'Please configure your Gemini API Key in Settings first.');
        return;
      }
      const text = await transcribeAudio(item.fileUri, item.mimeType || 'audio/m4a', apiKey);
      setNotes((prev) => prev ? `${prev}\n\n[Transcript]: ${text}` : `[Transcript]: ${text}`);
      Alert.alert('Transcription Completed', 'The transcribed text has been appended to your notes.');
    } catch (e: any) {
      Alert.alert('AI Error', e.message || 'Failed to transcribe audio.');
    } finally {
      setTranscribingId(null);
    }
  };

  const handleOcrRequested = async (item: Attachment) => {
    setOcringId(item.id);
    try {
      const apiKey = await SecureStore.getItemAsync(GEMINI_KEY_STORE);
      if (!apiKey || apiKey.trim() === '') {
        Alert.alert('API Key Required', 'Please configure your Gemini API Key in Settings first.');
        return;
      }
      const text = await performOCR(item.fileUri, item.mimeType || 'image/jpeg', apiKey);
      setNotes((prev) => prev ? `${prev}\n\n[Extracted Text]: ${text}` : `[Extracted Text]: ${text}`);
      Alert.alert('OCR Completed', 'The scanned text has been appended to your notes.');
    } catch (e: any) {
      Alert.alert('AI Error', e.message || 'Failed to perform OCR.');
    } finally {
      setOcringId(null);
    }
  };

  // Generate AI summary explicitly
  const handleGenerateSummary = async () => {
    if (!notes.trim()) {
      Alert.alert('Empty Notes', 'Type notes first to generate an AI summary.');
      return;
    }

    setSummarizing(true);
    try {
      const apiKey = await SecureStore.getItemAsync(GEMINI_KEY_STORE);
      if (!apiKey || apiKey.trim() === '') {
        Alert.alert(
          'API Key Required',
          'To generate an AI summary, please enter your Gemini API key in Settings.'
        );
        setSummarizing(false);
        return;
      }

      const summary = await generateSummary(
        notes,
        selectedProject || undefined,
        selectedTags,
        attachments,
        apiKey || undefined,
        true // throwOnError
      );
      setAiSummary(summary);
    } catch (e: any) {
      Alert.alert('AI Error', e instanceof Error ? e.message : 'Failed to generate summary.');
    } finally {
      setSummarizing(false);
    }
  };

  const handleExportPdf = async () => {
    if (!originalEntry) return;
    setExporting(true);
    try {
      await exportDayAsPdf(originalEntry.date);
    } catch (e: any) {
      Alert.alert('PDF Export Failed', e.message || 'An error occurred.');
    } finally {
      setExporting(false);
    }
  };

  const handleSave = async () => {
    const hasContent = notes.trim() !== '' || selectedProject !== '' || selectedTags.length > 0 || attachments.length > 0;
    if (!hasContent) {
      Alert.alert('Validation Error', 'Cannot save a completely empty work log.');
      return;
    }

    setSaving(true);
    try {
      // Auto-update AI summary if notes changed and summary was never updated
      let finalSummary = aiSummary;
      const notesChanged = originalEntry?.notes !== notes;
      const projectChanged = originalEntry?.project !== selectedProject;
      const tagsChanged = JSON.stringify(originalEntry?.tags) !== JSON.stringify(selectedTags);
      const attachmentsChanged = originalEntry?.attachments.length !== attachments.length;

      if (notesChanged || projectChanged || tagsChanged || attachmentsChanged) {
        let apiKey = null;
        try {
          apiKey = await SecureStore.getItemAsync(GEMINI_KEY_STORE);
        } catch (_) {}
        finalSummary = await generateSummary(
          notes,
          selectedProject || undefined,
          selectedTags,
          attachments,
          apiKey || undefined
        );
      }

      // Build updated entry
      if (originalEntry) {
        const entry: WorkEntry = {
          ...originalEntry,
          lastEdited: Date.now(),
          notes,
          project: selectedProject || undefined,
          aiSummary: finalSummary || undefined,
          locationLat: locationCoords?.lat,
          locationLng: locationCoords?.lng,
          locationAddress: locationAddress || undefined,
          tags: selectedTags,
          attachments,
        };

        saveEntry(entry);
        router.back();
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to update work entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = () => {
    Alert.alert(
      'Delete Entry',
      'Are you sure you want to permanently delete this work entry? All local evidence files will also be erased.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Log',
          style: 'destructive',
          onPress: async () => {
            // Delete physical attachment files
            for (const att of attachments) {
              await deleteFile(att.fileUri);
            }
            // Delete DB records
            deleteEntry(entryId);
            router.back();
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[globalStyles.safeContainer, styles.loading]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[globalStyles.safeContainer, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
            <X size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Edit Work Log</Text>
          <View style={styles.headerRight}>
            <TouchableOpacity onPress={handleExportPdf} disabled={exporting} style={styles.headerBtn}>
              {exporting ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Share2 size={18} color={colors.text} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {originalEntry && (
            <View style={[styles.metaCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                📅 Created Date: <Text style={{ color: colors.text, fontWeight: '600' }}>{originalEntry.date}</Text>
              </Text>
              <Text style={[styles.metaLabel, { color: colors.textMuted, marginTop: 4 }]}>
                🕒 Last Edited: <Text style={{ color: colors.text, fontWeight: '600' }}>{new Date(originalEntry.lastEdited).toLocaleString()}</Text>
              </Text>
            </View>
          )}

          {/* Project Picker Grid */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.primary }]}>Project</Text>
            <TouchableOpacity onPress={handleCreateProject} style={styles.smallAddBtn}>
              <Plus size={14} color={colors.primary} />
              <Text style={[styles.smallAddText, { color: colors.primary }]}>New</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.projectPillsRow}>
            {projectsList.map((proj) => {
              const active = selectedProject === proj;
              return (
                <TouchableOpacity
                  {...({ key: proj } as any)}
                  style={[
                    styles.projectPill,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceCard,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setSelectedProject(active ? '' : proj)}
                >
                  <Text style={[styles.pillText, { color: active ? '#FFFFFF' : colors.text }]}>{proj}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Tags Selection Grid */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.primary }]}>Tags</Text>
            <TouchableOpacity onPress={handleCreateTag} style={styles.smallAddBtn}>
              <Plus size={14} color={colors.primary} />
              <Text style={[styles.smallAddText, { color: colors.primary }]}>New</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.tagPillsRow}>
            {tagsList.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <TouchableOpacity
                  {...({ key: tag } as any)}
                  style={[
                    styles.tagPill,
                    {
                      backgroundColor: active ? colors.secondary : colors.surfaceCard,
                      borderColor: active ? colors.secondary : colors.border,
                    },
                  ]}
                  onPress={() => toggleTag(tag)}
                >
                  <Text style={[styles.pillText, { color: active ? '#FFFFFF' : colors.text }]}>{tag}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Notes Large Text Input */}
          <Text style={[styles.sectionTitle, { color: colors.primary, marginTop: 20 }]}>Activity Notes</Text>
          <TextInput
            style={[
              styles.notesInput,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: colors.surfaceCard,
              },
            ]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Edit activity notes..."
            placeholderTextColor={colors.textMuted}
            multiline
            textAlignVertical="top"
          />

          {/* Geotag GPS */}
          <View style={styles.locationRow}>
            <TouchableOpacity
              style={[styles.locationBtn, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}
              onPress={handleFetchLocation}
              disabled={locating}
            >
              <MapPin size={18} color={locating ? colors.textMuted : colors.primary} />
              <Text style={[styles.locationBtnText, { color: colors.text }]}>
                {locating ? 'Locating...' : locationAddress ? 'Update GPS Geotag' : 'Attach GPS Location'}
              </Text>
            </TouchableOpacity>
          </View>

          {locationAddress !== '' && (
            <View style={[styles.addressBox, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
              <Text style={[styles.addressText, { color: colors.text }]} numberOfLines={2}>
                📍 {locationAddress}
              </Text>
              <TouchableOpacity onPress={() => setLocationAddress('')}>
                <X size={16} color={colors.error} />
              </TouchableOpacity>
            </View>
          )}

          {/* Evidence Attachments Panel */}
          <Text style={[styles.sectionTitle, { color: colors.primary, marginTop: 20 }]}>Evidence Attachments</Text>
          
          <View style={styles.attachmentBar}>
            <TouchableOpacity
              style={[styles.attachmentTrigger, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}
              onPress={() => {
                setReplacingAttachment(null);
                setCameraVisible(true);
              }}
            >
              <CameraIcon size={20} color={colors.primary} />
              <Text style={[styles.attachmentTriggerText, { color: colors.text }]}>Camera</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.attachmentTrigger, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}
              onPress={() => {
                setReplacingAttachment(null);
                setRecorderVisible(true);
              }}
            >
              <Mic size={20} color={colors.secondary} />
              <Text style={[styles.attachmentTriggerText, { color: colors.text }]}>Audio</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.attachmentTrigger, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}
              onPress={handleUploadDocument}
            >
              <FileUp size={20} color={colors.accent} />
              <Text style={[styles.attachmentTriggerText, { color: colors.text }]}>Document</Text>
            </TouchableOpacity>
          </View>

          {/* Attachments List */}
          <View style={styles.attachmentsListWrapper}>
            <DocumentList
              attachments={attachments}
              onAttachmentsChanged={setAttachments}
              allowEditing={true}
              onReplaceRequested={handleReplaceRequested}
              onTranscribeRequested={handleTranscribeRequested}
              onOcrRequested={handleOcrRequested}
              transcribingId={transcribingId}
              ocringId={ocringId}
            />
          </View>

          {/* AI Summary Box */}
          <View style={[styles.aiSection, { borderTopColor: colors.border }]}>
            <View style={styles.aiHeader}>
              <View style={styles.aiHeaderLeft}>
                <Brain size={18} color={colors.secondary} />
                <Text style={[styles.aiTitle, { color: colors.text }]}>AI Summary Preview</Text>
              </View>
              <TouchableOpacity
                style={[styles.aiRegenBtn, { backgroundColor: colors.surfaceVariant }]}
                onPress={handleGenerateSummary}
                disabled={summarizing || notes.trim() === ''}
              >
                {summarizing ? (
                  <ActivityIndicator size="small" color={colors.secondary} />
                ) : (
                  <Text style={[styles.aiRegenText, { color: colors.secondary }]}>Regenerate</Text>
                )}
              </TouchableOpacity>
            </View>

            {aiSummary !== '' ? (
              <View style={[styles.aiBody, { backgroundColor: colors.surfaceVariant, borderLeftColor: colors.secondary }]}>
                <Text style={[styles.aiBodyText, { color: colors.textMuted }]}>{aiSummary}</Text>
              </View>
            ) : (
              <Text style={[styles.aiPlaceholder, { color: colors.textMuted }]}>
                No summary generated yet. Tap "Regenerate".
              </Text>
            )}
          </View>

          {/* Delete Button */}
          <TouchableOpacity
            style={[styles.deleteBtn, { borderColor: colors.error, backgroundColor: 'rgba(239, 68, 68, 0.05)' }]}
            onPress={handleDeleteEntry}
          >
            <Trash2 size={18} color={colors.error} />
            <Text style={[styles.deleteBtnText, { color: colors.error }]}>Delete This Entry</Text>
          </TouchableOpacity>

          <View style={styles.bottomSpace} />
        </ScrollView>

        {/* Sticky Bottom Actions */}
        <View style={[styles.stickyBottomBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <TouchableOpacity
            style={[
              styles.primarySaveBtn,
              {
                backgroundColor: (!notes.trim() && !selectedProject && selectedTags.length === 0 && attachments.length === 0) ? 'transparent' : colors.primary,
                borderColor: (!notes.trim() && !selectedProject && selectedTags.length === 0 && attachments.length === 0) ? colors.border : colors.primary,
              },
            ]}
            onPress={handleSave}
            disabled={saving || (!notes.trim() && !selectedProject && selectedTags.length === 0 && attachments.length === 0)}
          >
            {saving ? (
              <ActivityIndicator size="small" color={(!notes.trim() && !selectedProject && selectedTags.length === 0 && attachments.length === 0) ? colors.textMuted : '#FFFFFF'} />
            ) : (
              <>
                <Save size={18} color={(!notes.trim() && !selectedProject && selectedTags.length === 0 && attachments.length === 0) ? colors.textMuted : '#FFFFFF'} />
                <Text style={[styles.primarySaveText, { color: (!notes.trim() && !selectedProject && selectedTags.length === 0 && attachments.length === 0) ? colors.textMuted : '#FFFFFF' }]}>
                  Save Changes
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Fullscreen Camera Modal */}
        <Modal visible={cameraVisible} animationType="slide" transparent={false}>
          <CustomCamera onPhotoSaved={handlePhotoCaptured} onClose={() => setCameraVisible(false)} />
        </Modal>

        {/* Audio Recorder Bottom Sheet Overlay */}
        <Modal visible={recorderVisible} animationType="slide" transparent={true}>
          <View style={styles.modalOverlay}>
            <AudioRecorder
              onRecordingSaved={handleAudioRecorded}
              onClose={() => setRecorderVisible(false)}
            />
          </View>
        </Modal>
        {/* Custom Prompt Modal for Project / Tag Creation (Android support) */}
        <Modal visible={promptVisible} transparent animationType="fade">
          <View style={styles.promptOverlay}>
            <View style={[styles.promptCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
              <Text style={[styles.promptTitle, { color: colors.text }]}>
                New {promptType === 'project' ? 'Project' : 'Tag'}
              </Text>
              <Text style={[styles.promptSubtitle, { color: colors.textMuted }]}>
                Enter a name for the new {promptType}:
              </Text>
              <TextInput
                style={[styles.promptInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceVariant }]}
                value={promptValue}
                onChangeText={setPromptValue}
                placeholder={`Name your ${promptType}...`}
                placeholderTextColor={colors.textMuted}
                autoFocus
              />
              <View style={styles.promptActions}>
                <TouchableOpacity
                  style={[styles.promptBtn, styles.promptCancelBtn]}
                  onPress={() => {
                    setPromptVisible(false);
                    setPromptValue('');
                  }}
                >
                  <Text style={[styles.promptBtnText, { color: colors.textMuted }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.promptBtn, styles.promptSubmitBtn, { backgroundColor: colors.primary }]}
                  onPress={handlePromptSubmit}
                >
                  <Text style={[styles.promptBtnText, { color: '#FFFFFF' }]}>Create</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loading: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  closeBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  headerRight: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'center',
  },
  headerBtn: {
    padding: 4,
  },
  scrollContent: {
    padding: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  smallAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  smallAddText: {
    fontSize: 11,
    fontWeight: '700',
  },
  projectPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  projectPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  tagPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  tagPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  notesInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    height: 150,
    fontSize: 15,
    lineHeight: 20,
  },
  locationRow: {
    marginTop: 12,
  },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  locationBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  addressBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 10,
    gap: 10,
  },
  addressText: {
    fontSize: 12,
    flex: 1,
  },
  attachmentBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  attachmentTrigger: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  attachmentTriggerText: {
    fontSize: 13,
    fontWeight: '700',
  },
  attachmentsListWrapper: {
    marginVertical: 10,
  },
  aiSection: {
    borderTopWidth: 1,
    marginTop: 25,
    paddingTop: 18,
  },
  aiHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  aiHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aiTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  aiRegenBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  aiRegenText: {
    fontSize: 12,
    fontWeight: '700',
  },
  aiBody: {
    borderRadius: 10,
    padding: 12,
    borderLeftWidth: 3,
  },
  aiBodyText: {
    fontSize: 13,
    lineHeight: 18,
    fontStyle: 'italic',
  },
  aiPlaceholder: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 35,
  },
  deleteBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  bottomSpace: {
    height: 80,
  },
  stickyBottomBar: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  primarySaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
    width: '100%',
    borderWidth: 1,
  },
  primarySaveText: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  promptOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  promptCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  promptTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
  },
  promptSubtitle: {
    fontSize: 14,
    marginBottom: 16,
  },
  promptInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 20,
  },
  promptActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  promptBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  promptCancelBtn: {
    backgroundColor: 'transparent',
  },
  promptSubmitBtn: {
  },
  promptBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  metaCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 20,
    width: '100%',
  },
  metaLabel: {
    fontSize: 13,
  },
});
