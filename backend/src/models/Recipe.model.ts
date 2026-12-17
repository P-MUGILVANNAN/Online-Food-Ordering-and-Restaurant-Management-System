import mongoose, { Document, Schema } from 'mongoose';

export type RecipeUnit = 'grams' | 'kg' | 'ml' | 'liters' | 'pieces' | 'packets';

export interface IRecipeIngredient {
  ingredientId: mongoose.Types.ObjectId;
  quantity: number;
  unit?: RecipeUnit;
}

export interface IRecipe extends Document {
  foodItemId: mongoose.Types.ObjectId;
  variationId?: mongoose.Types.ObjectId;
  ingredients: IRecipeIngredient[];
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const recipeSchema = new Schema<IRecipe>(
  {
    foodItemId: { type: Schema.Types.ObjectId, ref: 'FoodItem', required: true, index: true },
    variationId: { type: Schema.Types.ObjectId, ref: 'FoodVariation' },
    ingredients: [
      {
        ingredientId: { type: Schema.Types.ObjectId, ref: 'Ingredient', required: true },
        quantity: { type: Number, required: true, min: 0.01 },
        unit: {
          type: String,
          enum: ['grams', 'kg', 'ml', 'liters', 'pieces', 'packets'],
        },
      },
    ],
    notes: { type: String },
  },
  { timestamps: true, collection: 'recipes' }
);

recipeSchema.index({ foodItemId: 1, variationId: 1 }, { unique: true });

export const RecipeModel = mongoose.model<IRecipe>('Recipe', recipeSchema);
