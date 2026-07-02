import PDFDocument from 'pdfkit';

export interface InvoicePdfData {
  invoiceNumber: string;
  clientName: string;
  clientEmail: string;
  clientCompany?: string;
  clientAddress?: string;
  issueDate: Date;
  dueDate: Date;
  status: string;
  lineItems: {
    description: string;
    quantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
  }[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  currency: string;
  notes?: string;
}

function formatMoney(cents: number, currency: string): string {
  return `${currency.toUpperCase()} ${(cents / 100).toFixed(2)}`;
}

export function generateInvoicePdf(data: InvoicePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).text('INVOICE', { align: 'right' });
    doc.fontSize(12).text(data.invoiceNumber, { align: 'right' });
    doc.moveDown();

    doc.fontSize(10).text(`Status: ${data.status.toUpperCase()}`);
    doc.text(`Issue date: ${data.issueDate.toISOString().split('T')[0]}`);
    doc.text(`Due date: ${data.dueDate.toISOString().split('T')[0]}`);
    doc.moveDown();

    doc.fontSize(12).text('Bill To:', { underline: true });
    doc.fontSize(10).text(data.clientName);
    if (data.clientCompany) doc.text(data.clientCompany);
    doc.text(data.clientEmail);
    if (data.clientAddress) doc.text(data.clientAddress);
    doc.moveDown();

    const tableTop = doc.y;
    doc.fontSize(10).text('Description', 50, tableTop);
    doc.text('Qty', 280, tableTop);
    doc.text('Unit', 330, tableTop);
    doc.text('Total', 420, tableTop);
    doc.moveTo(50, tableTop + 15).lineTo(550, tableTop + 15).stroke();

    let y = tableTop + 25;
    for (const item of data.lineItems) {
      doc.text(item.description, 50, y, { width: 220 });
      doc.text(String(item.quantity), 280, y);
      doc.text(formatMoney(item.unitPriceCents, data.currency), 330, y);
      doc.text(formatMoney(item.lineTotalCents, data.currency), 420, y);
      y += 20;
    }

    doc.moveDown(2);
    doc.text(`Subtotal: ${formatMoney(data.subtotalCents, data.currency)}`, { align: 'right' });
    doc.text(`Tax: ${formatMoney(data.taxCents, data.currency)}`, { align: 'right' });
    doc.fontSize(12).text(`Total: ${formatMoney(data.totalCents, data.currency)}`, { align: 'right' });

    if (data.notes) {
      doc.moveDown();
      doc.fontSize(10).text('Notes:', { underline: true });
      doc.text(data.notes);
    }

    doc.end();
  });
}
