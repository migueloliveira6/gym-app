import { Platform } from 'react-native';

import type { Db } from '@/db/Db';
import {
  cancelRest,
  configureNotificationHandler,
  DEFAULT_REST_SECONDS,
  getDefaultRestSeconds,
  prepareRestNotifications,
  REST_CHANNEL_ID,
  remainingSeconds,
  restoreRest,
  startRest,
} from '@/services/restTimer';

import { fake, resetFake } from '../helpers/fakeNotifications';
import { createMemoryDb } from '../helpers/memoryDb';

const T0 = Date.UTC(2026, 5, 1, 10, 0, 0);
let db: Db;

const savedEndsAt = async () =>
  (await db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'rest_ends_at'"))?.value ?? null;

beforeEach(async () => {
  db = await createMemoryDb();
  resetFake();
});

describe('remainingSeconds', () => {
  test('rounds a partial second up, so the countdown shows 1 until the very end', () => {
    expect(remainingSeconds(10_000, 4_100)).toBe(6);
    expect(remainingSeconds(10_000, 4_000)).toBe(6);
    expect(remainingSeconds(10_000, 9_999)).toBe(1);
  });

  test('is never negative', () => {
    expect(remainingSeconds(10_000, 10_000)).toBe(0);
    expect(remainingSeconds(10_000, 25_000)).toBe(0);
  });
});

describe('startRest', () => {
  test('schedules exactly one local notification for the end, saves rest_ends_at and returns endsAt', async () => {
    const endsAt = await startRest(db, 90, T0);

    expect(endsAt).toBe(T0 + 90_000);
    expect(fake.scheduled).toHaveLength(1);
    expect(fake.scheduled[0].trigger).toEqual({ type: 'date', date: endsAt, channelId: REST_CHANNEL_ID });
    expect(fake.scheduled[0].content).toMatchObject({ title: 'Descanso terminado' });
    expect(await savedEndsAt()).toBe(String(endsAt));
  });

  test('starting another rest cancels the previous notification', async () => {
    await startRest(db, 90, T0);
    const endsAt = await startRest(db, 120, T0 + 30_000);

    expect(fake.scheduled).toHaveLength(1);
    expect(fake.scheduled[0].trigger.date).toBe(T0 + 150_000);
    expect(await savedEndsAt()).toBe(String(endsAt));
  });

  test.each([0, -5, Number.NaN])('rejects a duration of %p without changing anything', async (seconds) => {
    await expect(startRest(db, seconds, T0)).rejects.toThrow('invalid_rest');
    expect(fake.scheduled).toHaveLength(0);
    expect(await savedEndsAt()).toBeNull();
  });

  test('still keeps the rest when the notification cannot be scheduled', async () => {
    fake.failSchedule = true;
    const endsAt = await startRest(db, 60, T0);

    expect(await savedEndsAt()).toBe(String(endsAt));
    expect(await restoreRest(db, T0 + 1_000)).toBe(endsAt);
  });
});

describe('cancelRest', () => {
  test('cancels the notification and clears rest_ends_at', async () => {
    await startRest(db, 90, T0);
    await cancelRest(db);

    expect(fake.scheduled).toHaveLength(0);
    expect(await savedEndsAt()).toBeNull();
    expect(await restoreRest(db, T0)).toBeNull();
  });
});

describe('restoreRest', () => {
  test('returns endsAt while the rest is still running (e.g. after the app was killed)', async () => {
    const endsAt = await startRest(db, 90, T0);
    expect(await restoreRest(db, T0 + 10_000)).toBe(endsAt);
  });

  test('returns null once the rest is over, and forgets it', async () => {
    await startRest(db, 90, T0);
    expect(await restoreRest(db, T0 + 90_000)).toBeNull();
    expect(await savedEndsAt()).toBeNull();
  });

  test('returns null when there is no rest', async () => {
    expect(await restoreRest(db, T0)).toBeNull();
  });
});

describe('default rest', () => {
  test('is 90 s until the person sets rest_default_seconds', async () => {
    expect(DEFAULT_REST_SECONDS).toBe(90);
    expect(await getDefaultRestSeconds(db)).toBe(90);
    await db.run("INSERT INTO settings (key, value) VALUES ('rest_default_seconds', '150')");
    expect(await getDefaultRestSeconds(db)).toBe(150);
  });
});

describe('prepareRestNotifications', () => {
  test('creates the Android channel before asking for permission', async () => {
    expect(await prepareRestNotifications()).toBe(true);
    expect(fake.events).toEqual([`channel:${REST_CHANNEL_ID}`, 'request']);
  });

  test('does not ask again once the person has answered', async () => {
    await prepareRestNotifications();
    fake.events = [];
    await prepareRestNotifications();
    expect(fake.events).not.toContain('request');
  });

  test('a refusal leaves the in-app timer working', async () => {
    fake.answer = 'denied';
    expect(await prepareRestNotifications()).toBe(false);
    const endsAt = await startRest(db, 60, T0);
    expect(await restoreRest(db, T0)).toBe(endsAt);
  });
});

test('notifications also show, with sound, while the app is open', async () => {
  configureNotificationHandler();
  expect(await fake.handler?.handleNotification({})).toMatchObject({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
  });
});

describe('on the web', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
  });
  afterEach(() => jest.restoreAllMocks());

  test('startRest keeps the in-app timer, without errors and without scheduling a notification', async () => {
    fake.failSchedule = true; // any call into expo-notifications would show up as an error or an event
    const endsAt = await startRest(db, 90, T0);
    expect(endsAt).toBe(T0 + 90_000);
    expect(await restoreRest(db, T0)).toBe(endsAt);
    expect(fake.events).toEqual([]);
    expect(fake.scheduled).toEqual([]);
  });

  test('cancelRest and the notification setup do not touch notifications', async () => {
    await startRest(db, 90, T0);
    await cancelRest(db);
    expect(await prepareRestNotifications()).toBe(false);
    configureNotificationHandler();
    expect(fake.events).toEqual([]);
    expect(fake.handler).toBeNull();
    expect(await savedEndsAt()).toBeNull();
  });
});
