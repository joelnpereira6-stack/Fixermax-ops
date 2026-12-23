import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { reopenDay } from '@/api/attendance';
import { toAppError } from '@/api/errors';
import type { Attendance } from '@/api/types';
import { fmtTime } from '@/lib/dates';
import { Button } from '@/ui/Button';
import { ConfirmSheet } from '@/ui/ConfirmSheet';
import { useToast } from '@/ui/Toast';

/** For a day that was checked out (e.g. by mistake): the admin or a Team manager can open it again so the person can keep working. */
export function ReopenDay({ a, name }: { a: Attendance; name: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  if (!a.check_out_at) return null;
  return (
    <>
      <Button title="Re-open day" icon="refresh" kind="secondary" size="md" onPress={() => setAsk(true)} testID="reopen-day" />
      <ConfirmSheet visible={ask} onClose={() => setAsk(false)} title="Re-open this day?" confirm="Re-open"
        text={`${name} checked out at ${fmtTime(a.check_out_at)}. Re-opening removes that check-out and the cash entered, so they can keep working and check out again. This is logged.`}
        onConfirm={async () => {
          try {
            await reopenDay(a.id);
            await qc.invalidateQueries({ queryKey: ['attendance'] });
            await qc.invalidateQueries({ queryKey: ['day'] });
            await qc.invalidateQueries({ queryKey: ['team'] });
            toast('Day re-opened', 'ok');
          } catch (e) {
            toast(toAppError(e).message, 'error');
          }
        }} />
    </>
  );
}
