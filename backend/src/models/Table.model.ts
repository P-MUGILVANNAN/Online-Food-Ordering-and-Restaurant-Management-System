import mongoose, { Document, Schema } from 'mongoose';

export interface ITable extends Document {
  branchId: mongoose.Types.ObjectId;
  tableNumber: string;
  capacity: number;
  floorZone: string;
  status: 'Available' | 'Reserved' | 'Occupied' | 'Cleaning' | 'Unavailable';
  qrToken: string;
  qrCodeDataUrl?: string;
  position?: { x: number; y: number };
  currentSessionId?: mongoose.Types.ObjectId;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const tableSchema = new Schema<ITable>(
  {
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    tableNumber: { type: String, required: true, trim: true },
    capacity: { type: Number, required: true, min: 1, max: 24 },
    floorZone: { type: String, default: 'Main Hall' },
    status: {
      type: String,
      enum: ['Available', 'Reserved', 'Occupied', 'Cleaning', 'Unavailable'],
      default: 'Available',
      index: true,
    },
    qrToken: { type: String, required: true, unique: true, index: true },
    qrCodeDataUrl: { type: String },
    position: {
      x: { type: Number, default: 0 },
      y: { type: Number, default: 0 },
    },
    currentSessionId: { type: Schema.Types.ObjectId, ref: 'DineInSession' },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'tables' }
);

tableSchema.index({ branchId: 1, tableNumber: 1 }, { unique: true });

export const TableModel = mongoose.model<ITable>('Table', tableSchema);
