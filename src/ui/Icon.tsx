import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme/tokens';

const P: Record<string, (c: string) => React.ReactNode> = {
  home: () => <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  brief: () => <><Rect x={3} y={7} width={18} height={13} rx={2} /><Path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></>,
  receipt: () => <><Path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><Path d="M9 8h6M9 12h6" /></>,
  user: () => <><Circle cx={12} cy={8} r={4} /><Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  users: () => <><Circle cx={9} cy={8} r={3.5} /><Path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5" /><Circle cx={17} cy={9} r={2.5} /><Path d="M17 14c2.3 0 4 1.6 4.6 4" /></>,
  phone: () => <Path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  pin: () => <><Path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z" /><Circle cx={12} cy={9} r={2.5} /></>,
  camera: () => <><Path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><Circle cx={12} cy={13.5} r={3.5} /></>,
  check: () => <Path d="M5 12.5l4.5 4.5L19 7" />,
  clock: () => <><Circle cx={12} cy={12} r={9} /><Path d="M12 7v5l3 2" /></>,
  plus: () => <Path d="M12 5v14M5 12h14" />,
  minus: () => <Path d="M5 12h14" />,
  back: () => <Path d="M15 6l-6 6 6 6" />,
  chev: () => <Path d="M9 6l6 6-6 6" />,
  nav: () => <Path d="M3 11l18-8-8 18-2-8z" />,
  list: () => <Path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  file: () => <><Path d="M6 3h8l5 5v13H6z" /><Path d="M14 3v5h5" /></>,
  grid: () => <><Rect x={3} y={3} width={7} height={7} rx={1.5} /><Rect x={14} y={3} width={7} height={7} rx={1.5} /><Rect x={3} y={14} width={7} height={7} rx={1.5} /><Rect x={14} y={14} width={7} height={7} rx={1.5} /></>,
  activity: () => <Path d="M3 12h4l3-8 4 16 3-8h4" />,
  bell: () => <><Path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><Path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  search: () => <><Circle cx={11} cy={11} r={7} /><Path d="M20 20l-3.5-3.5" /></>,
  share: () => <Path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6" />,
  cal: () => <><Rect x={3} y={5} width={18} height={16} rx={2} /><Path d="M3 10h18M8 3v4M16 3v4" /></>,
  x: () => <Path d="M6 6l12 12M18 6L6 18" />,
  lock: () => <><Rect x={5} y={11} width={14} height={10} rx={2} /><Path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  logout: () => <Path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l4-4-4-4M14 12H4" />,
  tag: () => <><Path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><Circle cx={8} cy={8} r={1.5} /></>,
  refresh: () => <Path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />,
  wallet: () => <><Path d="M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h11v3" /><Path d="M16 13.5h.01" /></>,
  fuel: () => <><Path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10" /><Path d="M14 8l3 2v7a1.5 1.5 0 0 0 3 0V9l-3-3" /></>,
  cart: () => <><Path d="M3 4h2l2.5 11h10L20 8H6.2" /><Circle cx={9} cy={19} r={1.5} /><Circle cx={17} cy={19} r={1.5} /></>,
  map: () => <><Path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" /><Path d="M9 4v14M15 6v14" /></>,
  download: () => <Path d="M12 3v12M7 10l5 5 5-5M5 20h14" />,
  chat: () => <Path d="M4 20l1.5-4A8 8 0 1 1 9 19.3z" />,
  star: () => <Path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  coin: () => <><Circle cx={12} cy={12} r={9} /><Path d="M9 8h6M9 11h6M13 8c2 0 2 6-1 6H9l5 4" /></>,
  wrench: () => <Path d="M14.5 6.5a4 4 0 0 0 5 5L21 13l-8 8-3-3 8-8M9.5 17.5L4 12a4 4 0 0 1 5-5l1.5 1.5" />,
};
export type IconName = keyof typeof P;

export function Icon({ name, size = 22, color = colors.black, stroke = 2 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no">
      {P[name](color)}
    </Svg>
  );
}
