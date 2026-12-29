import { Linking, Pressable, View } from 'react-native';
import type { Lead } from '@/api/types';
import { leadMark, MARK } from '@/domain/leads';
import { fmtDay, fmtTime } from '@/lib/dates';
import { ago } from '@/lib/ago';
import { colors, fonts } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';

const spaced = (p: string) => (p.length === 10 ? `${p.slice(0, 5)} ${p.slice(5)}` : p);

/** One lead: name and number big, then the place, then the date small. Coloured edge: yellow not called, blue called, green confirmed, red not picked. */
export function LeadCard({ lead, onPress, onCall, onWhatsApp, assignee, caller }: { lead: Lead; onPress: () => void; onCall?: () => void; onWhatsApp?: () => void; assignee?: string; caller?: string }) {
  const mark = leadMark(lead);
  const m = MARK[mark];
  const isNew = !lead.last_called_at && lead.status === 'new';
  const when = lead.received_at ?? lead.created_at;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${lead.name}, ${spaced(lead.phone)}${lead.area ? `, ${lead.area}` : ''}, ${isNew ? 'new' : m.label}`} onPress={onPress} testID={`lead-${lead.id}`}>
      <Card pad={14} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderLeftWidth: 6, borderLeftColor: m.bar }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <T style={{ fontFamily: fonts.heading, fontSize: 18, lineHeight: 22, flexShrink: 1 }} numberOfLines={1}>{lead.name}</T>
            {isNew ? <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.yellow }}><T style={{ fontSize: 11, fontFamily: fonts.bodyBold }}>NEW</T></View> : null}
            {lead.meta_lead_id ? <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: '#E8EEFF' }}><T style={{ fontSize: 11, fontFamily: fonts.bodyBold, color: '#1F4FD8' }}>META</T></View> : null}
          </View>
          <T style={{ fontFamily: fonts.bodyBold, fontSize: 16, letterSpacing: 0.3 }} selectable>{spaced(lead.phone)}</T>
          {lead.area ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="pin" size={14} />
              <T style={{ fontFamily: fonts.bodyMedium, fontSize: 14, flexShrink: 1 }} numberOfLines={1}>{lead.area}</T>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <View style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: m.bg }}><T style={{ fontSize: 11, fontFamily: fonts.bodyBold, color: m.fg }}>{m.label}</T></View>
            <T style={{ fontSize: 11, color: colors.grey }}>{ago(when)} · {fmtDay(when)} {fmtTime(when)}{lead.meta_form ? ` · ${lead.meta_form}` : ''}</T>
          </View>
          {lead.last_called_at ? <T style={{ fontSize: 11, color: colors.grey }}>Called {ago(lead.last_called_at)}{caller ? ` by ${caller}` : ''}{lead.follow_up_on && lead.status === 'follow_up' ? ` · call on ${fmtDay(lead.follow_up_on + 'T06:00:00Z')}` : ''}</T> : null}
          {lead.no_marketing ? <T style={{ fontSize: 11, fontFamily: fonts.bodyBold, color: '#B42318' }}>Don't message</T> : lead.last_offer_at ? <T style={{ fontSize: 11, color: colors.grey }} numberOfLines={1}>Offer {ago(lead.last_offer_at)}: {lead.last_offer_title}</T> : null}
          {lead.last_tags?.length ? <T style={{ fontSize: 11, color: colors.grey }} numberOfLines={1}>{lead.last_tags.join(' · ')}</T> : null}
          {lead.notes ? <T style={{ fontSize: 12, color: colors.grey }} numberOfLines={1}>{lead.notes}</T> : null}
          {assignee ? <T style={{ fontSize: 11, color: colors.grey }}>{assignee}</T> : null}
        </View>
        <View style={{ gap: 10 }}>
        {onCall ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Call ${lead.name}`} hitSlop={6} testID={`call-${lead.id}`}
            onPress={() => { Linking.openURL(`tel:${lead.phone}`); onCall(); }}
            style={({ pressed }) => ({ width: 50, height: 50, borderRadius: 999, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}>
            <Icon name="phone" size={22} />
          </Pressable>
        ) : null}
        {onWhatsApp ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`WhatsApp ${lead.name}`} hitSlop={4} testID={`whatsapp-${lead.id}`} onPress={onWhatsApp}
            style={({ pressed }) => ({ width: 50, height: 50, borderRadius: 999, backgroundColor: '#E3F6EA', alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}>
            <Icon name="chat" size={22} color="#127A3A" />
          </Pressable>
        ) : null}
        </View>
      </Card>
    </Pressable>
  );
}
