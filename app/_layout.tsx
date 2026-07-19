import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useEffect, useState } from "react";
import { LogBox, ActivityIndicator, View, StyleSheet } from "react-native";
import { ThemeProvider, useTheme } from "../src/context/ThemeContext";
import { initDatabase } from "../src/database/sqlite";
import { initDirectories } from "../src/lib/storage";
import { isSecurityEnabled, isSessionUnlocked } from "../src/lib/security";

// Suppress runtime audio/video warnings in Expo Go if any
LogBox.ignoreLogs(["expo-av: audio mode", "Setting a timer"]);

function RootLayoutContent() {
  const { colors } = useTheme();
  const router = useRouter();
  const segments = useSegments();
  const [appReady, setAppReady] = useState(false);

  useEffect(() => {
    const bootstrapApp = async () => {
      try {
        // 1. Initialise local file directories (non-blocking)
        try {
          await initDirectories();
        } catch (dirErr) {
          console.warn("Directory init warning: ", dirErr);
        }

        // 2. Initialise local database
        initDatabase();

        // 3. Verify security lock state
        const securityActive = await isSecurityEnabled();
        const alreadyUnlocked = isSessionUnlocked();
        
        // Prevent redirect loops if the user is already on the security screen
        const onSecurityScreen = segments[0] === 'security';

        if (securityActive && !alreadyUnlocked && !onSecurityScreen) {
          // Redirect to passcode lock screen
          router.replace({
            pathname: '/security',
            params: { mode: 'unlock' }
          });
        }
      } catch (e) {
        console.error("Bootstrapping failed: ", e);
      } finally {
        setAppReady(true);
      }
    };

    bootstrapApp();
  }, []);

  if (!appReady) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="security" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="new-entry" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="entry/[id]" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="search" options={{ headerShown: false }} />
      </Stack>
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <RootLayoutContent />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  }
});
