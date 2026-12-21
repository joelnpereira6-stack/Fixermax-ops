import { Text as RNText, type TextProps } from 'react-native';
import { colors, fonts } from '@/theme/tokens';

type V = 'display' | 'title' | 'heading' | 'body' | 'bodyBold' | 'small' | 'label' | 'muted';
const S: Record<V, object> = {
  display: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 34, color: colors.black },
  title: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 30, color: colors.black },
  heading: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 24, color: colors.black },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.black },
  bodyBold: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 21, color: colors.black },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.grey },
  label: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: colors.muted },
  muted: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.grey },
};
export function T({ v = 'body', style, ...p }: TextProps & { v?: V }) {
  return <RNText {...p} style={[S[v], style]} />;
}
