import mongoose, { Document, Schema } from 'mongoose';

export interface IInventory extends Document {
  branchId: mongoose.Types.ObjectId;
  ingredientId: mongoose.Types.ObjectId;
  currentStock: number;
  reservedStock: number;
  minStockLevel: number;
  purchasePriceMinor: number;
  batchNumber?: string;
  expiryDate?: Date;
  supplierId?: mongoose.Types.ObjectId;
  lastRestockedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const inventorySchema = new Schema<IInventory>(
  {
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    ingredientId: { type: Schema.Types.ObjectId, ref: 'Ingredient', required: true, index: true },
    currentStock: { type: Number, required: true, default: 0, min: 0 },
    reservedStock: { type: Number, required: true, default: 0, min: 0 },
    minStockLevel: { type: Number, required: true, default: 500, min: 0 },
    purchasePriceMinor: { type: Number, default: 0, min: 0 },
    batchNumber: { type: String },
    expiryDate: { type: Date, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier' },
    lastRestockedAt: { type: Date },
  },
  { timestamps: true, collection: 'inventory' }
);

inventorySchema.index({ branchId: 1, ingredientId: 1 }, { unique: true });

export const InventoryModel = mongoose.model<IInventory>('Inventory', inventorySchema);
