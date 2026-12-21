import { Text, View } from 'react-native';
import { colors, fonts } from '@/theme/tokens';
import type { JobStatus } from '@/domain/jobs';
import { STATUS_LABEL } from '@/domain/jobs';

export function Pill({ text, bg = colors.line, fg = colors.black }: { text: string; bg?: string; fg?: string }) {
  return (
    <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 999, backgroundColor: bg, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontFamily: fonts.bodyBold, fontSize: 12 }} numberOfLines={1}>{text}</Text>
    </View>
  );
}
const JS: Record<JobStatus, [string, string]> = {
  assigned: ['#EDEDEA', colors.grey], accepted: [colors.infoBg, colors.infoText], reached_site: [colors.warnBg, colors.warnText],
  completed: [colors.successBg, colors.success], billed: [colors.black, colors.white], cancelled: [colors.dangerBg, colors.danger],
};
export function StatusPill({ status }: { status: JobStatus }) {
  const [bg, fg] = JS[status];
  return <Pill text={STATUS_LABEL[status]} bg={bg} fg={fg} />;
}
