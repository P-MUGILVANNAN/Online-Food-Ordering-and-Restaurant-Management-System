export type UserRole =
  | 'customer'
  | 'super_admin'
  | 'branch_admin'
  | 'kitchen_staff'
  | 'delivery_partner'
  | 'waiter'
  | 'cashier';

export interface User {
  id?: string;
  _id?: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  branchId?: string | Branch;
  isEmailVerified?: boolean;
}

export interface Branch {
  _id: string;
  name: string;
  code: string;
  address: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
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
  isActive: boolean;
  isTemporarilyClosed?: boolean;
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  displayOrder: number;
  isActive: boolean;
}

export interface Addon {
  _id: string;
  name: string;
  category: string;
  priceMinor: number;
  isVeg: boolean;
  isAvailable: boolean;
}

export interface FoodVariation {
  _id: string;
  foodItemId: string;
  name: string;
  priceDeltaMinor: number;
  servingSize?: string;
  isDefault: boolean;
}

export interface FoodItem {
  _id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: Category | string;
  branchIds: string[];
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
  addonIds: Addon[];
  isAvailable: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
  isChefSpecial: boolean;
  isTrending: boolean;
  averageRating: number;
  reviewCount: number;
  orderCount: number;
  recommendationReason?: string;
}

export interface Order {
  _id: string;
  orderNumber: string;
  branchId: Branch | string;
  orderType: 'delivery' | 'takeaway' | 'dine-in';
  tableId?: { _id: string; tableNumber: string; floorZone?: string };
  items: {
    _id?: string;
    foodItemId: string;
    name: string;
    image?: string;
    variationName?: string;
    addons: { name: string; priceMinor: number }[];
    spiceLevel?: string;
    quantity: number;
    unitPriceMinor: number;
    totalPriceMinor: number;
    specialInstructions?: string;
  }[];
  customerInfo: { name: string; phone: string; email?: string };
  deliveryAddress?: {
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    postalCode: string;
  };
  deliveryInstructions?: string;
  subtotalMinor: number;
  discountMinor: number;
  loyaltyDiscountMinor: number;
  taxMinor: number;
  packagingChargeMinor: number;
  deliveryChargeMinor: number;
  totalMinor: number;
  paymentMethod: 'cod' | 'razorpay' | 'upi' | 'card';
  paymentStatus: string;
  status: string;
  deliveryOtp?: string;
  estimatedPrepMinutes: number;
  assignedDeliveryPartnerId?: { _id: string; name: string; phone: string };
  createdAt: string;
  updatedAt: string;
}
