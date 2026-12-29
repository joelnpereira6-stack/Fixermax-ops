import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export type WhatsAppApp = 'com.whatsapp' | 'com.whatsapp.w4b';

type Native = {
  sendFileToWhatsApp(fileUrl: string, phone: string, text: string, mimeType: string): 'ok' | 'no_whatsapp';
  whatsAppApps(): WhatsAppApp[];
  /** fileUrl '' sends the message without a picture. */
  openWhatsAppChat(app: WhatsAppApp, fileUrl: string, phone: string, text: string): 'ok' | 'no_whatsapp';
  installApk(fileUrl: string): 'ok' | 'needs_permission';
};

/** Android-only helpers. null on web, in tests, or on an older build without this module. */
export const FixermaxNative: Native | null = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('FixermaxNative') : null;
