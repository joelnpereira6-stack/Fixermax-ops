import type { Doc } from '@/api/types';
import type { PdfDoc } from '@/pdf/documentHtml';

export function pdfFromDoc(d: Pick<Doc, 'kind' | 'number' | 'doc_date' | 'valid_until' | 'customer_name' | 'customer_phone' | 'customer_address' | 'lines' | 'discount_paise' | 'gst_percent' | 'notes' | 'payment_status' | 'payment_mode' | 'paid_paise'> & Partial<Pick<Doc, 'technician_name' | 'billed_by_name' | 'billed_by_role' | 'created_at'>>, extra: { technician?: string | null; serviceDate?: string | null } = {}): PdfDoc {
  return {
    kind: d.kind, number: d.number, date: d.doc_date, validUntil: d.valid_until,
    customer: { name: d.customer_name, phone: d.customer_phone, address: d.customer_address },
    lines: d.lines, discountPaise: d.discount_paise, gstPercent: d.gst_percent, notes: d.notes,
    payment: d.kind === 'invoice' ? { status: d.payment_status, mode: d.payment_mode, paidPaise: d.paid_paise } : undefined,
    technician: extra.technician ?? d.technician_name ?? null, serviceDate: extra.serviceDate,
    billedBy: d.billed_by_name ? { name: d.billed_by_name, role: d.billed_by_role ?? null, at: d.created_at ?? null } : null,
  };
}
