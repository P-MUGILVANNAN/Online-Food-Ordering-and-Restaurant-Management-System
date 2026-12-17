import mongoose, { Document, Schema } from 'mongoose';

export interface IPromotion extends Document {
  title: string;
  subtitle?: string;
  badgeText?: string;
  imageUrl: string;
  ctaText?: string;
  ctaLink?: string;
  couponCode?: string;
  type: 'hero' | 'offer' | 'festival' | 'combo';
  branchIds: mongoose.Types.ObjectId[];
  displayOrder: number;
  startDate: Date;
  endDate: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const promotionSchema = new Schema<IPromotion>(
  {
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, trim: true },
    badgeText: { type: String, trim: true },
    imageUrl: { type: String, required: true },
    ctaText: { type: String, default: 'Order Now' },
    ctaLink: { type: String, default: '/menu' },
    couponCode: { type: String, uppercase: true },
    type: { type: String, enum: ['hero', 'offer', 'festival', 'combo'], default: 'hero' },
    branchIds: [{ type: Schema.Types.ObjectId, ref: 'Branch' }],
    displayOrder: { type: Number, default: 0 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'promotions' }
);

export const PromotionModel = mongoose.model<IPromotion>('Promotion', promotionSchema);
