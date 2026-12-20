import { useEffect } from 'react';

/** Test double for expo-keep-awake: the tags currently keeping the screen on. */
export const awake = new Set<string>();

export function useKeepAwake(tag = 'default') {
  useEffect(() => {
    awake.add(tag);
    return () => {
      awake.delete(tag);
    };
  }, [tag]);
}

export async function activateKeepAwakeAsync(tag = 'default') {
  awake.add(tag);
}

export async function deactivateKeepAwake(tag = 'default') {
  awake.delete(tag);
}

export async function isAvailableAsync() {
  return true;
}
