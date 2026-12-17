import mongoose, { Document, Schema } from 'mongoose';

export interface IPurchaseOrder extends Document {
  poNumber: string;
  branchId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  items: {
    ingredientId: mongoose.Types.ObjectId;
    quantity: number;
    unitPriceMinor: number;
    totalMinor: number;
    batchNumber?: string;
    expiryDate?: Date;
  }[];
  totalAmountMinor: number;
  paidAmountMinor: number;
  paymentStatus: 'Unpaid' | 'Partial' | 'Paid';
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Received' | 'Cancelled';
  invoiceUrl?: string;
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
  approvedBy?: mongoose.Types.ObjectId;
  receivedBy?: mongoose.Types.ObjectId;
  receivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const purchaseOrderSchema = new Schema<IPurchaseOrder>(
  {
    poNumber: { type: String, required: true, unique: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    items: [
      {
        ingredientId: { type: Schema.Types.ObjectId, ref: 'Ingredient', required: true },
        quantity: { type: Number, required: true, min: 0.01 },
        unitPriceMinor: { type: Number, required: true, min: 0 },
        totalMinor: { type: Number, required: true, min: 0 },
        batchNumber: { type: String },
        expiryDate: { type: Date },
      },
    ],
    totalAmountMinor: { type: Number, required: true, min: 0 },
    paidAmountMinor: { type: Number, default: 0, min: 0 },
    paymentStatus: { type: String, enum: ['Unpaid', 'Partial', 'Paid'], default: 'Unpaid' },
    status: {
      type: String,
      enum: ['Draft', 'Pending Approval', 'Approved', 'Received', 'Cancelled'],
      default: 'Pending Approval',
      index: true,
    },
    invoiceUrl: { type: String },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    receivedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    receivedAt: { type: Date },
  },
  { timestamps: true, collection: 'purchaseOrders' }
);

export const PurchaseOrderModel = mongoose.model<IPurchaseOrder>(
  'PurchaseOrder',
  purchaseOrderSchema
);
