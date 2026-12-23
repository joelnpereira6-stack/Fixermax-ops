import { Linking } from 'react-native';
export async function downloadAndInstall(url: string, _versionCode?: number, _onProgress?: (p: number) => void): Promise<'installer' | 'needs_permission' | 'browser'> {
  await Linking.openURL(url);
  return 'browser';
}
