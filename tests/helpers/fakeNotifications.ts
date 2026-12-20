/**
 * In-memory stand-in for expo-notifications (wired up in tests/setup.ts).
 * Tests read `fake` to see what the app scheduled, and call `resetFake()` first.
 */
type Scheduled = { identifier: string; content: Record<string, unknown>; trigger: Record<string, unknown> };
type Permission = 'undetermined' | 'granted' | 'denied';

export const SchedulableTriggerInputTypes = { DATE: 'date', TIME_INTERVAL: 'timeInterval' } as const;
export const AndroidImportance = { DEFAULT: 5, HIGH: 6, MAX: 7 } as const;

export const fake = {
  scheduled: [] as Scheduled[],
  /** Calls in order, e.g. 'channel:rest', 'request'. */
  events: [] as string[],
  permission: 'undetermined' as Permission,
  /** What the person answers when asked for permission. */
  answer: 'granted' as Exclude<Permission, 'undetermined'>,
  /** Makes scheduling throw, like on a platform without notifications. */
  failSchedule: false,
  handler: null as null | { handleNotification: (n: unknown) => Promise<Record<string, boolean>> },
};

let nextId = 0;

export function resetFake() {
  Object.assign(fake, { scheduled: [], events: [], permission: 'undetermined', answer: 'granted', failSchedule: false, handler: null });
}

export async function scheduleNotificationAsync(request: Omit<Scheduled, 'identifier'>) {
  if (fake.failSchedule) throw new Error('notifications unavailable');
  const identifier = `n${++nextId}`;
  fake.scheduled.push({ identifier, ...request });
  fake.events.push('schedule');
  return identifier;
}

export async function cancelScheduledNotificationAsync(identifier: string) {
  fake.scheduled = fake.scheduled.filter((n) => n.identifier !== identifier);
}

export async function cancelAllScheduledNotificationsAsync() {
  fake.scheduled = [];
  fake.events.push('cancelAll');
}

export async function setNotificationChannelAsync(id: string) {
  fake.events.push(`channel:${id}`);
  return null;
}

const status = () => ({
  status: fake.permission,
  granted: fake.permission === 'granted',
  canAskAgain: fake.permission === 'undetermined',
  expires: 'never',
});

export async function getPermissionsAsync() {
  return status();
}

export async function requestPermissionsAsync() {
  fake.events.push('request');
  if (fake.permission === 'undetermined') fake.permission = fake.answer;
  return status();
}

export function setNotificationHandler(handler: typeof fake.handler) {
  fake.handler = handler;
}
