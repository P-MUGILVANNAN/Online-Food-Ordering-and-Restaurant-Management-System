import mongoose, { Document, Schema } from 'mongoose';

export interface ISupplier extends Document {
  name: string;
  contactPerson: string;
  phone: string;
  email?: string;
  address: string;
  gstNumber?: string;
  suppliedIngredientIds: mongoose.Types.ObjectId[];
  outstandingBalanceMinor: number;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const supplierSchema = new Schema<ISupplier>(
  {
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    address: { type: String, required: true },
    gstNumber: { type: String },
    suppliedIngredientIds: [{ type: Schema.Types.ObjectId, ref: 'Ingredient' }],
    outstandingBalanceMinor: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'suppliers' }
);

export const SupplierModel = mongoose.model<ISupplier>('Supplier', supplierSchema);
