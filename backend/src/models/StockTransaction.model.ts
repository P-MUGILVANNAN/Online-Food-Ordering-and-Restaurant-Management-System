import mongoose, { Document, Schema } from 'mongoose';

export interface IStockTransaction extends Document {
  branchId: mongoose.Types.ObjectId;
  ingredientId: mongoose.Types.ObjectId;
  type: 'stock_in' | 'stock_out' | 'reserve' | 'release' | 'wastage' | 'adjustment';
  quantity: number;
  balanceAfter: number;
  orderId?: mongoose.Types.ObjectId;
  purchaseOrderId?: mongoose.Types.ObjectId;
  idempotencyKey?: string;
  reason?: string;
  performedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const stockTransactionSchema = new Schema<IStockTransaction>(
  {
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    ingredientId: { type: Schema.Types.ObjectId, ref: 'Ingredient', required: true, index: true },
    type: {
      type: String,
      enum: ['stock_in', 'stock_out', 'reserve', 'release', 'wastage', 'adjustment'],
      required: true,
      index: true,
    },
    quantity: { type: Number, required: true },
    balanceAfter: { type: Number, required: true, min: 0 },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    purchaseOrderId: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder' },
    idempotencyKey: { type: String, sparse: true, unique: true },
    reason: { type: String },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'stockTransactions' }
);

export const StockTransactionModel = mongoose.model<IStockTransaction>(
  'StockTransaction',
  stockTransactionSchema
);
