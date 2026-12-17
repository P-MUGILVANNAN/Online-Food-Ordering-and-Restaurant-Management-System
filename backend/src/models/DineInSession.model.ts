import mongoose, { Document, Schema } from 'mongoose';

export interface IDineInSession extends Document {
  sessionToken: string;
  branchId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  guestName?: string;
  guestPhone?: string;
  guestCount: number;
  orderIds: mongoose.Types.ObjectId[];
  status: 'active' | 'bill_requested' | 'closed';
  startedAt: Date;
  closedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const dineInSessionSchema = new Schema<IDineInSession>(
  {
    sessionToken: { type: String, required: true, unique: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    tableId: { type: Schema.Types.ObjectId, ref: 'Table', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User' },
    guestName: { type: String },
    guestPhone: { type: String },
    guestCount: { type: Number, default: 2, min: 1 },
    orderIds: [{ type: Schema.Types.ObjectId, ref: 'Order' }],
    status: {
      type: String,
      enum: ['active', 'bill_requested', 'closed'],
      default: 'active',
      index: true,
    },
    startedAt: { type: Date, default: Date.now },
    closedAt: { type: Date },
  },
  { timestamps: true, collection: 'dineInSessions' }
);

export const DineInSessionModel = mongoose.model<IDineInSession>(
  'DineInSession',
  dineInSessionSchema
);
