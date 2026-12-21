/** Web: opens the browser's print dialog for the A4 page; choose "Save as PDF". */
export async function exportPdf(html: string, title: string): Promise<void> {
  if (typeof document === 'undefined') return;
  const frame = document.createElement('iframe');
  frame.setAttribute('title', title);
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html.replace('<title>', `<title>${title.replace(/</g, '')} — `));
  doc.close();
  await new Promise<void>((resolve) => {
    const go = () => setTimeout(resolve, 300);
    const fonts = (doc as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts?.ready) fonts.ready.then(go, go); else frame.onload = go;
    setTimeout(resolve, 2500); // never hang if fonts can't load
  });
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
  setTimeout(() => frame.remove(), 60_000);
}
