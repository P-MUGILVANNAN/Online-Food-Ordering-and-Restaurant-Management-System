import mongoose, { Document, Schema } from 'mongoose';

export interface IIngredient extends Document {
  name: string;
  sku: string;
  category: string;
  unit: 'grams' | 'kg' | 'ml' | 'liters' | 'pieces' | 'packets';
  defaultMinStock: number;
  costPerUnitMinor: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ingredientSchema = new Schema<IIngredient>(
  {
    name: { type: String, required: true, trim: true, index: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    category: { type: String, required: true, trim: true, index: true },
    unit: {
      type: String,
      enum: ['grams', 'kg', 'ml', 'liters', 'pieces', 'packets'],
      required: true,
    },
    defaultMinStock: { type: Number, default: 1000, min: 0 },
    costPerUnitMinor: { type: Number, default: 0, min: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'ingredients' }
);

export const IngredientModel = mongoose.model<IIngredient>('Ingredient', ingredientSchema);
