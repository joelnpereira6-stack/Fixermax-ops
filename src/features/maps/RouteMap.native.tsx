import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { colors } from '@/theme/tokens';
import { routeMapHtml, type MapPin, type RoutePt } from './mapHtml';

export function RouteMap({ route, pins, height = 360 }: { route: RoutePt[]; pins: MapPin[]; height?: number }) {
  return (
    <View style={{ height, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.bg }} accessibilityLabel="Route map">
      <WebView originWhitelist={['*']} source={{ html: routeMapHtml({ route, pins }) }} javaScriptEnabled domStorageEnabled
        style={{ flex: 1, backgroundColor: colors.bg }} setSupportMultipleWindows={false} />
    </View>
  );
}
