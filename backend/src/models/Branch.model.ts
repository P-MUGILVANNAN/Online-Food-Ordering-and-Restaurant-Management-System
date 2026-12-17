import mongoose, { Document, Schema } from 'mongoose';

export interface IBranch extends Document {
  name: string;
  code: string;
  address: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  location?: {
    latitude: number;
    longitude: number;
  };
  phone: string;
  email: string;
  openingTime: string;
  closingTime: string;
  deliveryServiceAreas: string[];
  deliveryChargeMinor: number;
  freeDeliveryThresholdMinor: number;
  minOrderAmountMinor: number;
  packagingChargeMinor: number;
  taxRatePercent: number;
  managerId?: mongoose.Types.ObjectId;
  managerName?: string;
  isActive: boolean;
  isTemporarilyClosed: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const branchSchema = new Schema<IBranch>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    address: {
      line1: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: true },
      country: { type: String, default: 'India' },
    },
    location: {
      latitude: { type: Number },
      longitude: { type: Number },
    },
    phone: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    openingTime: { type: String, default: '09:00' },
    closingTime: { type: String, default: '23:00' },
    deliveryServiceAreas: { type: [String], default: [] },
    deliveryChargeMinor: { type: Number, default: 4000, min: 0 },
    freeDeliveryThresholdMinor: { type: Number, default: 49900, min: 0 },
    minOrderAmountMinor: { type: Number, default: 14900, min: 0 },
    packagingChargeMinor: { type: Number, default: 2000, min: 0 },
    taxRatePercent: { type: Number, default: 5, min: 0, max: 50 },
    managerId: { type: Schema.Types.ObjectId, ref: 'User' },
    managerName: { type: String, trim: true },
    isActive: { type: Boolean, default: true, index: true },
    isTemporarilyClosed: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'branches' }
);

export const BranchModel = mongoose.model<IBranch>('Branch', branchSchema);
