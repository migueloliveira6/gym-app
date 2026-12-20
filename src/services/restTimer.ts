import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { Db } from '@/db/Db';
import { deleteSetting, getSetting, setSetting } from '@/db/repos/settings';

/**
 * Rest timer between sets. The end time (ms since epoch) is stored in `settings.rest_ends_at`, never
 * a counter that ticks down, so the countdown is right again after the app is closed or killed.
 * A local notification rings at the end even with the app in the background. Notifications are a
 * bonus: if they fail or are refused, the timer keeps working inside the app.
 */

export const REST_CHANNEL_ID = 'rest';
export const DEFAULT_REST_SECONDS = 90;
const ENDS_AT_KEY = 'rest_ends_at';
const DEFAULT_KEY = 'rest_default_seconds';

/** Whole seconds left, rounded up (shows 1 until the very end); never negative. */
export function remainingSeconds(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** Starts (or restarts) a rest of `seconds` and returns when it ends. */
export async function startRest(db: Db, seconds: number, now: number = Date.now()): Promise<number> {
  if (!(seconds > 0) || !Number.isFinite(seconds)) throw new Error('invalid_rest');
  const endsAt = now + Math.round(seconds * 1000);
  await setSetting(db, ENDS_AT_KEY, String(endsAt));
  await quietly(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync(); // the app only schedules rest notifications
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Descanso terminado', body: 'Hora da próxima série.', sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: REST_CHANNEL_ID },
    });
  });
  return endsAt;
}

/** Stops the rest: no notification, nothing saved. */
export async function cancelRest(db: Db): Promise<void> {
  await deleteSetting(db, ENDS_AT_KEY);
  await quietly(() => Notifications.cancelAllScheduledNotificationsAsync());
}

/** The end of the rest in progress, or null if there is none or it is over. */
export async function restoreRest(db: Db, now: number = Date.now()): Promise<number | null> {
  const value = await getSetting(db, ENDS_AT_KEY);
  if (value === null) return null;
  const endsAt = Number(value);
  if (Number.isFinite(endsAt) && endsAt > now) return endsAt;
  await deleteSetting(db, ENDS_AT_KEY);
  return null;
}

/** The rest used when a workout has no routine: `settings.rest_default_seconds`, else 90 s. */
export async function getDefaultRestSeconds(db: Db): Promise<number> {
  const value = await getSetting(db, DEFAULT_KEY);
  const seconds = Number(value);
  return value !== null && Number.isInteger(seconds) && seconds >= 0 ? seconds : DEFAULT_REST_SECONDS;
}

/** Saves the default rest (whole seconds, 0 to 3600; 0 means no rest). */
export async function setDefaultRestSeconds(db: Db, seconds: number): Promise<void> {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > 3600) throw new Error('invalid_rest');
  await setSetting(db, DEFAULT_KEY, String(seconds));
}

/**
 * Creates the Android channel and asks for permission to notify (Android 13+ shows no prompt
 * until a channel exists). Asks only while the person has not answered. Returns whether allowed.
 */
export async function prepareRestNotifications(): Promise<boolean> {
  if (!notificationsAvailable()) return false;
  try {
    await Notifications.setNotificationChannelAsync(REST_CHANNEL_ID, {
      name: 'Descanso',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 400, 200, 400],
    });
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || !current.canAskAgain) return current.granted;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Lets the end-of-rest notification show and ring while the app is open too. */
export function configureNotificationHandler(): void {
  if (!notificationsAvailable()) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Not available on this platform: the in-app countdown is enough.
  }
}

/** On the web the rest is only the in-app countdown: no local notifications there. */
function notificationsAvailable(): boolean {
  return Platform.OS !== 'web';
}

async function quietly(action: () => Promise<unknown>) {
  if (!notificationsAvailable()) return;
  try {
    await action();
  } catch {
    // Notifications unavailable or refused: the in-app timer still works.
  }
}
