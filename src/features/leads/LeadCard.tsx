import { Linking, Pressable, View } from 'react-native';
import type { Lead } from '@/api/types';
import { fmtDay, fmtTime } from '@/lib/dates';
import { ago } from '@/lib/ago';
import { colors } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Pill } from '@/ui/Pill';
import { T } from '@/ui/Text';

const TAG: Record<Lead['status'], [string, string, string]> = {
  new: ['New', '#EDEDEA', colors.grey], follow_up: ['Follow-up', colors.warnBg, colors.warnText],
  converted: ['Converted', colors.successBg, colors.success], closed: ['Closed', colors.dangerBg, colors.danger],
};

export function LeadCard({ lead, onPress, onCall, assignee }: { lead: Lead; onPress: () => void; onCall?: () => void; assignee?: string }) {
  const t = TAG[lead.status];
  const sub = [lead.area, lead.notes].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${lead.name}${sub ? ', ' + sub : ''}`} onPress={onPress}>
      <Card pad={14} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <T v="bodyBold" style={{ fontSize: 16, flexShrink: 1 }} numberOfLines={1}>{lead.name}</T>
            {lead.meta_lead_id ? <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: '#E8EEFF' }}><T style={{ fontSize: 11, fontWeight: '700', color: '#1F4FD8' }}>META</T></View> : null}
          </View>
          <T v="small" accessibilityLabel={`Came in ${ago(lead.received_at ?? lead.created_at)}`}>
            {ago(lead.received_at ?? lead.created_at)} · {fmtDay(lead.received_at ?? lead.created_at)} {fmtTime(lead.received_at ?? lead.created_at)}{lead.meta_form ? ` · ${lead.meta_form}` : ''}
          </T>
          <T v="small" numberOfLines={1}>{sub || lead.phone}</T>
          {lead.follow_up_on && lead.status === 'follow_up' ? <T v="small">Call on {fmtDay(lead.follow_up_on + 'T06:00:00Z')}</T> : null}
          {assignee ? <T v="small">{assignee}</T> : null}
        </View>
        <Pill text={t[0]} bg={t[1]} fg={t[2]} />
        {onCall ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Call ${lead.name}`} hitSlop={6}
            onPress={() => { Linking.openURL(`tel:${lead.phone}`); onCall(); }}
            style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 999, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}>
            <Icon name="phone" size={20} />
          </Pressable>
        ) : null}
      </Card>
    </Pressable>
  );
}
