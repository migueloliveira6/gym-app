import { router, type Href } from 'expo-router';

/** Back to the screen before. A page reloaded on the web has none: then it goes to `otherwise`. */
export function goBack(otherwise: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(otherwise);
}
