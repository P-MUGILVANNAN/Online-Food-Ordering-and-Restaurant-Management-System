import mongoose, { Document, Schema } from 'mongoose';

export interface IAddon extends Document {
  name: string;
  category: 'topping' | 'extra-ingredient' | 'sauce' | 'beverage' | 'side';
  priceMinor: number;
  isVeg: boolean;
  isAvailable: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const addonSchema = new Schema<IAddon>(
  {
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['topping', 'extra-ingredient', 'sauce', 'beverage', 'side'],
      default: 'topping',
    },
    priceMinor: { type: Number, required: true, min: 0 },
    isVeg: { type: Boolean, default: true },
    isAvailable: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'addons' }
);

export const AddonModel = mongoose.model<IAddon>('Addon', addonSchema);
