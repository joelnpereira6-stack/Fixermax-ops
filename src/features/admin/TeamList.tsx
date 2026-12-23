import { Linking, Pressable, View } from 'react-native';
import type { TeamDayRow, TeamRow } from '@/api/attendance';
import { router } from 'expo-router';
import { formatINR } from '@/domain/money';
import { incentiveFor } from '@/domain/incentive';
import type { Job } from '@/api/types';
import { ROLE_LABEL } from '@/domain/roles';
import { fmtTime } from '@/lib/dates';
import { mapsLink } from '@/lib/location';
import { colors } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';
import { Pill, StatusPill } from '@/ui/Pill';
import { T } from '@/ui/Text';

export function TeamList({ team, jobs, day }: { team: TeamRow[]; jobs: Job[]; day?: TeamDayRow[] }) {
  const byId = new Map((day ?? []).map((d) => [d.user_id, d]));
  return (
    <View>
      {team.map((p) => {
        const a = p.attendance;
        const current = jobs.find((j) => j.technician_id === p.id && ['accepted', 'reached_site'].includes(j.status));
        const d = byId.get(p.id);
        return (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Open ${p.full_name}'s profile`} onPress={() => router.push(`/admin/staff/${p.id}`)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line, flexWrap: 'wrap', backgroundColor: pressed ? colors.bg : 'transparent' })}>
            <View style={{ width: 40, height: 40, borderRadius: 999, backgroundColor: a ? colors.yellow : colors.line, alignItems: 'center', justifyContent: 'center' }}>
              <T v="bodyBold">{p.full_name.slice(0, 1).toUpperCase()}</T>
            </View>
            <View style={{ flex: 1, minWidth: 140 }}>
              <T v="bodyBold">{p.full_name}</T>
              <T v="small">{ROLE_LABEL[p.role]}{a ? ` · in ${fmtTime(a.check_in_at)}${a.checked_in_by ? ' (by office)' : ''}${a.check_out_at ? ` · out ${fmtTime(a.check_out_at)}` : ''}` : ''}</T>
              {d && p.role === 'technician' ? <T v="small" style={{ color: colors.black }}>Billed {formatINR(d.collection_paise)} · incentive {formatINR(incentiveFor(d.collection_paise))}{d.cash_in_hand_paise != null ? ` · cash ${formatINR(d.cash_in_hand_paise)}` : ''}</T> : null}
            </View>
            {a ? <Pill text={a.check_out_at ? 'Checked out' : 'Checked in'} bg={a.check_out_at ? colors.line : colors.successBg} fg={a.check_out_at ? colors.grey : colors.success} /> : <Pill text="Not checked in" bg={colors.dangerBg} fg={colors.danger} />}
            {current ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><T v="small">{current.customer_name}</T><StatusPill status={current.status} /></View> : null}
            {a && a.check_in_lat != null && a.check_in_lng != null ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`Open ${p.full_name}'s check-in location on the map`} onPress={() => Linking.openURL(mapsLink(a.check_in_lat!, a.check_in_lng!))}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, padding: 6 }}>
                <Icon name="pin" size={16} /><T v="bodyBold" style={{ fontSize: 13, textDecorationLine: 'underline' }}>Map</T>
              </Pressable>
            ) : null}
            <Icon name="chev" size={18} color={colors.grey} />
          </Pressable>
        );
      })}
    </View>
  );
}
