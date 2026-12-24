import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/** What `load` returns, loaded again every time the screen comes into view. Null until the first time. Memoize `load`. */
export function useFocusData<T>(load: () => Promise<T>): T | null {
  const [data, setData] = useState<T | null>(null);
  useFocusEffect(
    useCallback(() => {
      let current = true;
      load().then((loaded) => current && setData(loaded));
      return () => {
        current = false;
      };
    }, [load]),
  );
  return data;
}
