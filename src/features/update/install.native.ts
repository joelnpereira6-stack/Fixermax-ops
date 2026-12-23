import { Linking } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { FixermaxNative } from '../../../modules/fixermax-native';

/**
 * Downloads the new APK inside the app (progress 0..1), then opens Android's installer.
 * Returns 'installer', 'needs_permission' (the "Install unknown apps" switch was opened) or 'browser' (older build fallback).
 */
export async function downloadAndInstall(url: string, versionCode: number, onProgress: (p: number) => void): Promise<'installer' | 'needs_permission' | 'browser'> {
  if (!FixermaxNative) { await Linking.openURL(url); return 'browser'; }
  const dest = new File(Paths.cache, `fixermax-${versionCode}.apk`);
  if (!dest.exists) {
    const part = new File(Paths.cache, `fixermax-${versionCode}.part.apk`);
    if (part.exists) await part.delete();
    const task = File.createDownloadTask(url, part, { onProgress: ({ bytesWritten, totalBytes }) => totalBytes > 0 && onProgress(bytesWritten / totalBytes) });
    await task.downloadAsync();
    await part.move(dest);
  }
  onProgress(1);
  return FixermaxNative.installApk(dest.uri) === 'ok' ? 'installer' : 'needs_permission';
}
