import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme } from '../src/context/ThemeContext';
import {
  authenticateBiometrics,
  verifyPinLock,
  setPinLock,
  isBiometricEnabled,
  checkBiometricsAvailable,
  setSessionUnlocked,
} from '../src/lib/security';
import { Shield, Delete, Fingerprint, Lock } from 'lucide-react-native';

export default function SecurityScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();

  // Mode can be 'unlock' (app startup) or 'setup' (configuring lock in settings)
  const mode = (params.mode as 'unlock' | 'setup') || 'unlock';

  const [pin, setPin] = useState('');
  const [setupStep, setSetupStep] = useState(1); // 1 = Enter PIN, 2 = Confirm PIN
  const [firstPin, setFirstPin] = useState('');
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(false);

  const pinLength = 4; // Use 4-digit PIN for simplicity & user-friendliness

  useEffect(() => {
    // Check security configs
    const initSecurity = async () => {
      const bio = await isBiometricEnabled();
      setBioEnabled(bio);

      const av = await checkBiometricsAvailable();
      setBiometricsAvailable(av.hasHardware && av.isEnrolled);

      // Auto-trigger biometrics on unlock mode
      if (mode === 'unlock' && bio) {
        handleBiometrics();
      }
    };
    initSecurity();
  }, [mode]);

  const handleBiometrics = async () => {
    const success = await authenticateBiometrics('Unlock WorkVault');
    if (success) {
      setSessionUnlocked(true);
      router.replace('/(tabs)');
    }
  };

  const handleKeyPress = (num: string) => {
    if (pin.length < pinLength) {
      const newPin = pin + num;
      setPin(newPin);

      // Trigger verification when PIN is fully entered
      if (newPin.length === pinLength) {
        // Run after UI update completes
        setTimeout(() => handlePinComplete(newPin), 150);
      }
    }
  };

  const handleDelete = () => {
    setPin((prev) => prev.slice(0, -1));
  };

  const handlePinComplete = async (enteredPin: string) => {
    if (mode === 'unlock') {
      const matches = await verifyPinLock(enteredPin);
      if (matches) {
        setSessionUnlocked(true);
        router.replace('/(tabs)');
      } else {
        Alert.alert('Incorrect PIN', 'Please try again.', [{ text: 'OK' }]);
        setPin('');
      }
    } else if (mode === 'setup') {
      if (setupStep === 1) {
        setFirstPin(enteredPin);
        setSetupStep(2);
        setPin('');
      } else if (setupStep === 2) {
        if (enteredPin === firstPin) {
          try {
            await setPinLock(enteredPin);
            Alert.alert('Lock Configured', 'WorkVault is now secured with your PIN.', [
              {
                text: 'OK',
                onPress: () => router.back(),
              },
            ]);
          } catch (e) {
            Alert.alert('Error', 'Failed to save security configuration.');
            setPin('');
          }
        } else {
          Alert.alert('PIN Mismatch', 'PIN codes do not match. Restarting setup.', [
            {
              text: 'OK',
              onPress: () => {
                setSetupStep(1);
                setFirstPin('');
                setPin('');
              },
            },
          ]);
        }
      }
    }
  };

  const renderKey = (val: string) => (
    <TouchableOpacity
      {...({ key: val } as any)}
      style={[styles.keypadBtn, { backgroundColor: colors.surfaceVariant }]}
      onPress={() => handleKeyPress(val)}
    >
      <Text style={[styles.keypadText, { color: colors.text }]}>{val}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Shield size={48} color={colors.primary} />
        <Text style={[styles.title, { color: colors.text }]}>
          {mode === 'setup'
            ? setupStep === 1
              ? 'Create Lock PIN'
              : 'Confirm Lock PIN'
            : 'Enter PIN to Unlock'}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          {mode === 'setup'
            ? setupStep === 1
              ? 'Choose a 4-digit code to secure WorkVault.'
              : 'Re-enter your 4-digit code to verify.'
            : 'Access is restricted. Please unlock.'}
        </Text>
      </View>

      {/* Dots Indicator */}
      <View style={styles.dotsContainer}>
        {Array.from({ length: pinLength }).map((_, i) => (
          <View
            {...({ key: i } as any)}
            style={[
              styles.dot,
              {
                borderColor: colors.primary,
                backgroundColor: i < pin.length ? colors.primary : 'transparent',
              },
            ]}
          />
        ))}
      </View>

      {/* Keypad */}
      <View style={styles.keypadGrid}>
        <View style={styles.keypadRow}>
          {['1', '2', '3'].map(renderKey)}
        </View>
        <View style={styles.keypadRow}>
          {['4', '5', '6'].map(renderKey)}
        </View>
        <View style={styles.keypadRow}>
          {['7', '8', '9'].map(renderKey)}
        </View>
        <View style={styles.keypadRow}>
          {/* Left Button: Biometrics or Empty */}
          {mode === 'unlock' && biometricsAvailable && bioEnabled ? (
            <TouchableOpacity
              style={[styles.keypadBtn, styles.specialBtn, { backgroundColor: 'transparent' }]}
              onPress={handleBiometrics}
            >
              <Fingerprint size={28} color={colors.primary} />
            </TouchableOpacity>
          ) : (
            <View style={[styles.keypadBtn, styles.specialBtn]} />
          )}

          {renderKey('0')}

          {/* Right Button: Delete */}
          <TouchableOpacity
            style={[styles.keypadBtn, styles.specialBtn, { backgroundColor: 'transparent' }]}
            onPress={handleDelete}
            disabled={pin.length === 0}
          >
            <Delete size={24} color={pin.length > 0 ? colors.text : colors.textMuted} />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 40,
  },
  header: {
    alignItems: 'center',
    marginTop: 40,
    paddingHorizontal: 30,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 20,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 20,
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginVertical: 40,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  keypadGrid: {
    width: '100%',
    paddingHorizontal: 40,
    marginBottom: 20,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 16,
  },
  keypadBtn: {
    flex: 1,
    aspectRatio: 1.2,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  specialBtn: {
    backgroundColor: 'transparent',
  },
  keypadText: {
    fontSize: 24,
    fontWeight: '700',
  },
});
