import type { AlertButton } from 'react-native';

/**
 * Alert.alert with the browser's own dialogs. One action: a single OK/Cancel question. Several
 * actions (a menu): asks about each in turn until one is accepted.
 */
export function showAlert(title: string, message?: string, buttons: AlertButton[] = []): void {
  const actions = buttons.filter((b) => b.style !== 'cancel');
  const text = message ? `${title}\n\n${message}` : title;
  if (actions.length === 0) {
    window.alert(text);
    return;
  }
  if (actions.length === 1) {
    if (window.confirm(text)) actions[0].onPress?.();
    return;
  }
  for (const action of actions) {
    if (window.confirm(`${title}: ${action.text}?`)) {
      action.onPress?.();
      return;
    }
  }
}
