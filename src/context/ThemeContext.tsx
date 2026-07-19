import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeType = 'light' | 'dark' | 'system';

interface ThemeContextProps {
  theme: 'light' | 'dark';
  themeSetting: ThemeType;
  setThemeSetting: (theme: ThemeType) => void;
  colors: typeof DarkColors;
  styles: ReturnType<typeof createGlobalStyles>;
}

const LightColors = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceCard: '#FFFFFF',
  surfaceVariant: '#F1F5F9',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#64748B',
  primary: '#6366F1', // Indigo
  primaryDark: '#4F46E5',
  secondary: '#8B5CF6', // Violet
  accent: '#06B6D4', // Cyan
  error: '#EF4444',
  success: '#10B981',
  warning: '#F59E0B',
  cardShadow: 'rgba(15, 23, 42, 0.05)',
  gradientStart: '#6366F1',
  gradientEnd: '#8B5CF6',
  overlay: 'rgba(15, 23, 42, 0.4)',
};

const DarkColors = {
  background: '#0B0E14',
  surface: '#121721',
  surfaceCard: '#161E2D',
  surfaceVariant: '#1D273A',
  border: '#243048',
  text: '#F8FAFC',
  textMuted: '#94A3B8',
  primary: '#818CF8', // Indigo
  primaryDark: '#6366F1',
  secondary: '#A78BFA', // Violet
  accent: '#22D3EE', // Cyan
  error: '#F87171',
  success: '#34D399',
  warning: '#FBBF24',
  cardShadow: 'rgba(0, 0, 0, 0.5)',
  gradientStart: '#818CF8',
  gradientEnd: '#A78BFA',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

const ThemeContext = createContext<ThemeContextProps | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemColorScheme = useColorScheme();
  const [themeSetting, setThemeSettingState] = useState<ThemeType>('system');
  const [activeTheme, setActiveTheme] = useState<'light' | 'dark'>('dark');

  useEffect(() => {
    // Load theme from storage on start
    AsyncStorage.getItem('workvault_theme_setting').then((saved) => {
      if (saved) {
        setThemeSettingState(saved as ThemeType);
      }
    });
  }, []);

  useEffect(() => {
    if (themeSetting === 'system') {
      setActiveTheme(systemColorScheme === 'light' ? 'light' : 'dark');
    } else {
      setActiveTheme(themeSetting);
    }
  }, [themeSetting, systemColorScheme]);

  const setThemeSetting = async (setting: ThemeType) => {
    setThemeSettingState(setting);
    await AsyncStorage.setItem('workvault_theme_setting', setting);
  };

  const colors = activeTheme === 'light' ? LightColors : DarkColors;
  const styles = createGlobalStyles(colors);

  return (
    <ThemeContext.Provider value={{ theme: activeTheme, themeSetting, setThemeSetting, colors, styles }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

const createGlobalStyles = (colors: typeof DarkColors) => {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    safeContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 15,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
    },
    card: {
      backgroundColor: colors.surfaceCard,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 10,
      elevation: 3,
    },
    input: {
      backgroundColor: colors.surfaceVariant,
      color: colors.text,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      fontSize: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    inputLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textMuted,
      marginBottom: 8,
      marginTop: 12,
    },
    btnPrimary: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 14,
      paddingHorizontal: 24,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
    },
    btnPrimaryText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '600',
    },
    btnSecondary: {
      backgroundColor: colors.surfaceVariant,
      borderRadius: 12,
      paddingVertical: 14,
      paddingHorizontal: 24,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    btnSecondaryText: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '600',
    },
    title: {
      fontSize: 24,
      fontWeight: '800',
      color: colors.text,
    },
    subtitle: {
      fontSize: 16,
      color: colors.textMuted,
    },
  });
};
