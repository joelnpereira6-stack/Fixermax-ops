import { createElement } from 'react';
import { View } from 'react-native';
import { colors } from '@/theme/tokens';
import { routeMapHtml, type MapPin, type RoutePt } from './mapHtml';

/** Web: the same map page inside an iframe. */
export function RouteMap({ route, pins, height = 420 }: { route: RoutePt[]; pins: MapPin[]; height?: number }) {
  return (
    <View style={{ height, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.bg }}>
      {createElement('iframe', { srcDoc: routeMapHtml({ route, pins }), title: 'Route map', style: { border: 0, width: '100%', height: '100%' } })}
    </View>
  );
}
