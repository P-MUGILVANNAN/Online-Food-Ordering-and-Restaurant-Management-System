import mongoose, { Document, Schema } from 'mongoose';

export interface ICustomerProfile extends Document {
  userId: mongoose.Types.ObjectId;
  dietaryPreferences: ('veg' | 'non-veg' | 'vegan' | 'jain' | 'gluten-free')[];
  loyaltyPoints: number;
  totalOrdersCount: number;
  totalSpentMinor: number;
  favoriteBranchId?: mongoose.Types.ObjectId;
  dateOfBirth?: Date;
  notes?: string;
  complaints: {
    subject: string;
    message: string;
    status: 'open' | 'in_review' | 'resolved';
    resolution?: string;
    createdAt: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const customerProfileSchema = new Schema<ICustomerProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    dietaryPreferences: {
      type: [String],
      enum: ['veg', 'non-veg', 'vegan', 'jain', 'gluten-free'],
      default: [],
    },
    loyaltyPoints: { type: Number, default: 0, min: 0 },
    totalOrdersCount: { type: Number, default: 0, min: 0 },
    totalSpentMinor: { type: Number, default: 0, min: 0 },
    favoriteBranchId: { type: Schema.Types.ObjectId, ref: 'Branch' },
    dateOfBirth: { type: Date },
    notes: { type: String, maxlength: 500 },
    complaints: [
      {
        subject: { type: String, required: true },
        message: { type: String, required: true },
        status: { type: String, enum: ['open', 'in_review', 'resolved'], default: 'open' },
        resolution: { type: String },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true, collection: 'customerProfiles' }
);

export const CustomerProfileModel = mongoose.model<ICustomerProfile>(
  'CustomerProfile',
  customerProfileSchema
);
