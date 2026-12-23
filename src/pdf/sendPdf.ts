import { exportPdf } from './exportPdf';
import { waLink } from '@/lib/whatsapp';

/** Web: open the chat with the message, and the print dialog so the PDF can be saved and attached. */
export async function sendPdfOnWhatsApp(html: string, name: string, phone: string | null | undefined, text: string): Promise<'whatsapp' | 'share'> {
  const link = waLink(phone, text);
  if (link) window.open(link, '_blank', 'noopener');
  await exportPdf(html, name);
  return link ? 'whatsapp' : 'share';
}
export async function pdfFile(): Promise<string> { throw new Error('Not available on the web'); }
