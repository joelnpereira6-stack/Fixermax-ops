import { useState } from 'react';
import { Modal, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { markNoticeSeen, unseenNotices } from '@/api/edits';
import { useLive } from '@/features/admin/useLive';
import { fmtDay, fmtTime } from '@/lib/dates';
import { colors, fonts } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';

/** Shows alerts from the office and "you missed check-in" messages, one at a time, until the person taps OK. */
export function NoticePopup({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notices', userId], queryFn: () => unseenNotices(userId), refetchInterval: 60_000 });
  useLive(['user_notices'], [['notices', userId]]);
  const [busy, setBusy] = useState(false);
  const n = q.data?.[0];
  if (!n) return null;
  const ok = async () => {
    setBusy(true);
    try { await markNoticeSeen(n.id); } catch { /* shown again next time */ }
    await qc.invalidateQueries({ queryKey: ['notices', userId] });
    setBusy(false);
  };
  const alert = n.kind === 'alert';
  return (
    <Modal transparent animationType="fade" visible onRequestClose={ok}>
      <View style={{ flex: 1, backgroundColor: 'rgba(20,20,20,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 420, borderRadius: 20, backgroundColor: colors.white, padding: 22, gap: 12 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: alert ? colors.yellow : '#FDE8E6', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={alert ? 'bell' : 'clock'} size={26} />
          </View>
          <T accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 26 }}>{n.title}</T>
          {n.body ? <T style={{ fontSize: 16 }}>{n.body}</T> : null}
          <T v="small">{alert ? 'From the office · ' : ''}{fmtDay(n.created_at)}, {fmtTime(n.created_at)}{(q.data?.length ?? 0) > 1 ? ` · ${q.data!.length - 1} more` : ''}</T>
          <Button title="OK" icon="check" onPress={ok} loading={busy} testID="notice-ok" />
        </View>
      </View>
    </Modal>
  );
}
