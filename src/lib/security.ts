import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const PIN_KEY = 'workvault_pin_code';
const SECURITY_ENABLED_KEY = 'workvault_security_enabled';
const BIOMETRIC_ENABLED_KEY = 'workvault_biometric_enabled';

/**
 * Check if the device has biometric hardware and if it's enrolled
 */
export const checkBiometricsAvailable = async (): Promise<{
  hasHardware: boolean;
  isEnrolled: boolean;
}> => {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return { hasHardware, isEnrolled };
  } catch (e) {
    return { hasHardware: false, isEnrolled: false };
  }
};

/**
 * Trigger biometric authentication
 */
export const authenticateBiometrics = async (promptMessage = 'Unlock WorkVault'): Promise<boolean> => {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use PIN',
      disableDeviceFallback: false,
    });
    return result.success;
  } catch (e) {
    return false;
  }
};

/**
 * Securely set a lock PIN
 */
export const setPinLock = async (pin: string): Promise<void> => {
  if (pin.length !== 4 && pin.length !== 6) {
    throw new Error('PIN must be 4 or 6 digits');
  }
  await SecureStore.setItemAsync(PIN_KEY, pin);
  await SecureStore.setItemAsync(SECURITY_ENABLED_KEY, 'true');
};

/**
 * Check if PIN matches stored PIN
 */
export const verifyPinLock = async (pin: string): Promise<boolean> => {
  try {
    const storedPin = await SecureStore.getItemAsync(PIN_KEY);
    return storedPin === pin;
  } catch (e) {
    return false;
  }
};

/**
 * Completely remove security gate
 */
export const disableSecurity = async (): Promise<void> => {
  await SecureStore.deleteItemAsync(PIN_KEY);
  await SecureStore.setItemAsync(SECURITY_ENABLED_KEY, 'false');
  await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'false');
};

/**
 * Check if security is enabled
 */
export const isSecurityEnabled = async (): Promise<boolean> => {
  const enabled = await SecureStore.getItemAsync(SECURITY_ENABLED_KEY);
  return enabled === 'true';
};

/**
 * Toggle biometric support state
 */
export const setBiometricEnabled = async (enabled: boolean): Promise<void> => {
  await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, enabled ? 'true' : 'false');
};

/**
 * Check if biometrics option is enabled
 */
export const isBiometricEnabled = async (): Promise<boolean> => {
  const enabled = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
  return enabled === 'true';
};

// Session unlock state
let sessionUnlocked = false;

export const setSessionUnlocked = (unlocked: boolean) => {
  sessionUnlocked = unlocked;
};

export const isSessionUnlocked = (): boolean => {
  return sessionUnlocked;
};
