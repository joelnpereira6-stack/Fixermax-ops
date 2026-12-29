import type { WhatsAppApp } from '../../modules/fixermax-native';
import { waLink } from './whatsapp';

export const whatsAppApps = (): WhatsAppApp[] => [];

/** Web: opens the chat with the message. A browser cannot attach a picture to a chat, so the poster opens in its own tab to save and attach. */
export async function openWhatsAppChat(p: { app: WhatsAppApp | null; phone: string; text: string; image: string | null }): Promise<'whatsapp' | 'share'> {
  if (p.image) window.open(p.image, '_blank', 'noopener');
  window.open(waLink(p.phone, p.text) ?? `https://wa.me/?text=${encodeURIComponent(p.text)}`, '_blank', 'noopener');
  return 'whatsapp';
}
export async function posterFile(_path: string, url: string): Promise<string> { return url; }
