import { Alert, type AlertButton } from 'react-native';

/** Alert.alert. On the web, alert.web.ts stands in for it, because react-native-web's does nothing. */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  Alert.alert(title, message, buttons);
}
