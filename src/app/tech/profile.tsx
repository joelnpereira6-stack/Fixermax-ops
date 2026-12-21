import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { monthSummary } from '@/api/attendance';
import { formatINR } from '@/domain/money';
import { incentiveFor } from '@/domain/incentive';
import { istDate } from '@/lib/dates';
import { monthLabel } from '@/lib/calendar';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Skeleton } from '@/ui/States';
import { ProfileScreen } from '@/features/ProfileScreen';

/** Technician profile: this month's days, billing, incentive and advances. */
export default function TechProfile() {
  const me = useMe();
  const month = istDate().slice(0, 7);
  const q = useQuery({ queryKey: ['month', me.id, month], queryFn: () => monthSummary(me.id, `${month}-01`) });
  const t = q.data?.totals;
  const incentive = (q.data?.days ?? []).reduce((s, d) => s + incentiveFor(d.collection_paise), 0);
  return (
    <ProfileScreen>
      <Card pad={18}>
        <T v="heading">{monthLabel(month)}</T>
        {!t ? <Skeleton h={110} /> : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {[['Days worked', String(t.worked_days)], ['Billed', formatINR(t.collection_paise)], ['Incentive earned', formatINR(incentive)], ['Advances taken', formatINR(t.advances_paise)]].map(([k, v], i) => (
              <View key={k} style={{ flexGrow: 1, flexBasis: 130, padding: 14, borderRadius: 16, backgroundColor: i === 2 ? colors.yellow : colors.bg, gap: 2 }}>
                <T v="small" style={{ color: i === 2 ? colors.black : colors.grey }}>{k}</T>
                <T style={{ fontFamily: fonts.heading, fontSize: 20 }}>{v}</T>
              </View>
            ))}
          </View>
        )}
      </Card>
    </ProfileScreen>
  );
}
