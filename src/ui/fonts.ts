import { useFonts } from 'expo-font';

export type FontWeight = 400 | 500 | 600 | 700 | 800;

/** One family per weight: with custom fonts, Android does not pick the file from fontWeight. */
export const fontFamily: Record<FontWeight, string> = {
  400: 'Figtree-Regular',
  500: 'Figtree-Medium',
  600: 'Figtree-SemiBold',
  700: 'Figtree-Bold',
  800: 'Figtree-ExtraBold',
};

/** Loads Figtree from the app's own files. True once there is nothing left to wait for: loaded, or failed (then the system font is used). */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    'Figtree-Regular': require('../../assets/fonts/Figtree-Regular.ttf'),
    'Figtree-Medium': require('../../assets/fonts/Figtree-Medium.ttf'),
    'Figtree-SemiBold': require('../../assets/fonts/Figtree-SemiBold.ttf'),
    'Figtree-Bold': require('../../assets/fonts/Figtree-Bold.ttf'),
    'Figtree-ExtraBold': require('../../assets/fonts/Figtree-ExtraBold.ttf'),
  });
  return loaded || error !== null;
}
