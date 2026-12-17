import PDFDocument from 'pdfkit';
import { BranchModel, InvoiceModel, IOrder, SettingsModel } from '../models';
import { fromMinorUnits } from '../utils/money';

export async function ensureInvoiceForOrder(order: IOrder) {
  let invoice = await InvoiceModel.findOne({ orderId: order._id });
  if (invoice) return invoice;

  const settings = await SettingsModel.findOne();
  const invoiceNumber = `INV-${order.orderNumber.replace('ORD-', '')}`;

  invoice = await InvoiceModel.create({
    invoiceNumber,
    orderId: order._id,
    branchId: order.branchId,
    customerId: order.customerId,
    subtotalMinor: order.subtotalMinor,
    discountMinor: order.discountMinor + order.loyaltyDiscountMinor,
    taxMinor: order.taxMinor,
    packagingChargeMinor: order.packagingChargeMinor,
    deliveryChargeMinor: order.deliveryChargeMinor,
    totalMinor: order.totalMinor,
    taxRegistrationNumber: settings?.taxRegistrationNumber,
    issuedAt: new Date(),
  });

  return invoice;
}

export async function generateInvoicePdfBuffer(order: IOrder): Promise<Buffer> {
  const invoice = await ensureInvoiceForOrder(order);
  const [branch, settings] = await Promise.all([
    BranchModel.findById(order.branchId),
    SettingsModel.findOne(),
  ]);

  const currency = settings?.currencySymbol || 'INR ';

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: 'A4' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc
      .fontSize(20)
      .fillColor('#EA580C')
      .text(settings?.restaurantName || 'SpiceCraft Kitchen', { align: 'left' });
    doc
      .fontSize(10)
      .fillColor('#4B5563')
      .text(
        branch
          ? `${branch.name} — ${branch.address.line1}, ${branch.address.city}, ${branch.address.state} ${branch.address.postalCode}`
          : 'Main Branch'
      );
    if (invoice.taxRegistrationNumber) {
      doc.text(`GSTIN / Tax ID: ${invoice.taxRegistrationNumber}`);
    }

    doc.moveDown(1);
    doc
      .fontSize(14)
      .fillColor('#1F2937')
      .text(`TAX INVOICE: ${invoice.invoiceNumber}`, { align: 'right' });
    doc
      .fontSize(10)
      .fillColor('#4B5563')
      .text(`Order #: ${order.orderNumber}`, { align: 'right' })
      .text(`Date: ${new Date(invoice.issuedAt).toLocaleString()}`, { align: 'right' })
      .text(`Order Type: ${order.orderType.toUpperCase()}`, { align: 'right' });

    doc.moveDown(1);
    doc.fontSize(11).fillColor('#1F2937').text('Billed To:');
    doc
      .fontSize(10)
      .fillColor('#4B5563')
      .text(`Name: ${order.customerInfo.name}`)
      .text(`Phone: ${order.customerInfo.phone}`);
    if (order.customerInfo.email) doc.text(`Email: ${order.customerInfo.email}`);
    if (order.deliveryAddress?.line1) {
      doc.text(
        `Address: ${order.deliveryAddress.line1}, ${order.deliveryAddress.city}, ${order.deliveryAddress.state} ${order.deliveryAddress.postalCode}`
      );
    }

    doc.moveDown(1);
    doc.moveTo(45, doc.y).lineTo(550, doc.y).stroke('#E5E7EB');
    doc.moveDown(0.5);

    // Table Header
    const startY = doc.y;
    doc.fontSize(10).fillColor('#1F2937');
    doc.text('Item', 45, startY, { width: 250 });
    doc.text('Qty', 300, startY, { width: 50, align: 'right' });
    doc.text('Unit Price', 360, startY, { width: 90, align: 'right' });
    doc.text('Total', 460, startY, { width: 90, align: 'right' });
    doc.moveDown(0.5);
    doc.moveTo(45, doc.y).lineTo(550, doc.y).stroke('#E5E7EB');
    doc.moveDown(0.5);

    // Items
    for (const item of order.items) {
      const rowY = doc.y;
      const addonText =
        item.addons && item.addons.length > 0
          ? ` (+ ${item.addons.map((a) => a.name).join(', ')})`
          : '';
      const label = `${item.name}${item.variationName ? ` (${item.variationName})` : ''}${addonText}`;

      doc.fontSize(9.5).fillColor('#374151');
      doc.text(label, 45, rowY, { width: 250 });
      doc.text(String(item.quantity), 300, rowY, { width: 50, align: 'right' });
      doc.text(`${currency}${fromMinorUnits(item.unitPriceMinor).toFixed(2)}`, 360, rowY, {
        width: 90,
        align: 'right',
      });
      doc.text(`${currency}${fromMinorUnits(item.totalPriceMinor).toFixed(2)}`, 460, rowY, {
        width: 90,
        align: 'right',
      });
      doc.moveDown(0.8);
    }

    doc.moveDown(0.5);
    doc.moveTo(45, doc.y).lineTo(550, doc.y).stroke('#E5E7EB');
    doc.moveDown(0.8);

    const addSummaryRow = (label: string, minor: number, bold = false) => {
      const y = doc.y;
      doc.fontSize(bold ? 11 : 10).fillColor(bold ? '#111827' : '#4B5563');
      doc.text(label, 330, y, { width: 120, align: 'right' });
      doc.text(`${currency}${fromMinorUnits(minor).toFixed(2)}`, 460, y, {
        width: 90,
        align: 'right',
      });
      doc.moveDown(0.5);
    };

    addSummaryRow('Subtotal:', order.subtotalMinor);
    if (order.discountMinor > 0) addSummaryRow('Coupon Discount:', -order.discountMinor);
    if (order.loyaltyDiscountMinor > 0)
      addSummaryRow('Loyalty Discount:', -order.loyaltyDiscountMinor);
    addSummaryRow('Taxes:', order.taxMinor);
    if (order.packagingChargeMinor > 0)
      addSummaryRow('Packaging:', order.packagingChargeMinor);
    if (order.deliveryChargeMinor > 0) addSummaryRow('Delivery:', order.deliveryChargeMinor);
    doc.moveDown(0.3);
    addSummaryRow('Total Payable:', order.totalMinor, true);

    doc.moveDown(1.5);
    doc
      .fontSize(9.5)
      .fillColor('#6B7280')
      .text(
        `Payment Method: ${order.paymentMethod.toUpperCase()}  |  Payment Status: ${order.paymentStatus}`
      );
    doc.text('Thank you for dining with SpiceCraft Kitchen!', { align: 'center' });

    doc.end();
  });
}
