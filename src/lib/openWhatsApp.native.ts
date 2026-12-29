import { Linking } from 'react-native';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { FixermaxNative, type WhatsAppApp } from '../../modules/fixermax-native';
import { indianMobile, waLink } from './whatsapp';

/** WhatsApp apps on this phone. Empty when there is none (or not Android). */
export const whatsAppApps = (): WhatsAppApp[] => FixermaxNative?.whatsAppApps() ?? [];

/**
 * Opens the customer's chat with the picture attached and the message typed; the person presses Send.
 * 'share': WhatsApp is not on this phone, so the normal share menu or the web link opened instead.
 */
export async function openWhatsAppChat(p: { app: WhatsAppApp | null; phone: string; text: string; image: string | null }): Promise<'whatsapp' | 'share'> {
  const to = indianMobile(p.phone);
  if (FixermaxNative && p.app && to && FixermaxNative.openWhatsAppChat(p.app, p.image ?? '', to, p.text) === 'ok') return 'whatsapp';
  if (p.image) await Sharing.shareAsync(p.image, { mimeType: 'image/jpeg' });
  else await Linking.openURL(waLink(p.phone, p.text) ?? `https://wa.me/?text=${encodeURIComponent(p.text)}`);
  return 'share';
}

/** Saved poster as a file on the phone. Downloaded once, then reused for every customer. */
export async function posterFile(path: string, url: string): Promise<string> {
  const f = new File(Paths.cache, `poster-${path.replace(/[^\w.-]/g, '-')}`);
  if (f.exists && f.size > 0) return f.uri;
  const part = new File(Paths.cache, `part-${path.replace(/[^\w.-]/g, '-')}`);
  await File.downloadFileAsync(url, part, { idempotent: true });
  await part.copy(f, { overwrite: true });
  return f.uri;
}
