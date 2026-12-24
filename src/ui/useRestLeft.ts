import { useEffect, useState } from 'react';

import { remainingSeconds } from '@/services/restTimer';

const secondsLeft = (endsAt: number | null) => (endsAt === null ? null : remainingSeconds(endsAt, Date.now()) || null);

/** Whole seconds until the rest ends; null without one, or once it is over. */
export function useRestLeft(endsAt: number | null): number | null {
  const [rest, setRest] = useState(() => ({ endsAt, left: secondsLeft(endsAt) }));
  // A new rest counts from its very first frame.
  if (rest.endsAt !== endsAt) setRest({ endsAt, left: secondsLeft(endsAt) });

  useEffect(() => {
    if (endsAt === null) return;
    const timer = setInterval(() => {
      const left = secondsLeft(endsAt);
      setRest((r) => (r.left === left ? r : { endsAt, left })); // renders once a second, not at every tick
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  return rest.left;
}
