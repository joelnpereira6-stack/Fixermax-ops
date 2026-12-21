import Svg, { G, Path } from 'react-native-svg';
import { BADGE_H, F_GLYPH, GLYPH_X, GLYPH_Y, LOGO, MARK, WORDMARK } from '@/brand/paths';
import { colors } from '@/theme/tokens';

type Variant = 'primary' | 'reverse' | 'mark' | 'mark-reverse';

const PALETTE: Record<Variant, { box: string; text: string; slash: string }> = {
  primary: { box: colors.black, text: colors.white, slash: colors.yellow },
  reverse: { box: colors.white, text: colors.black, slash: colors.yellow },
  mark: { box: colors.black, text: colors.white, slash: colors.yellow },
  'mark-reverse': { box: colors.white, text: colors.black, slash: colors.yellow },
};

export function Logo({ variant = 'primary', width }: { variant?: Variant; width: number }) {
  const isMark = variant.startsWith('mark');
  const geo = isMark ? MARK : LOGO;
  const p = PALETTE[variant];
  const height = (width * BADGE_H) / geo.width;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${geo.width} ${BADGE_H}`} accessibilityRole="image" accessibilityLabel="Fixermax">
      <Path d={geo.box} fill={p.box} />
      <Path d={geo.slash} fill={p.slash} />
      <G transform={`translate(${GLYPH_X} ${GLYPH_Y})`}>
        <Path d={isMark ? F_GLYPH : WORDMARK} fill={p.text} />
      </G>
    </Svg>
  );
}
