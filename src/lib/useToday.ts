import { useEffect, useState } from 'react';
import { istDate } from './dates';

/** Today's date in India (YYYY-MM-DD). Changes by itself at 12:00 AM, so a screen left open overnight starts the new day. */
export function useToday(): string {
  const [day, setDay] = useState(() => istDate());
  useEffect(() => {
    const t = setInterval(() => setDay((d) => { const n = istDate(); return n === d ? d : n; }), 30_000);
    return () => clearInterval(t);
  }, []);
  return day;
}
