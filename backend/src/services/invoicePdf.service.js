import PDFDocument from 'pdfkit';

// The standard PDF fonts have no rupee sign, so amounts are written as "Rs".
const money = (n) => `Rs ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const BRAND = '#059669';
const GREY = '#6b7280';
const DARK = '#111827';

/**
 * Builds the tax invoice as a PDF and returns the PDFDocument stream
 * (pipe it to the HTTP response).
 */
export const buildInvoicePdf = (invoice, order) => {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Invoice ${invoice.invoiceNumber}`, Author: 'Smart E-Bag' } });
  const left = 50;
  const right = doc.page.width - 50;

  // Header
  doc.fillColor(BRAND).fontSize(24).font('Helvetica-Bold').text('Smart E-Bag', left, 50);
  doc.fillColor(GREY).fontSize(9).font('Helvetica').text('Autonomous cashierless supermarket', left, 78);
  doc.fillColor(DARK).fontSize(20).font('Helvetica-Bold').text('TAX INVOICE', left, 50, { width: right - left, align: 'right' });
  doc.fillColor(GREY).fontSize(10).font('Helvetica')
    .text(invoice.invoiceNumber, left, 76, { width: right - left, align: 'right' });

  doc.moveTo(left, 100).lineTo(right, 100).strokeColor('#e5e7eb').stroke();

  // Meta
  const date = new Date(invoice.createdAt || Date.now());
  let y = 118;
  const meta = (label, value, x, yy) => {
    doc.fillColor(GREY).fontSize(8).font('Helvetica-Bold').text(label.toUpperCase(), x, yy);
    doc.fillColor(DARK).fontSize(11).font('Helvetica').text(String(value || '-'), x, yy + 12, { width: 240 });
  };
  meta('Billed to', invoice.customerName, left, y);
  meta('Email', invoice.customerEmail, left, y + 40);
  meta('Order number', order?.orderNumber, 320, y);
  meta('Date', date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }), 320, y + 40);
  meta('Payment method', invoice.paymentMethod, left, y + 80);
  meta('Bag', order?.bagId, 320, y + 80);

  // Items table
  y = 250;
  doc.rect(left, y, right - left, 24).fill('#f3f4f6');
  doc.fillColor(GREY).fontSize(8).font('Helvetica-Bold');
  doc.text('#', left + 8, y + 8, { width: 20 });
  doc.text('ITEM', left + 32, y + 8, { width: 230 });
  doc.text('RFID TAG', left + 270, y + 8, { width: 120 });
  doc.text('AMOUNT', left + 390, y + 8, { width: right - left - 398, align: 'right' });
  y += 30;

  doc.font('Helvetica').fontSize(10).fillColor(DARK);
  (invoice.items || []).forEach((item, i) => {
    if (y > doc.page.height - 190) {
      doc.addPage();
      y = 60;
    }
    doc.fillColor(GREY).text(String(i + 1), left + 8, y, { width: 20 });
    doc.fillColor(DARK).text(item.name, left + 32, y, { width: 230 });
    doc.fillColor(GREY).fontSize(8).text(item.rfidTag || '-', left + 270, y + 1, { width: 120 });
    doc.fillColor(DARK).fontSize(10).text(money(item.price), left + 390, y, { width: right - left - 398, align: 'right' });
    y += 22;
    doc.moveTo(left, y - 5).lineTo(right, y - 5).strokeColor('#f3f4f6').stroke();
  });

  // Totals
  y += 10;
  if (y > doc.page.height - 150) {
    doc.addPage();
    y = 60;
  }
  const row = (label, value, bold = false) => {
    doc.fillColor(bold ? DARK : GREY).font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 13 : 10);
    doc.text(label, 330, y, { width: 100 });
    doc.text(value, 430, y, { width: right - 430, align: 'right' });
    y += bold ? 24 : 18;
  };
  row('Subtotal', money(invoice.subtotal));
  row('Tax (5%)', money(invoice.tax));
  doc.moveTo(330, y).lineTo(right, y).strokeColor('#d1d5db').stroke();
  y += 8;
  doc.fillColor(BRAND);
  row('Total paid', money(invoice.totalAmount), true);

  // Status + footer
  doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(10).text(`Status: ${invoice.status || 'PAID'}`, left, y - 20);
  doc.fillColor(GREY).font('Helvetica').fontSize(8)
    .text('Thank you for shopping with Smart E-Bag. This is a computer-generated invoice and needs no signature.',
      left, doc.page.height - 70, { width: right - left, align: 'center' });

  doc.end();
  return doc;
};
