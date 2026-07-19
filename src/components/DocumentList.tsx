import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Image,
  Modal,
  TextInput,
  Alert,
  FlatList,
  Dimensions,
} from 'react-native';
import * as Sharing from 'expo-sharing';
import { Audio } from 'expo-av';
import { useTheme } from '../context/ThemeContext';
import { Attachment } from '../database/sqlite';
import { deleteFile, renameFile } from '../lib/storage';
import {
  FileText,
  Image as ImageIcon,
  Mic,
  Play,
  Pause,
  Trash2,
  Edit2,
  Share2,
  X,
  RefreshCw,
  Sparkles,
} from 'lucide-react-native';
import { ActivityIndicator } from 'react-native';

interface DocumentListProps {
  attachments: Attachment[];
  onAttachmentsChanged: (updated: Attachment[]) => void;
  allowEditing?: boolean;
  onReplaceRequested?: (attachment: Attachment) => void;
  onTranscribeRequested?: (attachment: Attachment) => void;
  onOcrRequested?: (attachment: Attachment) => void;
  transcribingId?: string | null;
  ocringId?: string | null;
}

export const DocumentList: React.FC<DocumentListProps> = ({
  attachments,
  onAttachmentsChanged,
  allowEditing = true,
  onReplaceRequested,
  onTranscribeRequested,
  onOcrRequested,
  transcribingId,
  ocringId,
}) => {
  const { colors } = useTheme();

  // Full Screen Photo View Modal
  const [activePhotoUrl, setActivePhotoUrl] = useState<string | null>(null);

  // Rename File Modal
  const [renamingAttachment, setRenamingAttachment] = useState<Attachment | null>(null);
  const [newName, setNewName] = useState('');

  // Audio Playback
  const [playingAudioUri, setPlayingAudioUri] = useState<string | null>(null);
  const [sound, setSound] = useState<Audio.Sound | null>(null);

  const handleShare = async (fileUri: string) => {
    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(fileUri);
      } else {
        Alert.alert('Error', 'Sharing is not available on this device');
      }
    } catch (e) {
      console.error('Failed to share file:', e);
    }
  };

  const handleRenameClick = (item: Attachment) => {
    setRenamingAttachment(item);
    // Strip extension for easy typing
    const dotIndex = item.fileName.lastIndexOf('.');
    const baseName = dotIndex !== -1 ? item.fileName.substring(0, dotIndex) : item.fileName;
    setNewName(baseName);
  };

  const handleSaveRename = async () => {
    if (!renamingAttachment || !newName.trim()) return;

    try {
      const dotIndex = renamingAttachment.fileName.lastIndexOf('.');
      const ext = dotIndex !== -1 ? renamingAttachment.fileName.substring(dotIndex) : '';
      const fullNewName = newName.trim() + ext;

      const newUri = await renameFile(renamingAttachment.fileUri, fullNewName, renamingAttachment.type);

      const updated = attachments.map((a) =>
        a.id === renamingAttachment.id
          ? { ...a, fileName: fullNewName, fileUri: newUri }
          : a
      );

      onAttachmentsChanged(updated);
      setRenamingAttachment(null);
    } catch (e) {
      Alert.alert('Error', 'Failed to rename file.');
    }
  };

  const handleDelete = (item: Attachment) => {
    Alert.alert(
      'Confirm Delete',
      `Are you sure you want to delete this ${item.type}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            // Stop sound if playing
            if (playingAudioUri === item.fileUri) {
              await stopAudioPlayback();
            }

            // Wipe physical file
            await deleteFile(item.fileUri);

            // Notify parent
            const updated = attachments.filter((a) => a.id !== item.id);
            onAttachmentsChanged(updated);
          },
        },
      ]
    );
  };

  // Inline Audio Playback
  const handlePlayAudio = async (uri: string) => {
    try {
      if (sound) {
        await sound.unloadAsync();
      }

      const { sound: newSound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: true }
      );
      setSound(newSound);
      setPlayingAudioUri(uri);

      newSound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && !status.isPlaying && status.didJustFinish) {
          setPlayingAudioUri(null);
        }
      });
    } catch (e) {
      Alert.alert('Playback Error', 'Failed to play audio recording.');
    }
  };

  const handlePauseAudio = async () => {
    if (sound) {
      await sound.pauseAsync();
      setPlayingAudioUri(null);
    }
  };

  const stopAudioPlayback = async () => {
    if (sound) {
      await sound.stopAsync();
      await sound.unloadAsync();
      setSound(null);
    }
    setPlayingAudioUri(null);
  };

  // Helper icons
  const getFileIcon = (type: Attachment['type']) => {
    switch (type) {
      case 'photo':
        return <ImageIcon size={22} color={colors.primary} />;
      case 'audio':
        return <Mic size={22} color={colors.secondary} />;
      case 'document':
        return <FileText size={22} color={colors.accent} />;
    }
  };

  const renderItem = ({ item }: { item: Attachment }) => {
    const isAudioPlaying = playingAudioUri === item.fileUri;

    return (
      <View style={[styles.itemCard, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
        <TouchableOpacity
          style={styles.itemInfo}
          onPress={() => {
            if (item.type === 'photo') {
              setActivePhotoUrl(item.fileUri);
            } else if (item.type === 'audio') {
              if (isAudioPlaying) {
                handlePauseAudio();
              } else {
                handlePlayAudio(item.fileUri);
              }
            } else {
              handleShare(item.fileUri);
            }
          }}
        >
          <View style={styles.iconWrapper}>{getFileIcon(item.type)}</View>
          <View style={styles.nameWrapper}>
            <Text style={[styles.fileName, { color: colors.text }]} numberOfLines={1}>
              {item.fileName}
            </Text>
            <Text style={[styles.fileMeta, { color: colors.textMuted }]}>
              {item.type.toUpperCase()}
              {item.durationSec ? ` • ${Math.floor(item.durationSec / 60)}:${(item.durationSec % 60).toString().padStart(2, '0')}` : ''}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.actions}>
          {item.type === 'audio' && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => (isAudioPlaying ? handlePauseAudio() : handlePlayAudio(item.fileUri))}
            >
              {isAudioPlaying ? (
                <Pause size={18} color={colors.text} />
              ) : (
                <Play size={18} color={colors.text} />
              )}
            </TouchableOpacity>
          )}

          {item.type === 'audio' && onTranscribeRequested && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => onTranscribeRequested(item)}
              disabled={transcribingId === item.id}
            >
              {transcribingId === item.id ? (
                <ActivityIndicator size="small" color={colors.secondary} />
              ) : (
                <Sparkles size={18} color={colors.secondary} />
              )}
            </TouchableOpacity>
          )}

          {item.type === 'photo' && onOcrRequested && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => onOcrRequested(item)}
              disabled={ocringId === item.id}
            >
              {ocringId === item.id ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Sparkles size={18} color={colors.accent} />
              )}
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.actionBtn} onPress={() => handleShare(item.fileUri)}>
            <Share2 size={18} color={colors.text} />
          </TouchableOpacity>

          {allowEditing && (
            <>
              <TouchableOpacity style={styles.actionBtn} onPress={() => handleRenameClick(item)}>
                <Edit2 size={18} color={colors.text} />
              </TouchableOpacity>

              {onReplaceRequested && (
                <TouchableOpacity style={styles.actionBtn} onPress={() => onReplaceRequested(item)}>
                  <RefreshCw size={18} color={colors.text} />
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.actionBtn} onPress={() => handleDelete(item)}>
                <Trash2 size={18} color={colors.error} />
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {attachments.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.textMuted }]}>
          No files attached. Capture some evidence.
        </Text>
      ) : (
        <FlatList
          data={attachments}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          scrollEnabled={false}
          contentContainerStyle={styles.listContainer}
        />
      )}

      {/* Fullscreen Photo Viewer */}
      <Modal visible={!!activePhotoUrl} transparent animationType="fade">
        <View style={styles.photoModalContainer}>
          <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setActivePhotoUrl(null)}>
            <X size={28} color="#FFFFFF" />
          </TouchableOpacity>
          {activePhotoUrl && (
            <Image source={{ uri: activePhotoUrl }} style={styles.fullscreenImage} />
          )}
        </View>
      </Modal>

      {/* Rename Dialog Modal */}
      <Modal visible={!!renamingAttachment} transparent animationType="slide">
        <View style={styles.renameModalOverlay}>
          <View style={[styles.renameModalContent, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.renameTitle, { color: colors.text }]}>Rename Attachment</Text>
            
            <TextInput
              style={[styles.renameInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceVariant }]}
              value={newName}
              onChangeText={setNewName}
              placeholder="Enter new file name"
              placeholderTextColor={colors.textMuted}
              autoFocus
            />

            <View style={styles.renameBtnRow}>
              <TouchableOpacity
                style={[styles.renameBtn, styles.cancelBtn, { borderColor: colors.border }]}
                onPress={() => setRenamingAttachment(null)}
              >
                <Text style={[styles.cancelBtnText, { color: colors.textMuted }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.renameBtn, styles.saveBtn, { backgroundColor: colors.primary }]}
                onPress={handleSaveRename}
                disabled={!newName.trim()}
              >
                <Text style={styles.saveBtnText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  listContainer: {
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
    fontStyle: 'italic',
    paddingVertical: 10,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  itemInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconWrapper: {
    marginRight: 12,
  },
  nameWrapper: {
    flex: 1,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '600',
  },
  fileMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    padding: 8,
    borderRadius: 8,
  },
  photoModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenImage: {
    width: '100%',
    height: '80%',
    resizeMode: 'contain',
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 50,
    right: 25,
    zIndex: 10,
    padding: 8,
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 20,
  },
  renameModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  renameModalContent: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  renameTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 16,
  },
  renameInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    marginBottom: 20,
  },
  renameBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  renameBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelBtn: {
    borderWidth: 1,
  },
  cancelBtnText: {
    fontWeight: '700',
  },
  saveBtn: {},
  saveBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
