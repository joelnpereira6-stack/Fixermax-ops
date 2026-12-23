import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

type Native = {
  sendFileToWhatsApp(fileUrl: string, phone: string, text: string, mimeType: string): 'ok' | 'no_whatsapp';
  installApk(fileUrl: string): 'ok' | 'needs_permission';
};

/** Android-only helpers. null on web, in tests, or on an older build without this module. */
export const FixermaxNative: Native | null = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('FixermaxNative') : null;
