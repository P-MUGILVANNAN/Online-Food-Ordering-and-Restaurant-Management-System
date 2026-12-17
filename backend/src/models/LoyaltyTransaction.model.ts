import mongoose, { Document, Schema } from 'mongoose';

export interface ILoyaltyTransaction extends Document {
  customerId: mongoose.Types.ObjectId;
  orderId?: mongoose.Types.ObjectId;
  type: 'earned' | 'redeemed' | 'expired' | 'adjusted';
  points: number;
  description: string;
  balanceAfter: number;
  createdAt: Date;
}

const loyaltyTransactionSchema = new Schema<ILoyaltyTransaction>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    type: { type: String, enum: ['earned', 'redeemed', 'expired', 'adjusted'], required: true },
    points: { type: Number, required: true },
    description: { type: String, required: true },
    balanceAfter: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, collection: 'loyaltyTransactions' }
);

export const LoyaltyTransactionModel = mongoose.model<ILoyaltyTransaction>(
  'LoyaltyTransaction',
  loyaltyTransactionSchema
);
