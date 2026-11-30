import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { COMPANY_ADDRESS, COMPANY_NAME, COMPANY_TAGLINE } from '@/utils/companyBrand';
import { preparePdfPrint } from '@/utils/pdfPrintStamp';
import { vendorDateTime, vendorLabel, vendorStatementTotals, type VendorStatementFilters, type VendorStatementRecord } from '@/lib/vendorStatement';
import type { VendorAccount } from '@/hooks/useVendorAccounts';

export function buildVendorStatementPdf(vendor: VendorAccount, rows: VendorStatementRecord[], filters: VendorStatementFilters) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const totals = vendorStatementTotals(rows);
  const money = (n: number) => `UGX ${n.toLocaleString('en-UG')}`;
  doc.setFontSize(17); doc.setFont('helvetica', 'bold'); doc.text(COMPANY_NAME, 14, 16);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  doc.text(COMPANY_TAGLINE, 14, 22); doc.text(COMPANY_ADDRESS, 14, 27);
  doc.setFontSize(14); doc.text('VENDOR ACCOUNT STATEMENT', 14, 37);
  doc.setFontSize(10);
  const heading = doc.splitTextToSize(`${vendor.name} | ${vendor.vendor_number} | ${vendor.phone || 'No phone'}${vendor.email ? ` | ${vendor.email}` : ''}`, 267);
  doc.text(heading, 14, 44);
  let y = 44 + heading.length * 5;
  const filterText = `Request / record date (Uganda): ${filters.from || 'Beginning'} to ${filters.to || 'Latest'} | Status: ${vendorLabel(filters.status)} | Type: ${vendorLabel(filters.type)} | Search: ${filters.search.trim() || 'None'}`;
  const lines = doc.splitTextToSize(filterText, 267);
  doc.setFontSize(8); doc.text(lines, 14, y); y += lines.length * 4 + 6;
  doc.text(`Records: ${rows.length} | Requested: ${money(totals.requested)} | Approved incl. charges: ${money(totals.approved)}`, 14, y);
  y += 5;
  doc.text(`Recorded paid incl. charges: ${money(totals.paid)} | Approved outstanding incl. charges: ${money(totals.outstanding)}`, 14, y);
  y += 5;
  doc.text('Saved account records; approvals are not proof of payment. Request dates are not payment dates.', 14, y);
  autoTable(doc, {
    startY: y + 5, margin: { left: 14, right: 14, bottom: 16 },
    styles: { fontSize: 7, cellPadding: 2, overflow: 'linebreak' },
    head: [['Date / reference', 'Item / service & type', 'Status', 'Requested', 'Approved*', 'Paid*', 'Outstanding*', 'Recorded approvals / payment']],
    body: rows.map(r => [
      `${vendorDateTime(r.date)}\n${r.reference}`, `${r.description || 'Not recorded'}\n${vendorLabel(r.type)}`,
      `${vendorLabel(r.status)}${r.paymentStatus ? `\nPayout: ${vendorLabel(r.paymentStatus)}` : ''}`,
      r.source === 'request' ? money(r.requested) : 'Not recorded', r.source === 'request' ? money(r.approved) : 'Not recorded',
      money(r.paid), r.source === 'request' ? money(r.outstanding) : 'Not recorded',
      [
        `Procurement: ${r.procurementBy || 'Not recorded'}${r.procurementDecision ? ` (${vendorLabel(r.procurementDecision)})` : ''}`,
        r.procurementDate ? `Reviewed: ${vendorDateTime(r.procurementDate)}` : '',
        `Admin: ${r.adminBy || 'Not recorded'}`, `Finance: ${r.financeBy || 'Not recorded'}`,
        r.initiatedBy ? `Initiated by: ${r.initiatedBy}` : '', `Method: ${vendorLabel(r.method)}`,
        r.paymentReference ? `Payment ref: ${r.paymentReference}` : '', r.notes ? `Notes: ${r.notes}` : '', r.rejection ? `Rejection: ${r.rejection}` : '',
      ].filter(Boolean).join('\n'),
    ]),
    columnStyles: { 0: { cellWidth: 37 }, 1: { cellWidth: 55 }, 2: { cellWidth: 23 }, 3: { cellWidth: 23 }, 4: { cellWidth: 23 }, 5: { cellWidth: 23 }, 6: { cellWidth: 23 } },
  });
  return doc;
}

export async function printVendorStatement(vendor: VendorAccount, rows: VendorStatementRecord[], filters: VendorStatementFilters) {
  const preview = window.open('', '_blank');
  if (!preview) throw new Error('Allow pop-ups to print the vendor statement.');
  preview.document.title = 'Preparing vendor statement';
  preview.document.body.textContent = 'Preparing verified vendor statement…';
  try {
    const doc = buildVendorStatementPdf(vendor, rows, filters);
    await preparePdfPrint(doc, `Vendor account statement ${vendor.vendor_number}`);
    doc.autoPrint();
    const url = String(doc.output('bloburl'));
    if (!preview.closed) preview.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (error) { preview.close(); throw error; }
}