import mongoose, { Document, Schema } from 'mongoose';

export interface IInvoice extends Document {
  invoiceNumber: string;
  orderId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  packagingChargeMinor: number;
  deliveryChargeMinor: number;
  totalMinor: number;
  taxRegistrationNumber?: string;
  issuedAt: Date;
  createdAt: Date;
}

const invoiceSchema = new Schema<IInvoice>(
  {
    invoiceNumber: { type: String, required: true, unique: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User' },
    subtotalMinor: { type: Number, required: true },
    discountMinor: { type: Number, default: 0 },
    taxMinor: { type: Number, default: 0 },
    packagingChargeMinor: { type: Number, default: 0 },
    deliveryChargeMinor: { type: Number, default: 0 },
    totalMinor: { type: Number, required: true },
    taxRegistrationNumber: { type: String },
    issuedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'invoices' }
);

export const InvoiceModel = mongoose.model<IInvoice>('Invoice', invoiceSchema);
