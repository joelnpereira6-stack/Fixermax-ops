import { useState } from 'react';
import { Sheet } from './Sheet';
import { Button } from './Button';
import { T } from './Text';

/** Asks before something that can't be undone from the app (delete, remove user). */
export function ConfirmSheet({ visible, onClose, title, text, confirm, onConfirm, danger }: {
  visible: boolean; onClose: () => void; title: string; text: string; confirm: string; onConfirm: () => Promise<void> | void; danger?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet visible={visible} onClose={onClose} title={title} footer={<>
      <Button title={confirm} kind={danger ? 'dark' : 'primary'} icon={danger ? 'x' : 'check'} loading={busy} testID="confirm-yes"
        onPress={async () => { setBusy(true); try { await onConfirm(); onClose(); } finally { setBusy(false); } }} />
      <Button title="Cancel" kind="ghost" onPress={onClose} />
    </>}>
      <T>{text}</T>
    </Sheet>
  );
}
