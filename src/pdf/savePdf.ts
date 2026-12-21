import { exportPdf } from './exportPdf';

/** Web: the browser's print dialog, where "Save as PDF" saves it. */
export async function savePdfToPhone(html: string, name: string): Promise<string> {
  await exportPdf(html, name);
  return `${name}.pdf`;
}
