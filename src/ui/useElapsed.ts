import { useEffect, useState } from 'react';

import { formatDuration } from '@/domain/format';

/** The time since `startedAt` (ISO), e.g. "6:40", ticking every second. */
export function useElapsed(startedAt: string): string {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return formatDuration((now - Date.parse(startedAt)) / 1000);
}
