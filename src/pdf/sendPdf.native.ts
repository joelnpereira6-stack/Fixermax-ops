import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { FixermaxNative } from '../../modules/fixermax-native';
import { indianMobile } from '@/lib/whatsapp';

const safe = (s: string) => s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Fixermax';

/** Makes the PDF with a readable file name (e.g. "FXM-0007 APG Residency.pdf") in the app's cache. */
export async function pdfFile(html: string, name: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  const dest = new File(Paths.cache, `${safe(name)}.pdf`);
  await new File(uri).copy(dest, { overwrite: true });
  return dest.uri;
}

/**
 * Opens the customer's WhatsApp chat with the PDF attached and the message typed.
 * Falls back to the share menu if WhatsApp isn't installed or the number isn't a mobile.
 * Returns 'whatsapp' or 'share'.
 */
export async function sendPdfOnWhatsApp(html: string, name: string, phone: string | null | undefined, text: string): Promise<'whatsapp' | 'share'> {
  const file = await pdfFile(html, name);
  const to = indianMobile(phone);
  if (FixermaxNative && to && FixermaxNative.sendFileToWhatsApp(file, to, text, 'application/pdf') === 'ok') return 'whatsapp';
  await Sharing.shareAsync(file, { mimeType: 'application/pdf', dialogTitle: name, UTI: 'com.adobe.pdf' });
  return 'share';
}
