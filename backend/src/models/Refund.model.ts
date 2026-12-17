import mongoose, { Document, Schema } from 'mongoose';

export interface IRefund extends Document {
  paymentId: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  amountMinor: number;
  reason: string;
  status: 'Refund Pending' | 'Refunded' | 'Failed';
  gatewayRefundId?: string;
  processedBy?: mongoose.Types.ObjectId;
  processedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const refundSchema = new Schema<IRefund>(
  {
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User' },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    amountMinor: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true },
    status: {
      type: String,
      enum: ['Refund Pending', 'Refunded', 'Failed'],
      default: 'Refund Pending',
      index: true,
    },
    gatewayRefundId: { type: String },
    processedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    processedAt: { type: Date },
  },
  { timestamps: true, collection: 'refunds' }
);

export const RefundModel = mongoose.model<IRefund>('Refund', refundSchema);
