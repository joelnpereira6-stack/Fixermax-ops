import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Writes a text file (e.g. CSV) and opens the share sheet: WhatsApp, Gmail, Drive, Save to Files… */
export async function shareTextFile(name: string, text: string, mime: string): Promise<void> {
  const safe = name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Fixermax';
  const f = new File(Paths.cache, safe);
  if (f.exists) f.delete();
  f.create();
  f.write(text);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: safe });
}
