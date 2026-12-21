import { Pressable, View, useWindowDimensions } from 'react-native';
import { Slot, router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, radius } from '@/theme/tokens';
import { ROLE_LABEL } from '@/domain/roles';
import type { Profile } from '@/api/types';
import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';
import { T } from './Text';

export type NavItem = { href: string; label: string; icon: IconName };
export const WIDE = 1024;

function isActive(path: string, href: string, all: NavItem[]) {
  // longest matching href wins, so /admin doesn't light up for /admin/jobs
  const matches = all.filter((n) => path === n.href || path.startsWith(n.href + '/'));
  const best = matches.sort((x, y) => y.href.length - x.href.length)[0];
  return best?.href === href;
}

export function AppShell({ items, phoneItems, me, onSignOut, hideBar }: { items: NavItem[]; phoneItems?: NavItem[]; me: Profile; onSignOut: () => void; hideBar?: (path: string) => boolean }) {
  const { width } = useWindowDimensions();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (width >= WIDE) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        <View style={{ width: 248, backgroundColor: colors.black, paddingVertical: 28, paddingHorizontal: 18, gap: 28 }}>
          <Logo variant="reverse" width={190} />
          <View accessibilityRole="menu" style={{ gap: 4 }}>
            {items.map((n) => {
              const on = isActive(path, n.href, items);
              return (
                <Pressable key={n.href} accessibilityRole="menuitem" accessibilityState={{ selected: on }} onPress={() => router.navigate(n.href as never)}
                  style={({ pressed }) => ({ height: 44, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: on ? colors.yellow : pressed ? '#222' : 'transparent' })}>
                  <Icon name={n.icon} size={20} color={on ? colors.black : '#C9C9C5'} />
                  <T style={{ color: on ? colors.black : '#C9C9C5', fontFamily: on ? fonts.bodyBold : fonts.bodyMedium }}>{n.label}</T>
                </Pressable>
              );
            })}
          </View>
          <View style={{ marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 38, height: 38, borderRadius: 999, backgroundColor: '#2A2A2A', alignItems: 'center', justifyContent: 'center' }}>
              <T v="bodyBold" style={{ color: colors.white }}>{me.full_name.slice(0, 1).toUpperCase()}</T>
            </View>
            <View style={{ flex: 1 }}>
              <T v="bodyBold" style={{ color: colors.white }} numberOfLines={1}>{me.full_name}</T>
              <T v="small" style={{ color: '#9A9A96' }}>{ROLE_LABEL[me.role]}</T>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Sign out" onPress={onSignOut} hitSlop={8}>
              <Icon name="logout" size={20} color="#C9C9C5" />
            </Pressable>
          </View>
        </View>
        <View style={{ flex: 1 }}><Slot /></View>
      </View>
    );
  }
  const bar = phoneItems ?? items;
  if (hideBar?.(path)) return <View style={{ flex: 1, backgroundColor: colors.bg }}><Slot /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}><Slot /></View>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 10) + 4, paddingHorizontal: 8 }}>
        {bar.map((n) => {
          const on = isActive(path, n.href, bar);
          return (
            <Pressable key={n.href} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={n.label}
              onPress={() => router.navigate(n.href as never)} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <View style={{ width: 52, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.yellow : 'transparent' }}>
                <Icon name={n.icon} size={22} color={on ? colors.black : '#8A8A86'} />
              </View>
              <T style={{ fontSize: 11, fontFamily: on ? fonts.bodyBold : fonts.bodyMedium, color: on ? colors.black : '#8A8A86' }}>{n.label}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
