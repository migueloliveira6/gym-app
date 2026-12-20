import { router } from 'expo-router';

import { Button } from './controls';

/** Opens the settings screen; shown next to a tab's title. */
export function SettingsButton() {
  return <Button label="Definições" variant="secondary" onPress={() => router.push('/settings')} />;
}
