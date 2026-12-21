import { Pressable, View } from 'react-native';
import type { Job } from '@/api/types';
import { colors } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { StatusPill } from '@/ui/Pill';
import { T } from '@/ui/Text';
import { fmtTime, fmtDay } from '@/lib/dates';

export function JobCard({ job, onPress, showDay }: { job: Job; onPress: () => void; showDay?: boolean }) {
  const when = job.scheduled_at ? (showDay ? `${fmtDay(job.scheduled_at)} · ${fmtTime(job.scheduled_at)}` : fmtTime(job.scheduled_at)) : 'No time set';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${job.customer_name}, ${job.job_type}, ${when}`} onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="clock" size={16} color={colors.grey} /><T v="small">{when}</T>
          </View>
          <StatusPill status={job.status} />
        </View>
        <View style={{ gap: 4 }}>
          <T v="bodyBold" style={{ fontSize: 17 }}>{job.customer_name}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="pin" size={15} color={colors.grey} />
            <T v="small" numberOfLines={1} style={{ flex: 1 }}>{[job.address?.split(',').slice(-2).join(',').trim(), job.job_type].filter(Boolean).join(' · ')}</T>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}
