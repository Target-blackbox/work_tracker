import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, TextInput, ActivityIndicator, Alert } from 'react-native';
import { Audio } from 'expo-av';
import { useTheme } from '../context/ThemeContext';
import { Mic, Pause, Play, Square, Save, RotateCcw, Volume2, X } from 'lucide-react-native';

interface AudioRecorderProps {
  onRecordingSaved: (uri: string, durationSec: number, fileName: string) => void;
  onClose: () => void;
}

export const AudioRecorder: React.FC<AudioRecorderProps> = ({ onRecordingSaved, onClose }) => {
  const { colors } = useTheme();
  
  // Recording State
  const [permissionResponse, requestPermission] = Audio.usePermissions();
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [duration, setDuration] = useState(0); // in seconds
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [customName, setCustomName] = useState('');
  
  // Playback State
  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  
  // Waveform Visualizer
  const [waveform, setWaveform] = useState<number[]>([10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const waveIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Set up audio mode for recording & playback
  useEffect(() => {
    Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
    });

    return () => {
      // Cleanup sound on unmount
      if (sound) {
        sound.unloadAsync();
      }
      stopTimers();
    };
  }, [sound]);

  const startTimers = () => {
    // Duration counter
    timerRef.current = setInterval(() => {
      setDuration((prev) => prev + 1);
    }, 1000);

    // Waveform oscillation animation
    waveIntervalRef.current = setInterval(() => {
      setWaveform(() =>
        Array.from({ length: 14 }, () => Math.floor(Math.random() * 40) + 10)
      );
    }, 120);
  };

  const stopTimers = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (waveIntervalRef.current) clearInterval(waveIntervalRef.current);
    timerRef.current = null;
    waveIntervalRef.current = null;
  };

  const flatlineWaveform = () => {
    setWaveform(Array.from({ length: 14 }, () => 10));
  };

  // Recording lifecycle
  const startRecording = async () => {
    try {
      if (permissionResponse?.status !== 'granted') {
        const req = await requestPermission();
        if (req.status !== 'granted') {
          Alert.alert('Microphone Access Denied', 'Please grant microphone access to record audio notes.');
          return;
        }
      }

      // Reset states
      setRecordedUri(null);
      setDuration(0);
      setIsPaused(false);

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording: newRecording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      
      setRecording(newRecording);
      setIsRecording(true);
      startTimers();
    } catch (err) {
      console.error('Failed to start recording', err);
      Alert.alert('Error', 'Failed to start audio recording.');
    }
  };

  const pauseRecording = async () => {
    if (!recording) return;
    try {
      await recording.pauseAsync();
      setIsPaused(true);
      stopTimers();
      flatlineWaveform();
    } catch (err) {
      console.error('Failed to pause recording', err);
    }
  };

  const resumeRecording = async () => {
    if (!recording) return;
    try {
      await recording.startAsync();
      setIsPaused(false);
      startTimers();
    } catch (err) {
      console.error('Failed to resume recording', err);
    }
  };

  const stopRecording = async () => {
    if (!recording) return;
    try {
      stopTimers();
      flatlineWaveform();
      setIsRecording(false);
      setIsPaused(false);

      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      setRecordedUri(uri);
      
      // Suggest default name
      setCustomName(`Voice_Note_${new Date().toLocaleDateString().replace(/\//g, '-')}_${Math.floor(Math.random() * 1000)}`);
      setRecording(null);

      // Reset audio mode to playback only so speaker output works properly
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });
    } catch (err) {
      console.error('Failed to stop recording', err);
    }
  };

  // Playback lifecycle
  const togglePlayback = async () => {
    if (!recordedUri) return;

    if (sound) {
      if (isPlaying) {
        await sound.pauseAsync();
        setIsPlaying(false);
      } else {
        await sound.playAsync();
        setIsPlaying(true);
      }
    } else {
      try {
        const { sound: newSound } = await Audio.Sound.createAsync(
          { uri: recordedUri },
          { shouldPlay: true }
        );
        setSound(newSound);
        setIsPlaying(true);

        newSound.setOnPlaybackStatusUpdate((status) => {
          if (status.isLoaded && !status.isPlaying && status.didJustFinish) {
            setIsPlaying(false);
            newSound.setPositionAsync(0);
          }
        });
      } catch (e) {
        console.error('Playback failed', e);
      }
    }
  };

  const discardRecording = async () => {
    if (sound) {
      await sound.unloadAsync();
      setSound(null);
    }
    setRecordedUri(null);
    setDuration(0);
    setIsPlaying(false);
  };

  const handleSave = () => {
    if (recordedUri && customName.trim()) {
      const extension = 'm4a';
      const cleanName = customName.trim().endsWith(`.${extension}`)
        ? customName.trim()
        : `${customName.trim()}.${extension}`;
      onRecordingSaved(recordedUri, duration, cleanName);
    }
  };

  // Format seconds to MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Audio Recorder</Text>
        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
          <X size={20} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {/* Animated Waveform */}
        <View style={styles.waveformContainer}>
          {waveform.map((height, index) => (
            <View
              key={index}
              style={[
                styles.waveBar,
                {
                  height,
                  backgroundColor: isRecording && !isPaused ? colors.primary : colors.border,
                },
              ]}
            />
          ))}
        </View>

        <Text style={[styles.timer, { color: colors.text }]}>{formatTime(duration)}</Text>
        <Text style={[styles.statusText, { color: colors.textMuted }]}>
          {isRecording
            ? isPaused
              ? 'Recording paused'
              : 'Recording in progress...'
            : recordedUri
            ? 'Preview your recording'
            : 'Ready to record'}
        </Text>

        {recordedUri && (
          <View style={styles.renameContainer}>
            <Text style={[styles.renameLabel, { color: colors.textMuted }]}>Save Recording As:</Text>
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              value={customName}
              onChangeText={setCustomName}
              placeholder="Recording Name"
              placeholderTextColor={colors.textMuted}
            />
          </View>
        )}
      </View>

      {/* Control panel */}
      <View style={[styles.controls, { borderTopColor: colors.border }]}>
        {!isRecording && !recordedUri && (
          // Initial State
          <TouchableOpacity style={[styles.micBtn, { backgroundColor: colors.primary }]} onPress={startRecording}>
            <Mic size={32} color="#FFFFFF" />
          </TouchableOpacity>
        )}

        {isRecording && (
          // Recording State
          <View style={styles.actionRow}>
            {isPaused ? (
              <TouchableOpacity style={[styles.circleBtn, { backgroundColor: colors.success }]} onPress={resumeRecording}>
                <Play size={20} color="#FFFFFF" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={[styles.circleBtn, { backgroundColor: colors.warning }]} onPress={pauseRecording}>
                <Pause size={20} color="#FFFFFF" />
              </TouchableOpacity>
            )}

            <TouchableOpacity style={[styles.stopBtn, { backgroundColor: colors.error }]} onPress={stopRecording}>
              <Square size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}

        {recordedUri && (
          // Post-Record State
          <View style={styles.saveRow}>
            <TouchableOpacity style={styles.discardBtn} onPress={discardRecording}>
              <RotateCcw size={20} color={colors.error} />
              <Text style={[styles.discardText, { color: colors.error }]}>Discard</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.playBtn, { backgroundColor: colors.primary }]}
              onPress={togglePlayback}
            >
              {isPlaying ? <Pause size={20} color="#FFFFFF" /> : <Play size={20} color="#FFFFFF" />}
              <Text style={styles.playText}>{isPlaying ? 'Pause' : 'Play'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.success }]}
              onPress={handleSave}
              disabled={!customName.trim()}
            >
              <Save size={20} color="#FFFFFF" />
              <Text style={styles.saveText}>Save</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 20,
    padding: 20,
    width: '100%',
    shadowOpacity: 0.25,
    shadowRadius: 15,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 5,
  },
  content: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 70,
    width: '100%',
    marginBottom: 15,
  },
  waveBar: {
    width: 6,
    borderRadius: 3,
    marginHorizontal: 3,
    transition: 'height 0.1s ease',
  },
  timer: {
    fontSize: 32,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
    marginBottom: 6,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 20,
  },
  renameContainer: {
    width: '100%',
    marginTop: 5,
  },
  renameLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  controls: {
    borderTopWidth: 1,
    paddingTop: 20,
    alignItems: 'center',
    marginTop: 10,
  },
  micBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOpacity: 0.2,
    elevation: 4,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  circleBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOpacity: 0.15,
    elevation: 3,
  },
  stopBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOpacity: 0.15,
    elevation: 3,
  },
  saveRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 10,
  },
  discardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    flex: 1,
    gap: 6,
  },
  discardText: {
    fontWeight: '700',
    fontSize: 14,
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    flex: 1,
    gap: 6,
  },
  playText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    flex: 1,
    gap: 6,
  },
  saveText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
