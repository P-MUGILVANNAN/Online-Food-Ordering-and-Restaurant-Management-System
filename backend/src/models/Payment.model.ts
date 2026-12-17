import mongoose, { Document, Schema } from 'mongoose';

export interface IPayment extends Document {
  orderId: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  amountMinor: number;
  currency: string;
  method: 'cod' | 'razorpay' | 'upi' | 'card';
  status: 'Pending' | 'Paid' | 'Failed' | 'Refund Pending' | 'Refunded' | 'Partially Refunded';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  gatewaySignature?: string;
  receiptNumber: string;
  failureReason?: string;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    amountMinor: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    method: { type: String, enum: ['cod', 'razorpay', 'upi', 'card'], required: true },
    status: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Refund Pending', 'Refunded', 'Partially Refunded'],
      default: 'Pending',
      index: true,
    },
    gatewayOrderId: { type: String, index: true },
    gatewayPaymentId: { type: String, index: true },
    gatewaySignature: { type: String },
    receiptNumber: { type: String, required: true, unique: true },
    failureReason: { type: String },
    paidAt: { type: Date },
  },
  { timestamps: true, collection: 'payments' }
);

export const PaymentModel = mongoose.model<IPayment>('Payment', paymentSchema);
