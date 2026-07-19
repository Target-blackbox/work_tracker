import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Configure Android notification channels.
 */
export const setupNotificationChannel = async () => {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('workvault-reminders', {
      name: 'Daily Reminders',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#6366F1',
    });
  }
};

/**
 * Check and request push notifications permission.
 */
export const requestNotificationPermissions = async (): Promise<boolean> => {
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  await setupNotificationChannel();
  return finalStatus === 'granted';
};

/**
 * Schedules a recurring daily reminder.
 * @param hour Hour of the day (0-23)
 * @param minute Minute of the hour (0-59)
 */
export const scheduleDailyReminder = async (hour: number, minute: number): Promise<string> => {
  // 1. Ensure we cancel existing reminders first to avoid double alerts
  await cancelAllReminders();

  // 2. Request permissions
  const granted = await requestNotificationPermissions();
  if (!granted) {
    throw new Error('Notification permissions not granted.');
  }

  // 3. Schedule recurring daily alert
  const identifier = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'WorkVault Reminder 🔒',
      body: 'Time to record your daily tasks! Keep your timeline up to date.',
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    } as any,
  });

  return identifier;
};

/**
 * Cancels all scheduled notification alarms.
 */
export const cancelAllReminders = async () => {
  await Notifications.cancelAllScheduledNotificationsAsync();
};
