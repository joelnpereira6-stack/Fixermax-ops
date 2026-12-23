import { useState } from 'react';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { removeRecord } from '@/api/documents';
import { toAppError } from '@/api/errors';
import { useMe } from '@/session/SessionProvider';
import { Button } from '@/ui/Button';
import { ConfirmSheet } from '@/ui/ConfirmSheet';
import { useToast } from '@/ui/Toast';

type Table = 'jobs' | 'documents' | 'leads' | 'expenses' | 'customers';

/** Main admin only. Moves the record to deleted; the activity log keeps the full record with who and when. */
export function DeleteButton({ table, id, what, back = true, size = 'md' }: { table: Table; id: string; what: string; back?: boolean; size?: 'md' | 'lg' }) {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  if (me.role !== 'main_admin') return null;
  return (
    <>
      <Button title={`Delete ${what}`} icon="x" kind="secondary" size={size} onPress={() => setOpen(true)} testID={`delete-${table}`} />
      <ConfirmSheet visible={open} onClose={() => setOpen(false)} title={`Delete this ${what}?`} confirm={`Delete ${what}`} danger
        text={`It disappears from every list and total. The activity log keeps a full copy, with who deleted it and when.`}
        onConfirm={async () => {
          try {
            await removeRecord(table, id);
            await qc.invalidateQueries();
            toast('Deleted', 'ok');
            if (back && router.canGoBack()) router.back();
          } catch (e) { toast(toAppError(e).message, 'error'); }
        }} />
    </>
  );
}
