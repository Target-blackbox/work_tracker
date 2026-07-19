import React, { useState, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useTheme } from '../context/ThemeContext';
import { Camera, RotateCcw, Check, X, RefreshCw } from 'lucide-react-native';

interface CustomCameraProps {
  onPhotoSaved: (uri: string) => void;
  onClose: () => void;
}

export const CustomCamera: React.FC<CustomCameraProps> = ({ onPhotoSaved, onClose }) => {
  const { colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const cameraRef = useRef<CameraView>(null);

  // Request permissions if not determined
  if (!permission) {
    return <View style={[styles.loadingContainer, { backgroundColor: colors.background }]} />;
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={[styles.permissionContainer, { backgroundColor: colors.background }]}>
        <View style={styles.permissionContent}>
          <Camera size={64} color={colors.primary} style={styles.permissionIcon} />
          <Text style={[styles.permissionTitle, { color: colors.text }]}>Camera Permission Required</Text>
          <Text style={[styles.permissionSubtitle, { color: colors.textMuted }]}>
            WorkVault needs access to your device camera to take supporting photos directly.
          </Text>
          <TouchableOpacity
            style={[styles.permissionBtn, { backgroundColor: colors.primary }]}
            onPress={requestPermission}
          >
            <Text style={styles.permissionBtnText}>Grant Permission</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={[styles.cancelBtnText, { color: colors.textMuted }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const capturePhoto = async () => {
    if (cameraRef.current) {
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.85,
          exif: false,
        });
        if (photo?.uri) {
          setPreviewUri(photo.uri);
        }
      } catch (e) {
        console.error('Failed to capture photo:', e);
      }
    }
  };

  const handleAccept = () => {
    if (previewUri) {
      onPhotoSaved(previewUri);
    }
  };

  const handleRetake = () => {
    setPreviewUri(null);
  };

  const toggleFacing = () => {
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  };

  return (
    <View style={styles.container}>
      {previewUri ? (
        // Preview State
        <View style={styles.previewContainer}>
          <Image source={{ uri: previewUri }} style={styles.previewImage} />
          
          {/* Glassmorphic overlays */}
          <View style={styles.topBar}>
            <Text style={styles.previewTitle}>Photo Preview</Text>
          </View>

          <View style={styles.bottomBar}>
            <TouchableOpacity style={[styles.actionBtn, styles.retakeBtn]} onPress={handleRetake}>
              <RotateCcw size={22} color="#FFFFFF" />
              <Text style={styles.actionBtnText}>Retake</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.actionBtn, styles.acceptBtn, { backgroundColor: colors.success }]} onPress={handleAccept}>
              <Check size={22} color="#FFFFFF" />
              <Text style={styles.actionBtnText}>Accept</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        // Viewfinder State
        <CameraView style={styles.camera} facing={facing} ref={cameraRef}>
          <SafeAreaView style={styles.cameraControlsContainer}>
            <View style={styles.cameraHeader}>
              <TouchableOpacity style={styles.roundHeaderBtn} onPress={onClose}>
                <X size={24} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.roundHeaderBtn} onPress={toggleFacing}>
                <RefreshCw size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.cameraFooter}>
              <View style={styles.shutterContainer}>
                <TouchableOpacity style={styles.shutterOuter} onPress={capturePhoto}>
                  <View style={styles.shutterInner} />
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>
        </CameraView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  permissionContent: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  permissionIcon: {
    marginBottom: 20,
  },
  permissionTitle: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 12,
  },
  permissionSubtitle: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 30,
    lineHeight: 22,
  },
  permissionBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 32,
    width: '100%',
    alignItems: 'center',
    shadowOpacity: 0.1,
    elevation: 2,
  },
  permissionBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  cancelBtn: {
    marginTop: 16,
    padding: 10,
  },
  cancelBtnText: {
    fontSize: 16,
    fontWeight: '600',
  },
  camera: {
    flex: 1,
  },
  cameraControlsContainer: {
    flex: 1,
    justifyContent: 'space-between',
  },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  roundHeaderBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  cameraFooter: {
    alignItems: 'center',
    marginBottom: 30,
  },
  shutterContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 5,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
  },
  previewContainer: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#000000',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  topBar: {
    position: 'absolute',
    top: 50,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  previewTitle: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  actionBtn: {
    flex: 0.48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 5,
  },
  retakeBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  acceptBtn: {
    // Background dynamic
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    marginLeft: 8,
  },
});
