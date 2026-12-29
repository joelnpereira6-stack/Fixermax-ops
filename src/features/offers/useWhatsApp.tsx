import { useRef, useState } from 'react';
import { authStorage } from '@/api/authStorage';
import { openWhatsAppChat, whatsAppApps } from '@/lib/openWhatsApp';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { T } from '@/ui/Text';
import type { WhatsAppApp } from '../../../modules/fixermax-native';

const KEY = 'fixermax.whatsapp-app';
const LABEL: Record<WhatsAppApp, string> = { 'com.whatsapp': 'WhatsApp', 'com.whatsapp.w4b': 'WhatsApp Business' };

/** Sends through the phone's WhatsApp. With both WhatsApp apps installed it asks once which one, and remembers it on this phone. */
export function useWhatsApp() {
  const [apps] = useState(whatsAppApps);
  const [app, setApp] = useState<WhatsAppApp | null>(() => {
    const saved = authStorage?.getItem(KEY) as WhatsAppApp | null | undefined;
    return saved && apps.includes(saved) ? saved : apps.length === 1 ? apps[0] : null;
  });
  const [asking, setAsking] = useState(false);
  const answer = useRef<((a: WhatsAppApp | null) => void) | null>(null);
  const ask = () => new Promise<WhatsAppApp | null>((resolve) => { answer.current = resolve; setAsking(true); });
  const pick = (a: WhatsAppApp | null) => {
    setAsking(false);
    if (a) { setApp(a); authStorage?.setItem(KEY, a); }
    answer.current?.(a);
    answer.current = null;
  };
  /** before: runs once the app is known, just before WhatsApp opens; return false to stop. Resolves false when nothing opened. */
  const send = async (p: { phone: string; text: string; image: string | null }, before?: () => Promise<boolean>): Promise<false | 'whatsapp' | 'share'> => {
    let use = app;
    if (!use && apps.length > 1) { use = await ask(); if (!use) return false; }
    if (before && !(await before())) return false;
    return openWhatsAppChat({ ...p, app: use });
  };
  const chooser = (
    <Sheet visible={asking} onClose={() => pick(null)} title="Send from which WhatsApp?">
      <T v="muted">This phone has both. Your choice is remembered on this phone.</T>
      {apps.map((a) => <Button key={a} title={LABEL[a]} icon="chat" kind="secondary" onPress={() => pick(a)} testID={`wa-${a}`} />)}
    </Sheet>
  );
  return { send, chooser, appLabel: app && apps.length > 1 ? LABEL[app] : null, change: () => { ask(); } };
}
