import * as Print from 'expo-print';
import { Directory, File } from 'expo-file-system';
import { authStorage } from '@/api/authStorage';

const KEY = 'fx.pdf.folder';

const safeName = (name: string) => `${name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Fixermax'}.pdf`;

/**
 * Saves the PDF into a folder on the phone. The first time, Android asks which folder (choose Downloads);
 * after that it saves there directly. Returns the file name.
 */
export async function savePdfToPhone(html: string, name: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  const bytes = await new File(uri).bytes();
  const fileName = safeName(name);
  const write = async (dir: Directory) => {
    const out = dir.createFile(fileName, 'application/pdf');
    await out.write(bytes);
  };
  const saved = authStorage?.getItem(KEY);
  if (saved) {
    try {
      await write(new Directory(saved));
      return fileName;
    } catch {
      authStorage?.removeItem(KEY); // folder removed or permission withdrawn: ask again
    }
  }
  const dir = await Directory.pickDirectoryAsync();
  authStorage?.setItem(KEY, dir.uri);
  await write(dir);
  return fileName;
}
