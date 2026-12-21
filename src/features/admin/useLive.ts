import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';

/** Refreshes the given queries whenever these tables change (Supabase Realtime). RLS still applies. */
export function useLive(tables: string[], queryKeys: string[][]) {
  const qc = useQueryClient();
  const sig = tables.join(',') + '|' + queryKeys.map((k) => k.join('/')).join(',');
  useEffect(() => {
    if (typeof supabase.channel !== 'function') return;
    let ch = supabase.channel(`live:${sig}:${Math.random().toString(36).slice(2)}`);
    for (const t of tables) {
      ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => {
        for (const k of queryKeys) qc.invalidateQueries({ queryKey: k });
      });
    }
    ch.subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
}
