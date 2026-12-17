import mongoose, { Document, Schema } from 'mongoose';
import { ORDER_STATUSES, OrderStatus } from './Order.model';

export interface IOrderStatusHistory extends Document {
  orderId: mongoose.Types.ObjectId;
  fromStatus?: OrderStatus;
  toStatus: OrderStatus;
  changedBy?: mongoose.Types.ObjectId;
  changedByRole?: string;
  note?: string;
  createdAt: Date;
}

const orderStatusHistorySchema = new Schema<IOrderStatusHistory>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    fromStatus: { type: String, enum: ORDER_STATUSES },
    toStatus: { type: String, enum: ORDER_STATUSES, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    changedByRole: { type: String },
    note: { type: String },
  },
  { timestamps: true, collection: 'orderStatusHistory' }
);

export const OrderStatusHistoryModel = mongoose.model<IOrderStatusHistory>(
  'OrderStatusHistory',
  orderStatusHistorySchema
);
