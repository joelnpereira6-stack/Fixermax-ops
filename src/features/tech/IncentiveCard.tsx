import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { formatINR } from '@/domain/money';
import { incentiveFor, INCENTIVE_SLABS, nextLevel } from '@/domain/incentive';
import { colors, fonts } from '@/theme/tokens';
import { T } from '@/ui/Text';
import { Icon } from '@/ui/Icon';

const short = (paise: number) => `₹${Math.round(paise / 100000)}k`;

/** Today's billing, the incentive earned, and a level bar that fills towards the next reward. */
export function IncentiveCard({ collectionPaise, bills }: { collectionPaise: number; bills: number }) {
  const earned = incentiveFor(collectionPaise);
  const n = nextLevel(collectionPaise);
  const fill = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fill, { toValue: n.progress, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [fill, n.progress]);

  return (
    <View testID="incentive-card" style={{ backgroundColor: colors.black, borderRadius: 24, padding: 20, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ gap: 2, flex: 1 }}>
          <T v="small" style={{ color: '#BDBDBD' }}>Today's incentive</T>
          <T style={{ fontFamily: fonts.heading, fontSize: 34, color: colors.yellow }} accessibilityLabel={`Today's incentive ${formatINR(earned)}`}>{formatINR(earned)}</T>
          <T v="small" style={{ color: '#BDBDBD' }}>Billed {formatINR(collectionPaise)} · {bills} {bills === 1 ? 'bill' : 'bills'}</T>
        </View>
        <View style={{ alignItems: 'center', gap: 2, backgroundColor: '#242424', borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12 }}>
          <Icon name="star" size={20} color={colors.yellow} />
          <T style={{ fontFamily: fonts.heading, fontSize: 16, color: colors.white }}>Level {n.level}</T>
        </View>
      </View>

      {/* Level dots: one per slab */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {INCENTIVE_SLABS.map((s, i) => {
          const done = i < n.level;
          const isNext = i === n.level;
          return (
            <View key={s.minPaise} style={{ alignItems: 'center', gap: 4, flex: 1 }} accessibilityLabel={`Level ${i + 1}: bill ${formatINR(s.minPaise)} to earn ${formatINR(s.rewardPaise)}${done ? ', reached' : ''}`}>
              <View style={{ width: 30, height: 30, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
                backgroundColor: done ? colors.yellow : '#242424', borderWidth: isNext ? 2 : 0, borderColor: colors.yellow }}>
                {done ? <Icon name="check" size={16} stroke={3} /> : <T style={{ fontFamily: fonts.bodyBold, fontSize: 12, color: isNext ? colors.yellow : '#8A8A86' }}>{i + 1}</T>}
              </View>
              <T style={{ fontFamily: fonts.bodyBold, fontSize: 11, color: done ? colors.white : '#8A8A86' }}>{formatINR(s.rewardPaise).replace('₹ ', '₹')}</T>
              <T style={{ fontSize: 10, color: '#6E6E6A' }}>{short(s.minPaise)}</T>
            </View>
          );
        })}
      </View>

      <View style={{ gap: 8 }}>
        <View style={{ height: 12, borderRadius: 999, backgroundColor: '#242424', overflow: 'hidden' }}>
          <Animated.View style={{ height: 12, borderRadius: 999, backgroundColor: colors.yellow, width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
        </View>
        <T v="bodyBold" style={{ color: colors.white }}>
          {n.nextRewardPaise == null
            ? 'Top level reached. Great work today!'
            : `Bill ${formatINR(n.remainingPaise)} more to unlock ${formatINR(n.nextRewardPaise)}`}
        </T>
      </View>
    </View>
  );
}
