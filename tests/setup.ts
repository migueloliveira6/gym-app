jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-notifications', () => require('./helpers/fakeNotifications'));
jest.mock('expo-keep-awake', () => require('./helpers/fakeKeepAwake'));
