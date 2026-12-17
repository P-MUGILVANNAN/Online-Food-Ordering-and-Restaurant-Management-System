import mongoose, { Document, Schema } from 'mongoose';

export interface IFoodItem extends Document {
  name: string;
  slug: string;
  description: string;
  categoryId: mongoose.Types.ObjectId;
  branchIds: mongoose.Types.ObjectId[];
  images: string[];
  originalPriceMinor: number;
  sellingPriceMinor: number;
  dietaryType: 'veg' | 'non-veg' | 'vegan' | 'egg';
  spiceLevels: ('mild' | 'medium' | 'hot' | 'extra-hot')[];
  ingredientsList: string[];
  allergens: string[];
  nutrition?: {
    calories?: number;
    proteinGrams?: number;
    carbsGrams?: number;
    fatGrams?: number;
  };
  prepTimeMinutes: number;
  addonIds: mongoose.Types.ObjectId[];
  comboItems?: { foodItemId: mongoose.Types.ObjectId; quantity: number }[];
  isAvailable: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
  isChefSpecial: boolean;
  isTrending: boolean;
  averageRating: number;
  reviewCount: number;
  orderCount: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const foodItemSchema = new Schema<IFoodItem>(
  {
    name: { type: String, required: true, trim: true, index: 'text' },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, required: true, trim: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    branchIds: [{ type: Schema.Types.ObjectId, ref: 'Branch', index: true }],
    images: { type: [String], default: [] },
    originalPriceMinor: { type: Number, required: true, min: 0 },
    sellingPriceMinor: { type: Number, required: true, min: 0, index: true },
    dietaryType: {
      type: String,
      enum: ['veg', 'non-veg', 'vegan', 'egg'],
      default: 'veg',
      index: true,
    },
    spiceLevels: {
      type: [String],
      enum: ['mild', 'medium', 'hot', 'extra-hot'],
      default: ['mild', 'medium', 'hot'],
    },
    ingredientsList: { type: [String], default: [] },
    allergens: { type: [String], default: [] },
    nutrition: {
      calories: { type: Number, min: 0 },
      proteinGrams: { type: Number, min: 0 },
      carbsGrams: { type: Number, min: 0 },
      fatGrams: { type: Number, min: 0 },
    },
    prepTimeMinutes: { type: Number, default: 20, min: 1 },
    addonIds: [{ type: Schema.Types.ObjectId, ref: 'Addon' }],
    comboItems: [
      {
        foodItemId: { type: Schema.Types.ObjectId, ref: 'FoodItem', required: true },
        quantity: { type: Number, required: true, min: 1, default: 1 },
      },
    ],
    isAvailable: { type: Boolean, default: true, index: true },
    isFeatured: { type: Boolean, default: false, index: true },
    isBestSeller: { type: Boolean, default: false, index: true },
    isChefSpecial: { type: Boolean, default: false, index: true },
    isTrending: { type: Boolean, default: false, index: true },
    averageRating: { type: Number, default: 0, min: 0, max: 5, index: true },
    reviewCount: { type: Number, default: 0, min: 0 },
    orderCount: { type: Number, default: 0, min: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'foodItems' }
);

foodItemSchema.index({ name: 'text', description: 'text', ingredientsList: 'text' });

export const FoodItemModel = mongoose.model<IFoodItem>('FoodItem', foodItemSchema);
