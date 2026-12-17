import mongoose, { Document, Schema } from 'mongoose';

export interface IExpense extends Document {
  branchId: mongoose.Types.ObjectId;
  category:
    | 'ingredients'
    | 'salary'
    | 'electricity'
    | 'rent'
    | 'maintenance'
    | 'delivery'
    | 'marketing'
    | 'other';
  title: string;
  description?: string;
  amountMinor: number;
  expenseDate: Date;
  recordedBy: mongoose.Types.ObjectId;
  referenceNumber?: string;
  createdAt: Date;
  updatedAt: Date;
}

const expenseSchema = new Schema<IExpense>(
  {
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    category: {
      type: String,
      enum: [
        'ingredients',
        'salary',
        'electricity',
        'rent',
        'maintenance',
        'delivery',
        'marketing',
        'other',
      ],
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String },
    amountMinor: { type: Number, required: true, min: 0 },
    expenseDate: { type: Date, required: true, index: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    referenceNumber: { type: String },
  },
  { timestamps: true, collection: 'expenses' }
);

export const ExpenseModel = mongoose.model<IExpense>('Expense', expenseSchema);
