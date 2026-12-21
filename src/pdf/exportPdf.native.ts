import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/** Renders the A4 page to a PDF and opens the share sheet (WhatsApp, Gmail, Files…). */
export async function exportPdf(html: string, title: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
  } else {
    await Print.printAsync({ uri });
  }
}
