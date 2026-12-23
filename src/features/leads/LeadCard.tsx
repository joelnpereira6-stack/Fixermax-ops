import { Linking, Pressable, View } from 'react-native';
import type { Lead } from '@/api/types';
import { leadMark, MARK } from '@/domain/leads';
import { fmtDay, fmtTime } from '@/lib/dates';
import { ago } from '@/lib/ago';
import { colors } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Pill } from '@/ui/Pill';
import { T } from '@/ui/Text';

/** One lead. The coloured edge and tag show where it stands: yellow not called, blue called, green confirmed, red not picked. */
export function LeadCard({ lead, onPress, onCall, assignee, caller }: { lead: Lead; onPress: () => void; onCall?: () => void; assignee?: string; caller?: string }) {
  const m = MARK[leadMark(lead)];
  const sub = [lead.area, lead.notes].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${lead.name}, ${m.label}${sub ? ', ' + sub : ''}`} onPress={onPress} testID={`lead-${lead.id}`}>
      <Card pad={14} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderLeftWidth: 6, borderLeftColor: m.bar }}>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <T v="bodyBold" style={{ fontSize: 16, flexShrink: 1 }} numberOfLines={1}>{lead.name}</T>
            {lead.meta_lead_id ? <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: '#E8EEFF' }}><T style={{ fontSize: 11, fontWeight: '700', color: '#1F4FD8' }}>META</T></View> : null}
          </View>
          <T v="small" accessibilityLabel={`Came in ${ago(lead.received_at ?? lead.created_at)}`}>
            {ago(lead.received_at ?? lead.created_at)} · {fmtDay(lead.received_at ?? lead.created_at)} {fmtTime(lead.received_at ?? lead.created_at)}{lead.meta_form ? ` · ${lead.meta_form}` : ''}
          </T>
          <T v="small" numberOfLines={1}>{sub || lead.phone}</T>
          {lead.last_called_at ? <T v="small">Called {ago(lead.last_called_at)}{caller ? ` by ${caller}` : ''}</T> : null}
          {lead.follow_up_on && lead.status === 'follow_up' ? <T v="small">Call on {fmtDay(lead.follow_up_on + 'T06:00:00Z')}</T> : null}
          {lead.last_tags?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
              {lead.last_tags.slice(0, 4).map((t) => (
                <View key={t} style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.bg }}>
                  <T style={{ fontSize: 11, color: colors.grey }}>{t}</T>
                </View>
              ))}
            </View>
          ) : null}
          {assignee ? <T v="small">{assignee}</T> : null}
        </View>
        <Pill text={m.label} bg={m.bg} fg={m.fg} />
        {onCall ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Call ${lead.name}`} hitSlop={6} testID={`call-${lead.id}`}
            onPress={() => { Linking.openURL(`tel:${lead.phone}`); onCall(); }}
            style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 999, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}>
            <Icon name="phone" size={20} />
          </Pressable>
        ) : null}
      </Card>
    </Pressable>
  );
}
