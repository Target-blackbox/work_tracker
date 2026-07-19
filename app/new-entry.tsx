import React, { useState, useEffect, useRef } from 'react';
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
import { useTheme } from '../src/context/ThemeContext';
import {
  saveEntry,
  saveDraft,
  getDraft,
  deleteDraft,
  getProjects,
  getTags,
  addProject,
  addTag,
  Attachment,
  WorkEntry,
} from '../src/database/sqlite';
import { saveFileLocally, deleteFile } from '../src/lib/storage';
import { generateSummary, transcribeAudio, performOCR } from '../src/lib/ai';
import { CustomCamera } from '../src/components/CustomCamera';
import { AudioRecorder } from '../src/components/AudioRecorder';
import { DocumentList } from '../src/components/DocumentList';
import {
  X,
  Camera as CameraIcon,
  Mic,
  FileUp,
  MapPin,
  Save,
  Plus,
  FolderPlus,
  Tag,
  Brain,
} from 'lucide-react-native';

const generateId = () => Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
const GEMINI_KEY_STORE = 'workvault_gemini_api_key';

export default function NewEntryScreen() {
  const { colors, styles: globalStyles } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();

  // Route Date (if coming from calendar)
  const initialDate = (params.initialDate as string) || new Date().toISOString().split('T')[0];

  // Entry ID & Timestamps
  const [entryId] = useState(generateId());
  const [timestamp] = useState(Date.now());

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

  // Modal Triggers
  const [cameraVisible, setCameraVisible] = useState(false);
  const [recorderVisible, setRecorderVisible] = useState(false);

  // Loaders
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summarizing, setSummarizing] = useState(false);

  // Replaced / Transcription / OCR States
  const [replacingAttachmentId, setReplacingAttachmentId] = useState<string | null>(null);
  const [transcribingId, setTranscribingId] = useState<string | null>(null);
  const [ocringId, setOcringId] = useState<string | null>(null);

  // Custom Prompt Modal State (Android support for Alert.prompt)
  const [promptVisible, setPromptVisible] = useState(false);
  const [promptType, setPromptType] = useState<'project' | 'tag'>('project');
  const [promptValue, setPromptValue] = useState('');

  const autoSaveInterval = useRef<NodeJS.Timeout | null>(null);

  // Sync refs to hold the latest form values for interval auto-saves
  const notesRef = useRef(notes);
  const projectRef = useRef(selectedProject);
  const tagsRef = useRef(selectedTags);
  const attachmentsRef = useRef(attachments);

  useEffect(() => {
    notesRef.current = notes;
    projectRef.current = selectedProject;
    tagsRef.current = selectedTags;
    attachmentsRef.current = attachments;
  }, [notes, selectedProject, selectedTags, attachments]);

  useEffect(() => {
    // 1. Load initial project/tag lists
    setProjectsList(getProjects());
    setTagsList(getTags());

    // 2. Load draft if exists (runs only once on mount)
    const draft = getDraft('new_entry_draft');
    if (draft) {
      if (draft.notes) setNotes(draft.notes);
      if (draft.project) setSelectedProject(draft.project);
      if (draft.tags) setSelectedTags(draft.tags);
      if (draft.attachments) setAttachments(draft.attachments);
    }

    // 3. Start auto-save draft listener
    autoSaveInterval.current = setInterval(() => {
      handleAutoSaveDraft();
    }, 8000);

    return () => {
      if (autoSaveInterval.current) clearInterval(autoSaveInterval.current);
    };
  }, []);

  const handleAutoSaveDraft = () => {
    const currentNotes = notesRef.current;
    const currentProject = projectRef.current;
    const currentTags = tagsRef.current;
    const currentAttachments = attachmentsRef.current;

    if (currentNotes.trim() || currentProject || currentTags.length > 0 || currentAttachments.length > 0) {
      saveDraft({
        entryId: 'new_entry_draft',
        notes: currentNotes,
        project: currentProject || undefined,
        tags: currentTags,
        attachments: currentAttachments,
        lastEdited: Date.now(),
      });
    }
  };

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

      // Reverse geocode to get address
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
      Alert.alert('Location Error', 'Could not retrieve GPS coordinates. Make sure location is turned on.');
    } finally {
      setLocating(false);
    }
  };

  // Camera Capture Handler
  const handlePhotoCaptured = async (uri: string) => {
    setCameraVisible(false);
    try {
      const saved = await saveFileLocally(uri, 'photo');
      if (replacingAttachmentId) {
        const old = attachments.find((a) => a.id === replacingAttachmentId);
        if (old) {
          try { await deleteFile(old.fileUri); } catch (_) {}
        }
        setAttachments((prev) =>
          prev.map((a) =>
            a.id === replacingAttachmentId
              ? { ...a, fileUri: saved.fileUri, fileName: saved.fileName, mimeType: 'image/jpeg' }
              : a
          )
        );
        setReplacingAttachmentId(null);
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
    }
  };

  // Audio Recorder Handler
  const handleAudioRecorded = async (uri: string, durationSec: number, fileName: string) => {
    setRecorderVisible(false);
    try {
      const saved = await saveFileLocally(uri, 'audio', fileName);
      if (replacingAttachmentId) {
        const old = attachments.find((a) => a.id === replacingAttachmentId);
        if (old) {
          try { await deleteFile(old.fileUri); } catch (_) {}
        }
        setAttachments((prev) =>
          prev.map((a) =>
            a.id === replacingAttachmentId
              ? { ...a, fileUri: saved.fileUri, fileName: saved.fileName, mimeType: 'audio/m4a', durationSec }
              : a
          )
        );
        setReplacingAttachmentId(null);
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
    }
  };

  // Document Picker Handler
  const handleUploadDocument = async (overrideId?: string | null) => {
    const activeReplaceId = overrideId || replacingAttachmentId;
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });

      if (res.canceled || !res.assets || res.assets.length === 0) {
        if (activeReplaceId) setReplacingAttachmentId(null);
        return;
      }

      const file = res.assets[0];
      const saved = await saveFileLocally(file.uri, 'document', file.name);

      if (activeReplaceId) {
        const old = attachments.find((a) => a.id === activeReplaceId);
        if (old) {
          try { await deleteFile(old.fileUri); } catch (_) {}
        }
        setAttachments((prev) =>
          prev.map((a) =>
            a.id === activeReplaceId
              ? { ...a, fileUri: saved.fileUri, fileName: saved.fileName, mimeType: file.mimeType }
              : a
          )
        );
        setReplacingAttachmentId(null);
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
      Alert.alert('Upload Failed', 'An error occurred during document selection.');
      if (activeReplaceId) setReplacingAttachmentId(null);
    }
  };

  const handleReplaceRequested = (item: Attachment) => {
    setReplacingAttachmentId(item.id);
    if (item.type === 'photo') {
      setCameraVisible(true);
    } else if (item.type === 'audio') {
      setRecorderVisible(true);
    } else {
      handleUploadDocument(item.id);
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

  const handleSave = async () => {
    const hasContent = notes.trim() !== '' || selectedProject !== '' || selectedTags.length > 0 || attachments.length > 0;
    if (!hasContent) {
      Alert.alert('Validation Error', 'Cannot save a completely empty work log.');
      return;
    }

    setSaving(true);
    try {
      // 1. Auto-generate AI summary if empty
      let finalSummary = aiSummary;
      if (!finalSummary) {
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

      // 2. Build WorkEntry object
      const entry: WorkEntry = {
        id: entryId,
        date: initialDate,
        timestamp,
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

      // 3. Save to database
      saveEntry(entry);

      // 4. Delete auto-save draft
      deleteDraft('new_entry_draft');

      // 5. Navigate back
      router.back();
    } catch (e) {
      Alert.alert('Error', 'Failed to save entry to database.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (notes.trim() || selectedProject || selectedTags.length > 0 || attachments.length > 0) {
      Alert.alert(
        'Discard Entry',
        'Would you like to keep this draft to resume editing later?',
        [
          {
            text: 'Discard Draft',
            style: 'destructive',
            onPress: async () => {
              // Delete local files
              for (const att of attachments) {
                try {
                  await deleteFile(att.fileUri);
                } catch (_) {}
              }
              deleteDraft('new_entry_draft');
              router.back();
            },
          },
          {
            text: 'Save Draft',
            onPress: () => {
              handleAutoSaveDraft();
              router.back();
            },
          },
          { text: 'Keep Editing', style: 'cancel' },
        ]
      );
    } else {
      router.back();
    }
  };

  return (
    <SafeAreaView style={[globalStyles.safeContainer, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={handleCancel} style={styles.closeBtn}>
            <X size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>New Work Log</Text>
          <View style={{ width: 22 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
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
            {projectsList.length === 0 && (
              <Text style={[styles.emptyLabel, { color: colors.textMuted }]}>
                No projects. Tap "New" to create one.
              </Text>
            )}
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
            {tagsList.length === 0 && (
              <Text style={[styles.emptyLabel, { color: colors.textMuted }]}>
                No tags. Tap "New" to create one.
              </Text>
            )}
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
            placeholder="Document what you completed, issues faced, overtime logged, or client calls made..."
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
              onPress={() => setCameraVisible(true)}
            >
              <CameraIcon size={20} color={colors.primary} />
              <Text style={[styles.attachmentTriggerText, { color: colors.text }]}>Camera</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.attachmentTrigger, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}
              onPress={() => setRecorderVisible(true)}
            >
              <Mic size={20} color={colors.secondary} />
              <Text style={[styles.attachmentTriggerText, { color: colors.text }]}>Audio</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.attachmentTrigger, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}
              onPress={() => handleUploadDocument()}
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
                  <Text style={[styles.aiRegenText, { color: colors.secondary }]}>Generate</Text>
                )}
              </TouchableOpacity>
            </View>

            {aiSummary !== '' ? (
              <View style={[styles.aiBody, { backgroundColor: colors.surfaceVariant, borderLeftColor: colors.secondary }]}>
                <Text style={[styles.aiBodyText, { color: colors.textMuted }]}>{aiSummary}</Text>
              </View>
            ) : (
              <Text style={[styles.aiPlaceholder, { color: colors.textMuted }]}>
                Summary will be generated automatically on save, or tap "Generate" to preview.
              </Text>
            )}
          </View>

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
                  Save Work Log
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
  saveBtn: {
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
  emptyLabel: {
    fontSize: 12,
    fontStyle: 'italic',
    paddingVertical: 4,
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
});
