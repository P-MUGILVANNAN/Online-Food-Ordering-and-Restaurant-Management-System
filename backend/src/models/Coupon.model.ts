import mongoose, { Document, Schema } from 'mongoose';

export interface ICoupon extends Document {
  code: string;
  title: string;
  description?: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number; // percentage (0-100) or minor units for fixed
  maxDiscountMinor?: number;
  minOrderMinor: number;
  firstOrderOnly: boolean;
  applicableCategoryIds: mongoose.Types.ObjectId[];
  applicableBranchIds: mongoose.Types.ObjectId[];
  usageLimit: number;
  usedCount: number;
  perUserLimit: number;
  startDate: Date;
  expiryDate: Date;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const couponSchema = new Schema<ICoupon>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    title: { type: String, required: true },
    description: { type: String },
    discountType: { type: String, enum: ['percentage', 'fixed'], required: true },
    discountValue: { type: Number, required: true, min: 1 },
    maxDiscountMinor: { type: Number, min: 0 },
    minOrderMinor: { type: Number, default: 0, min: 0 },
    firstOrderOnly: { type: Boolean, default: false },
    applicableCategoryIds: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
    applicableBranchIds: [{ type: Schema.Types.ObjectId, ref: 'Branch' }],
    usageLimit: { type: Number, default: 1000, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    perUserLimit: { type: Number, default: 5, min: 1 },
    startDate: { type: Date, required: true },
    expiryDate: { type: Date, required: true, index: true },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'coupons' }
);

export const CouponModel = mongoose.model<ICoupon>('Coupon', couponSchema);
