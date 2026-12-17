import mongoose, { Document, Schema } from 'mongoose';

export interface IShift extends Document {
  employeeId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  date: string;
  shiftType: 'Morning' | 'Afternoon' | 'Evening' | 'Night';
  startTime: string;
  endTime: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const shiftSchema = new Schema<IShift>(
  {
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    date: { type: String, required: true, index: true },
    shiftType: {
      type: String,
      enum: ['Morning', 'Afternoon', 'Evening', 'Night'],
      required: true,
    },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    notes: { type: String },
  },
  { timestamps: true, collection: 'shifts' }
);

export const ShiftModel = mongoose.model<IShift>('Shift', shiftSchema);
