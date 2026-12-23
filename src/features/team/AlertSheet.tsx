import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { sendAlert } from '@/api/edits';
import { toAppError } from '@/api/errors';
import { listUsers } from '@/api/users';
import { useMe } from '@/session/SessionProvider';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';

export const ALERT_PRESETS = [
  'Please check in',
  'Please check out',
  'Please report to the office',
  'Please give the bill update',
  'Please update the job status',
  'Please call the office',
];
type Group = 'technician' | 'telecaller' | 'manager' | 'everyone';
const GROUPS: { key: Group; label: string }[] = [
  { key: 'technician', label: 'All technicians' }, { key: 'telecaller', label: 'All telecallers' },
  { key: 'manager', label: 'All managers' }, { key: 'everyone', label: 'Everyone' },
];

/** Alert one person (userId) or a group. It pops up in their app; with Firebase it also rings their phone. */
export function AlertSheet({ visible, onClose, userId, name }: { visible: boolean; onClose: () => void; userId?: string; name?: string }) {
  const me = useMe();
  const toast = useToast();
  const users = useQuery({ queryKey: ['users'], queryFn: listUsers, enabled: visible && !userId });
  const [title, setTitle] = useState(ALERT_PRESETS[0]);
  const [body, setBody] = useState('');
  const [group, setGroup] = useState<Group>('technician');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (visible) { setTitle(ALERT_PRESETS[0]); setBody(''); setError(null); } }, [visible]);
  const targets = userId ? [userId]
    : (users.data ?? []).filter((u) => u.active && u.id !== me.id && u.role !== 'main_admin' && (group === 'everyone' || u.role === group)).map((u) => u.id);
  const send = async () => {
    setError(null);
    if (!title.trim()) { setError('Write the alert'); return; }
    if (!targets.length) { setError('Nobody in this group yet'); return; }
    setBusy(true);
    try {
      const n = await sendAlert(targets, title.trim(), body.trim());
      toast(userId ? `Alert sent to ${name ?? 'them'}` : `Alert sent to ${n} people`, 'ok');
      onClose();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={userId ? `Alert ${name ?? ''}` : 'Send an alert'}
      footer={<Button title={userId ? 'Send alert' : `Send to ${targets.length}`} icon="bell" onPress={send} loading={busy} testID="send-alert" />}>
      {!userId ? (
        <>
          <T v="bodyBold" style={{ fontSize: 14 }}>Who</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{GROUPS.map((g) => <Chip key={g.key} label={g.label} on={group === g.key} onPress={() => setGroup(g.key)} testID={`group-${g.key}`} />)}</View>
        </>
      ) : null}
      <T v="bodyBold" style={{ fontSize: 14 }}>Message</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{ALERT_PRESETS.map((p) => <Chip key={p} label={p} on={title === p} onPress={() => setTitle(p)} />)}</View>
      <Field label="Or write your own" value={title} onChangeText={setTitle} testID="alert-title" />
      <Field label="More detail (optional)" value={body} onChangeText={setBody} multiline placeholder="e.g. You have not checked in today. Please do it now." />
      <T v="small">It pops up on their app. Phone notifications start once Firebase is set up.</T>
      {error ? <T style={{ color: '#B42318' }} accessibilityRole="alert">{error}</T> : null}
    </Sheet>
  );
}
