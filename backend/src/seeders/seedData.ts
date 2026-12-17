import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import crypto from 'crypto';
import {
  AddonModel,
  AddressModel,
  AttendanceModel,
  BranchModel,
  CategoryModel,
  CouponModel,
  CustomerProfileModel,
  DeliveryModel,
  EmployeeModel,
  ExpenseModel,
  FoodItemModel,
  FoodVariationModel,
  IFoodItem,
  IIngredient,
  IngredientModel,
  InventoryModel,
  InvoiceModel,
  LoyaltyTransactionModel,
  OrderModel,
  OrderStatusHistoryModel,
  PaymentModel,
  PromotionModel,
  RecipeModel,
  ReservationModel,
  ReviewModel,
  SettingsModel,
  StockTransactionModel,
  SupplierModel,
  TableModel,
  UserModel,
} from '../models';

const FOOD_IMAGES = [
  'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
];

const CATEGORY_DEFS = [
  { name: 'Starters', slug: 'starters', desc: 'Crispy appetizers & tandoori bites' },
  { name: 'Soups', slug: 'soups', desc: 'Warm comforting broths & creamy soups' },
  { name: 'South Indian', slug: 'south-indian', desc: 'Dosai, idli, vada & filter coffee classics' },
  { name: 'North Indian', slug: 'north-indian', desc: 'Rich curries, naan & tandoori delicacies' },
  { name: 'Chinese', slug: 'chinese', desc: 'Wok-tossed noodles, fried rice & Manchurian' },
  { name: 'Biryani', slug: 'biryani', desc: 'Aromatic dum-cooked basmati rice biryanis' },
  { name: 'Pizza', slug: 'pizza', desc: 'Stone-baked artisanal hand-tossed pizzas' },
  { name: 'Burgers', slug: 'burgers', desc: 'Juicy gourmet burgers & crispy fries' },
  { name: 'Meals', slug: 'meals', desc: 'Complete wholesome thalis & meal bowls' },
  { name: 'Beverages', slug: 'beverages', desc: 'Fresh juices, mocktails, lassi & shakes' },
  { name: 'Desserts', slug: 'desserts', desc: 'Traditional Indian sweets & decadent cakes' },
  { name: 'Combos', slug: 'combos', desc: 'Value-packed meal combos for one or more' },
];

const DISH_TEMPLATES: Record<string, { name: string; dietary: 'veg' | 'non-veg' | 'vegan' | 'egg'; price: number }[]> = {
  starters: [
    { name: 'Paneer Tikka', dietary: 'veg', price: 24900 },
    { name: 'Chicken 65', dietary: 'non-veg', price: 27900 },
    { name: 'Crispy Corn Pepper', dietary: 'vegan', price: 19900 },
    { name: 'Tandoori Chicken Wings', dietary: 'non-veg', price: 29900 },
    { name: 'Hara Bhara Kabab', dietary: 'veg', price: 21900 },
  ],
  soups: [
    { name: 'Tomato Basil Shorba', dietary: 'vegan', price: 13900 },
    { name: 'Sweet Corn Veg Soup', dietary: 'vegan', price: 14900 },
    { name: 'Hot & Sour Chicken Soup', dietary: 'non-veg', price: 17900 },
    { name: 'Manchow Veg Soup', dietary: 'veg', price: 15900 },
    { name: 'Cream of Mushroom Soup', dietary: 'veg', price: 16900 },
  ],
  'south-indian': [
    { name: 'Masala Dosa', dietary: 'veg', price: 14900 },
    { name: 'Ghee Roast Karam Dosa', dietary: 'veg', price: 17900 },
    { name: 'Idli Vada Sambar Combo', dietary: 'vegan', price: 12900 },
    { name: 'Paneer Chettinad Uttapam', dietary: 'veg', price: 18900 },
    { name: 'Madurai Chicken Kothu Parotta', dietary: 'non-veg', price: 25900 },
  ],
  'north-indian': [
    { name: 'Butter Chicken', dietary: 'non-veg', price: 32900 },
    { name: 'Paneer Butter Masala', dietary: 'veg', price: 28900 },
    { name: 'Dal Makhani', dietary: 'veg', price: 24900 },
    { name: 'Kadai Chicken', dietary: 'non-veg', price: 31900 },
    { name: 'Garlic Naan & Chana Masala', dietary: 'vegan', price: 21900 },
  ],
  chinese: [
    { name: 'Veg Hakka Noodles', dietary: 'vegan', price: 19900 },
    { name: 'Chicken Schezwan Fried Rice', dietary: 'non-veg', price: 24900 },
    { name: 'Gobi Manchurian Dry', dietary: 'vegan', price: 20900 },
    { name: 'Chilli Paneer Gravy', dietary: 'veg', price: 23900 },
    { name: 'Chilli Chicken Dry', dietary: 'non-veg', price: 26900 },
  ],
  biryani: [
    { name: 'Hyderabadi Chicken Dum Biryani', dietary: 'non-veg', price: 31900 },
    { name: 'Subz Dum Biryani', dietary: 'veg', price: 24900 },
    { name: 'Mutton Nizami Biryani', dietary: 'non-veg', price: 39900 },
    { name: 'Paneer Tikka Biryani', dietary: 'veg', price: 27900 },
    { name: 'Egg Masala Biryani', dietary: 'egg', price: 23900 },
  ],
  pizza: [
    { name: 'Margherita Classico', dietary: 'veg', price: 29900 },
    { name: 'Farmhouse Veggie Pizza', dietary: 'veg', price: 35900 },
    { name: 'Smoked Chicken Tikka Pizza', dietary: 'non-veg', price: 39900 },
    { name: 'Pepperoni Feast Pizza', dietary: 'non-veg', price: 42900 },
    { name: 'Peri Peri Paneer Pizza', dietary: 'veg', price: 37900 },
  ],
  burgers: [
    { name: 'Classic Crispy Veg Burger', dietary: 'veg', price: 16900 },
    { name: 'Spicy Peri Peri Chicken Burger', dietary: 'non-veg', price: 22900 },
    { name: 'Double Cheese Smash Burger', dietary: 'non-veg', price: 26900 },
    { name: 'BBQ Paneer Crunch Burger', dietary: 'veg', price: 19900 },
    { name: 'Truffle Mushroom Swiss Burger', dietary: 'veg', price: 23900 },
  ],
  meals: [
    { name: 'Royal North Indian Veg Thali', dietary: 'veg', price: 29900 },
    { name: 'Executive Non-Veg Thali', dietary: 'non-veg', price: 35900 },
    { name: 'South Indian Banana Leaf Meal', dietary: 'vegan', price: 25900 },
    { name: 'Protein Grilled Chicken Bowl', dietary: 'non-veg', price: 28900 },
    { name: 'Rajma Chawal Comfort Bowl', dietary: 'veg', price: 19900 },
  ],
  beverages: [
    { name: 'Mango Kesariya Lassi', dietary: 'veg', price: 11900 },
    { name: 'Virgin Mint Mojito', dietary: 'vegan', price: 12900 },
    { name: 'Classic Cold Coffee', dietary: 'veg', price: 13900 },
    { name: 'Fresh Lime Soda', dietary: 'vegan', price: 8900 },
    { name: 'Belgian Chocolate Milkshake', dietary: 'veg', price: 16900 },
  ],
  desserts: [
    { name: 'Warm Gulab Jamun (2 pcs)', dietary: 'veg', price: 10900 },
    { name: 'Sizzling Chocolate Brownie', dietary: 'egg', price: 18900 },
    { name: 'Saffron Rasmalai', dietary: 'veg', price: 14900 },
    { name: 'New York Baked Cheesecake', dietary: 'egg', price: 21900 },
    { name: 'Gajar Ka Halwa', dietary: 'veg', price: 13900 },
  ],
  combos: [
    { name: 'Biryani & Kebab Feast Combo', dietary: 'non-veg', price: 44900 },
    { name: 'Pizza, Fries & Mojito Combo', dietary: 'veg', price: 42900 },
    { name: 'Butter Chicken + 2 Naan + Lassi', dietary: 'non-veg', price: 39900 },
    { name: 'Chinese Wok Duo Combo', dietary: 'veg', price: 34900 },
    { name: 'Family Weekend Party Box', dietary: 'non-veg', price: 89900 },
  ],
};

const INGREDIENT_NAMES = [
  'Basmati Rice', 'Chicken Breast', 'Paneer', 'All-Purpose Flour', 'Tomatoes',
  'Red Onions', 'Cooking Oil', 'Cheddar Cheese', 'Mozzarella Cheese', 'Whole Milk',
  'Fresh Cream', 'Butter', 'Garam Masala', 'Turmeric Powder', 'Red Chilli Powder',
  'Coriander Powder', 'Cumin Seeds', 'Ginger Garlic Paste', 'Green Chillies', 'Fresh Coriander',
  'Mint Leaves', 'Yogurt', 'Mutton', 'Eggs', 'Potatoes',
  'Bell Peppers', 'Mushrooms', 'Sweet Corn', 'Lentils (Urad Dal)', 'Black Lentils',
  'Toor Dal', 'Chickpeas', 'Noodles', 'Soy Sauce', 'Vinegar',
  'Burger Buns', 'Pizza Dough', 'Sugar', 'Cocoa Powder', 'Mango Pulp',
];

export async function seedDatabase(): Promise<{ seeded: boolean; message: string }> {
  const existingUsers = await UserModel.countDocuments();
  if (existingUsers > 0) {
    return { seeded: false, message: 'Database already contains data. Skipping seed.' };
  }

  const passwordHash = await bcrypt.hash('Password@123', 10);

  // 1. Settings
  await SettingsModel.create({
    restaurantName: 'SpiceCraft Kitchen',
    contactEmail: 'hello@spicecraft.local',
    contactPhone: '+91 98765 43210',
    currency: 'INR',
    currencySymbol: '₹',
    taxRatePercent: 5,
    taxRegistrationNumber: '29AABCS1234F1Z5',
  });

  // 2. Super Admin
  const superAdmin = await UserModel.create({
    name: 'Aarav Mehta',
    email: 'superadmin@spicecraft.com',
    phone: '9876500001',
    passwordHash,
    role: 'super_admin',
    isEmailVerified: true,
    isActive: true,
  });

  // 3. Two Restaurant Branches
  const branch1 = await BranchModel.create({
    name: 'SpiceCraft Indiranagar',
    code: 'BLR-IND',
    address: {
      line1: '100 Feet Road, HAL 2nd Stage, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560038',
      country: 'India',
    },
    location: { latitude: 12.9716, longitude: 77.6412 },
    phone: '+91 80 4123 4567',
    email: 'indiranagar@spicecraft.com',
    openingTime: '09:00',
    closingTime: '23:00',
    deliveryServiceAreas: ['Indiranagar', 'Koramangala', 'Domlur', 'Ulsoor'],
    deliveryChargeMinor: 4000,
    freeDeliveryThresholdMinor: 49900,
    minOrderAmountMinor: 14900,
    packagingChargeMinor: 2000,
    taxRatePercent: 5,
    isActive: true,
  });

  const branch2 = await BranchModel.create({
    name: 'SpiceCraft Koramangala',
    code: 'BLR-KRM',
    address: {
      line1: '80 Feet Road, 4th Block, Koramangala',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560034',
      country: 'India',
    },
    location: { latitude: 12.9352, longitude: 77.6245 },
    phone: '+91 80 4987 6543',
    email: 'koramangala@spicecraft.com',
    openingTime: '09:00',
    closingTime: '23:30',
    deliveryServiceAreas: ['Koramangala', 'HSR Layout', 'BTM Layout', 'Jayanagar'],
    deliveryChargeMinor: 3500,
    freeDeliveryThresholdMinor: 49900,
    minOrderAmountMinor: 14900,
    packagingChargeMinor: 2000,
    taxRatePercent: 5,
    isActive: true,
  });

  const branches = [branch1, branch2];

  // 4. Branch Managers (2), Kitchen Staff (4), Delivery Partners (4)
  const employees = [];
  for (let i = 0; i < 2; i++) {
    const manager = await UserModel.create({
      name: i === 0 ? 'Priya Nair' : 'Rohan Kapoor',
      email: `manager${i + 1}@spicecraft.com`,
      phone: `987650010${i + 1}`,
      passwordHash,
      role: 'branch_admin',
      branchId: branches[i]._id,
      isEmailVerified: true,
    });
    branches[i].managerId = manager._id as never;
    await branches[i].save();
    employees.push(
      await EmployeeModel.create({
        userId: manager._id,
        employeeCode: `EMP-MGR-0${i + 1}`,
        branchId: branches[i]._id,
        designation: 'Restaurant Manager',
        salaryMinor: 6500000,
      })
    );
  }

  for (let i = 0; i < 4; i++) {
    const branch = branches[i % 2];
    const chef = await UserModel.create({
      name: `Chef ${['Vikram', 'Sanjay', 'Meera', 'Karthik'][i]}`,
      email: `kitchen${i + 1}@spicecraft.com`,
      phone: `987650020${i + 1}`,
      passwordHash,
      role: 'kitchen_staff',
      branchId: branch._id,
      isEmailVerified: true,
    });
    employees.push(
      await EmployeeModel.create({
        userId: chef._id,
        employeeCode: `EMP-KIT-0${i + 1}`,
        branchId: branch._id,
        designation: i % 2 === 0 ? 'Chef' : 'Kitchen Assistant',
        salaryMinor: 3500000,
      })
    );
  }

  const deliveryPartners = [];
  for (let i = 0; i < 4; i++) {
    const branch = branches[i % 2];
    const partner = await UserModel.create({
      name: `Rider ${['Arjun', 'Deepak', 'Suresh', 'Manoj'][i]}`,
      email: `delivery${i + 1}@spicecraft.com`,
      phone: `987650030${i + 1}`,
      passwordHash,
      role: 'delivery_partner',
      branchId: branch._id,
      isEmailVerified: true,
    });
    deliveryPartners.push(partner);
    employees.push(
      await EmployeeModel.create({
        userId: partner._id,
        employeeCode: `EMP-DLV-0${i + 1}`,
        branchId: branch._id,
        designation: 'Delivery Partner',
        salaryMinor: 2200000,
        vehicleNumber: `KA-01-EF-${1020 + i}`,
        isAvailableForDelivery: true,
      })
    );
  }

  // Sample Attendance records
  const todayStr = new Date().toISOString().slice(0, 10);
  for (const emp of employees) {
    await AttendanceModel.create({
      employeeId: emp._id,
      branchId: emp.branchId,
      date: todayStr,
      status: 'Present',
      checkIn: new Date(),
    });
  }

  // 5. 20 Customers + Profiles + Addresses
  const customers = [];
  for (let i = 1; i <= 20; i++) {
    const cust = await UserModel.create({
      name: `Customer ${i}`,
      email: `customer${i}@example.com`,
      phone: `98000000${String(i).padStart(2, '0')}`,
      passwordHash,
      role: 'customer',
      isEmailVerified: true,
    });
    customers.push(cust);

    await CustomerProfileModel.create({
      userId: cust._id,
      dietaryPreferences: i % 2 === 0 ? ['veg'] : ['non-veg'],
      loyaltyPoints: 120 + i * 10,
      favoriteBranchId: branches[i % 2]._id,
    });

    await AddressModel.create({
      userId: cust._id,
      label: 'Home',
      recipientName: cust.name,
      phone: cust.phone,
      line1: `${10 + i}, 12th Main Road, ${i % 2 === 0 ? 'Indiranagar' : 'Koramangala'}`,
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: i % 2 === 0 ? '560038' : '560034',
      isDefault: true,
    });
  }

  // 6. 12 Categories
  const categories = [];
  for (let i = 0; i < CATEGORY_DEFS.length; i++) {
    const def = CATEGORY_DEFS[i];
    categories.push(
      await CategoryModel.create({
        name: def.name,
        slug: def.slug,
        description: def.desc,
        imageUrl: FOOD_IMAGES[i % FOOD_IMAGES.length],
        displayOrder: i + 1,
        isActive: true,
      })
    );
  }

  // 7. 20 Food Add-ons
  const addonDefs = [
    'Extra Cheese', 'Butter Garlic Dip', 'Mint Chutney', 'Extra Paneer Cubes', 'Roasted Papad',
    'Boiled Egg', 'Peri Peri Fries', 'Jalapeno Topping', 'Black Olives', 'Truffle Mayo',
    'Extra Chicken Tikka', 'Sweet Corn Topping', 'Caramelized Onions', 'Sriracha Sauce', 'Raita Cup',
    'Sambar Cup', 'Coconut Chutney', 'Masala Coke', 'Ice Cream Scoop', 'Chocolate Sauce',
  ];
  const addons = [];
  for (let i = 0; i < addonDefs.length; i++) {
    addons.push(
      await AddonModel.create({
        name: addonDefs[i],
        category: i % 2 === 0 ? 'topping' : 'extra-ingredient',
        priceMinor: (25 + (i % 5) * 15) * 100,
        isVeg: !addonDefs[i].toLowerCase().includes('chicken') && !addonDefs[i].toLowerCase().includes('egg'),
        isAvailable: true,
      })
    );
  }

  // 8. 40 Ingredients + Branch Inventory + 8 Suppliers
  const ingredients: IIngredient[] = [];
  for (let i = 0; i < INGREDIENT_NAMES.length; i++) {
    const name = INGREDIENT_NAMES[i];
    const unit = name.includes('Oil') || name.includes('Milk') || name.includes('Cream') || name.includes('Sauce') || name.includes('Vinegar')
      ? 'ml'
      : name.includes('Eggs') || name.includes('Buns')
        ? 'pieces'
        : 'grams';
    ingredients.push(
      await IngredientModel.create({
        name,
        sku: `ING-${String(i + 1).padStart(3, '0')}`,
        category: i < 10 ? 'Staples & Dairy' : i < 22 ? 'Spices & Herbs' : 'Produce & Proteins',
        unit,
        defaultMinStock: 2000,
        costPerUnitMinor: 15 + (i % 10) * 5,
      })
    );
  }

  const suppliers = [];
  for (let i = 1; i <= 8; i++) {
    suppliers.push(
      await SupplierModel.create({
        name: `FreshHarvest Suppliers ${i}`,
        contactPerson: `Vendor Contact ${i}`,
        phone: `990011220${i}`,
        email: `supplier${i}@freshharvest.local`,
        address: `Market Yard Block ${i}, Bengaluru`,
        suppliedIngredientIds: ingredients.slice((i - 1) * 5, i * 5).map((ing) => ing._id),
      })
    );
  }

  for (const branch of branches) {
    for (let i = 0; i < ingredients.length; i++) {
      const ing = ingredients[i];
      const stockQty = i % 11 === 0 ? 400 : 25000; // intentionally leave a few low-stock items for alerts
      await InventoryModel.create({
        branchId: branch._id,
        ingredientId: ing._id,
        currentStock: stockQty,
        reservedStock: 0,
        minStockLevel: 2000,
        purchasePriceMinor: ing.costPerUnitMinor,
        batchNumber: `BATCH-${branch.code}-${i + 1}`,
        expiryDate: new Date(Date.now() + (i % 9 === 0 ? 4 : 45) * 24 * 60 * 60 * 1000),
        supplierId: suppliers[i % suppliers.length]._id,
        lastRestockedAt: new Date(),
      });

      await StockTransactionModel.create({
        branchId: branch._id,
        ingredientId: ing._id,
        type: 'stock_in',
        quantity: stockQty,
        balanceAfter: stockQty,
        reason: 'Initial opening stock',
        performedBy: superAdmin._id,
      });
    }
  }

  // Helper to resolve realistic ingredients by name
  const ingByName = (name: string) =>
    ingredients.find((i) => i.name.toLowerCase() === name.toLowerCase()) || ingredients[0];

  const getRealisticIngredients = (dishName: string, catSlug: string, dietary: string) => {
    const n = dishName.toLowerCase();
    if (n.includes('chicken biryani')) {
      return [
        { ingredientId: ingByName('Basmati Rice')._id, quantity: 200, unit: 'grams' },
        { ingredientId: ingByName('Chicken Breast')._id, quantity: 150, unit: 'grams' },
        { ingredientId: ingByName('Red Onions')._id, quantity: 50, unit: 'grams' },
        { ingredientId: ingByName('Cooking Oil')._id, quantity: 20, unit: 'ml' },
        { ingredientId: ingByName('Garam Masala')._id, quantity: 10, unit: 'grams' },
      ];
    }
    if (n.includes('mutton biryani')) {
      return [
        { ingredientId: ingByName('Basmati Rice')._id, quantity: 220, unit: 'grams' },
        { ingredientId: ingByName('Mutton')._id, quantity: 180, unit: 'grams' },
        { ingredientId: ingByName('Red Onions')._id, quantity: 60, unit: 'grams' },
        { ingredientId: ingByName('Cooking Oil')._id, quantity: 25, unit: 'ml' },
        { ingredientId: ingByName('Garam Masala')._id, quantity: 12, unit: 'grams' },
      ];
    }
    if (catSlug === 'biryani') {
      return [
        { ingredientId: ingByName('Basmati Rice')._id, quantity: 200, unit: 'grams' },
        { ingredientId: ingByName(dietary === 'egg' ? 'Eggs' : n.includes('paneer') ? 'Paneer' : 'Bell Peppers')._id, quantity: dietary === 'egg' ? 2 : 120, unit: dietary === 'egg' ? 'pieces' : 'grams' },
        { ingredientId: ingByName('Red Onions')._id, quantity: 50, unit: 'grams' },
        { ingredientId: ingByName('Cooking Oil')._id, quantity: 20, unit: 'ml' },
        { ingredientId: ingByName('Garam Masala')._id, quantity: 10, unit: 'grams' },
      ];
    }
    if (catSlug === 'pizza') {
      return [
        { ingredientId: ingByName('Pizza Dough')._id, quantity: 220, unit: 'grams' },
        { ingredientId: ingByName('Mozzarella Cheese')._id, quantity: 110, unit: 'grams' },
        { ingredientId: ingByName('Tomatoes')._id, quantity: 80, unit: 'grams' },
        { ingredientId: ingByName(n.includes('chicken') ? 'Chicken Breast' : n.includes('paneer') ? 'Paneer' : 'Bell Peppers')._id, quantity: 80, unit: 'grams' },
      ];
    }
    if (catSlug === 'burgers') {
      return [
        { ingredientId: ingByName('Burger Buns')._id, quantity: 2, unit: 'pieces' },
        { ingredientId: ingByName(dietary === 'non-veg' ? 'Chicken Breast' : n.includes('paneer') ? 'Paneer' : 'Potatoes')._id, quantity: 120, unit: 'grams' },
        { ingredientId: ingByName('Cheddar Cheese')._id, quantity: 30, unit: 'grams' },
        { ingredientId: ingByName('Tomatoes')._id, quantity: 30, unit: 'grams' },
        { ingredientId: ingByName('Cooking Oil')._id, quantity: 20, unit: 'ml' },
      ];
    }
    if (catSlug === 'beverages') {
      if (n.includes('lassi') || n.includes('mango')) {
        return [
          { ingredientId: ingByName('Yogurt')._id, quantity: 180, unit: 'grams' },
          { ingredientId: ingByName('Mango Pulp')._id, quantity: 80, unit: 'grams' },
          { ingredientId: ingByName('Sugar')._id, quantity: 20, unit: 'grams' },
        ];
      }
      if (n.includes('coffee') || n.includes('milkshake')) {
        return [
          { ingredientId: ingByName('Whole Milk')._id, quantity: 250, unit: 'ml' },
          { ingredientId: ingByName('Cocoa Powder')._id, quantity: 15, unit: 'grams' },
          { ingredientId: ingByName('Sugar')._id, quantity: 20, unit: 'grams' },
        ];
      }
      return [
        { ingredientId: ingByName('Mint Leaves')._id, quantity: 15, unit: 'grams' },
        { ingredientId: ingByName('Sugar')._id, quantity: 20, unit: 'grams' },
      ];
    }
    if (catSlug === 'desserts') {
      return [
        { ingredientId: ingByName(n.includes('brownie') ? 'Cocoa Powder' : n.includes('cheesecake') ? 'Fresh Cream' : 'Whole Milk')._id, quantity: n.includes('brownie') ? 50 : 200, unit: n.includes('brownie') ? 'grams' : 'ml' },
        { ingredientId: ingByName('Sugar')._id, quantity: 60, unit: 'grams' },
        { ingredientId: ingByName('Butter')._id, quantity: 30, unit: 'grams' },
      ];
    }
    if (catSlug === 'chinese') {
      return [
        { ingredientId: ingByName(n.includes('rice') ? 'Basmati Rice' : 'Noodles')._id, quantity: 180, unit: 'grams' },
        { ingredientId: ingByName(dietary === 'non-veg' ? 'Chicken Breast' : 'Bell Peppers')._id, quantity: 100, unit: 'grams' },
        { ingredientId: ingByName('Soy Sauce')._id, quantity: 20, unit: 'ml' },
        { ingredientId: ingByName('Cooking Oil')._id, quantity: 20, unit: 'ml' },
      ];
    }
    if (catSlug === 'soups') {
      return [
        { ingredientId: ingByName(n.includes('chicken') ? 'Chicken Breast' : n.includes('corn') ? 'Sweet Corn' : 'Tomatoes')._id, quantity: 120, unit: 'grams' },
        { ingredientId: ingByName('Fresh Cream')._id, quantity: 25, unit: 'ml' },
        { ingredientId: ingByName('Ginger Garlic Paste')._id, quantity: 10, unit: 'grams' },
      ];
    }
    if (catSlug === 'south-indian') {
      return [
        { ingredientId: ingByName('Basmati Rice')._id, quantity: 140, unit: 'grams' },
        { ingredientId: ingByName('Lentils (Urad Dal)')._id, quantity: 50, unit: 'grams' },
        { ingredientId: ingByName(n.includes('masala') ? 'Potatoes' : 'Red Onions')._id, quantity: 80, unit: 'grams' },
        { ingredientId: ingByName('Cooking Oil')._id, quantity: 15, unit: 'ml' },
      ];
    }
    // Starters, North Indian, Meals
    const proteinName =
      dietary === 'non-veg'
        ? n.includes('mutton')
          ? 'Mutton'
          : 'Chicken Breast'
        : n.includes('paneer')
          ? 'Paneer'
          : n.includes('dal')
            ? 'Black Lentils'
            : 'Chickpeas';
    return [
      { ingredientId: ingByName(proteinName)._id, quantity: 150, unit: 'grams' },
      { ingredientId: ingByName('Tomatoes')._id, quantity: 60, unit: 'grams' },
      { ingredientId: ingByName('Red Onions')._id, quantity: 50, unit: 'grams' },
      { ingredientId: ingByName('Cooking Oil')._id, quantity: 20, unit: 'ml' },
      { ingredientId: ingByName('Garam Masala')._id, quantity: 10, unit: 'grams' },
    ];
  };

  // 9. 60 Food Items + Variations + Recipes
  const foodItems: IFoodItem[] = [];
  for (let cIdx = 0; cIdx < categories.length; cIdx++) {
    const cat = categories[cIdx];
    const templates = DISH_TEMPLATES[cat.slug] || [];
    for (let dIdx = 0; dIdx < templates.length; dIdx++) {
      const t = templates[dIdx];
      const slug = `${cat.slug}-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      const dishIngredients = getRealisticIngredients(t.name, cat.slug, t.dietary);
      const food = await FoodItemModel.create({
        name: t.name,
        slug,
        description: `Freshly prepared ${t.name} crafted with authentic spices and premium ingredients.`,
        categoryId: cat._id,
        branchIds: [branch1._id, branch2._id],
        images: [FOOD_IMAGES[(cIdx + dIdx) % FOOD_IMAGES.length]],
        originalPriceMinor: t.price + 3000,
        sellingPriceMinor: t.price,
        dietaryType: t.dietary,
        spiceLevels: ['mild', 'medium', 'hot'],
        ingredientsList: dishIngredients.map((di) => {
          const found = ingredients.find((ing) => String(ing._id) === String(di.ingredientId));
          return found ? found.name : 'Spices';
        }),
        allergens: t.dietary === 'veg' ? ['Dairy'] : [],
        nutrition: { calories: 380 + dIdx * 45, proteinGrams: 16 + dIdx * 3, carbsGrams: 42, fatGrams: 14 },
        prepTimeMinutes: 15 + (dIdx % 4) * 5,
        addonIds: [addons[dIdx % addons.length]._id, addons[(dIdx + 3) % addons.length]._id],
        isAvailable: true,
        isFeatured: dIdx === 0,
        isBestSeller: dIdx === 1,
        isChefSpecial: dIdx === 2,
        isTrending: dIdx === 3,
        averageRating: Number((4.2 + ((cIdx + dIdx) % 7) * 0.1).toFixed(1)),
        reviewCount: 5 + dIdx,
        orderCount: 25 + (cIdx + dIdx) * 4,
      });
      foodItems.push(food);

      // Create Regular & Large variations
      await FoodVariationModel.create([
        {
          foodItemId: food._id,
          name: 'Regular',
          priceDeltaMinor: 0,
          servingSize: '1 person',
          isDefault: true,
        },
        {
          foodItemId: food._id,
          name: 'Large',
          priceDeltaMinor: 6000,
          servingSize: '2 persons',
          isDefault: false,
        },
      ]);

      // Skip base recipe on combos (combos aggregate included dishes via comboItems below)
      if (cat.slug !== 'combos') {
        await RecipeModel.create({
          foodItemId: food._id,
          ingredients: dishIngredients,
        });
      }
    }
  }

  // Link combo meals to their constituent dishes
  const findFood = (partialName: string) =>
    foodItems.find((f) => f.name.toLowerCase().includes(partialName.toLowerCase()));
  const comboLinks: Array<{ combo: string; parts: Array<{ name: string; qty: number }> }> = [
    {
      combo: 'Biryani & Kebab Feast Combo',
      parts: [
        { name: 'Hyderabadi Chicken Dum Biryani', qty: 1 },
        { name: 'Chicken Tikka Angara', qty: 1 },
      ],
    },
    {
      combo: 'Pizza, Fries & Mojito Combo',
      parts: [
        { name: 'Margherita Artisan Pizza', qty: 1 },
        { name: 'Virgin Mint Mojito', qty: 1 },
      ],
    },
    {
      combo: 'Butter Chicken + 2 Naan + Lassi',
      parts: [
        { name: 'Butter Chicken Masala', qty: 1 },
        { name: 'Mango Kesariya Lassi', qty: 1 },
      ],
    },
    {
      combo: 'Chinese Wok Duo Combo',
      parts: [
        { name: 'Veg Hakka Noodles', qty: 1 },
        { name: 'Schezwan Burnt Garlic Fried Rice', qty: 1 },
      ],
    },
    {
      combo: 'Family Weekend Party Box',
      parts: [
        { name: 'Hyderabadi Chicken Dum Biryani', qty: 2 },
        { name: 'Paneer Tikka Shashlik', qty: 1 },
        { name: 'Warm Gulab Jamun', qty: 2 },
      ],
    },
  ];
  for (const cl of comboLinks) {
    const comboDoc = findFood(cl.combo);
    if (comboDoc) {
      const items = cl.parts
        .map((p) => {
          const target = findFood(p.name);
          return target ? { foodItemId: target._id, quantity: p.qty } : null;
        })
        .filter((x): x is { foodItemId: typeof comboDoc._id; quantity: number } => Boolean(x));
      if (items.length > 0) {
        comboDoc.comboItems = items;
        await comboDoc.save();
      }
    }
  }

  // 10. 20 Restaurant Tables (10 per branch) with QR Codes
  const tables = [];
  for (const branch of branches) {
    for (let t = 1; t <= 10; t++) {
      const qrToken = crypto.randomBytes(8).toString('hex');
      const qrUrl = `http://localhost:5173/dine-in/${branch.code}/T-${t}?token=${qrToken}`;
      const qrCodeDataUrl = await QRCode.toDataURL(qrUrl);
      tables.push(
        await TableModel.create({
          branchId: branch._id,
          tableNumber: `T-${t}`,
          capacity: t <= 4 ? 2 : t <= 8 ? 4 : 6,
          floorZone: t <= 6 ? 'Main Hall' : 'Terrace Lounge',
          status: t === 1 ? 'Reserved' : 'Available',
          qrToken,
          qrCodeDataUrl,
        })
      );
    }
  }

  // 11. 10 Coupons & 5 Promotional Banners
  const couponCodes = [
    { code: 'WELCOME20', title: 'First Order 20% Off', type: 'percentage', val: 20, max: 15000, first: true },
    { code: 'SPICE100', title: 'Flat ₹100 Off', type: 'fixed', val: 10000, max: 10000, first: false },
    { code: 'BIRYANI15', title: '15% Off on Biryanis', type: 'percentage', val: 15, max: 12000, first: false },
    { code: 'WEEKEND25', title: 'Weekend Special 25% Off', type: 'percentage', val: 25, max: 20000, first: false },
    { code: 'FLAT50', title: 'Flat ₹50 Off', type: 'fixed', val: 5000, max: 5000, first: false },
    { code: 'PIZZAPARTY', title: 'Pizza Night 20% Off', type: 'percentage', val: 20, max: 15000, first: false },
    { code: 'LUNCH10', title: 'Lunch Express 10% Off', type: 'percentage', val: 10, max: 8000, first: false },
    { code: 'DINNER150', title: 'Dinner Feast ₹150 Off', type: 'fixed', val: 15000, max: 15000, first: false },
    { code: 'DESSERT30', title: 'Sweet Treat 30% Off', type: 'percentage', val: 30, max: 10000, first: false },
    { code: 'FREEDEL', title: 'Flat ₹40 Off Delivery', type: 'fixed', val: 4000, max: 4000, first: false },
  ];
  for (const c of couponCodes) {
    await CouponModel.create({
      code: c.code,
      title: c.title,
      discountType: c.type,
      discountValue: c.val,
      maxDiscountMinor: c.max,
      minOrderMinor: 19900,
      firstOrderOnly: c.first,
      startDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
      expiryDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      isActive: true,
    });
  }

  for (let i = 0; i < 5; i++) {
    await PromotionModel.create({
      title: [
        'Authentic Royal Biryanis, Delivered Hot',
        'Flat 20% Off Your First Feast',
        'Chef’s Signature Wood-Fired Pizzas',
        'Scan & Order at Your Table',
        'Weekend Family Party Combos',
      ][i],
      subtitle: 'Crafted fresh with hand-ground spices and farm-fresh produce.',
      badgeText: ['CHEF SPECIAL', 'WELCOME20', 'NEW', 'DINE-IN QR', 'BEST VALUE'][i],
      imageUrl: FOOD_IMAGES[i],
      couponCode: i === 1 ? 'WELCOME20' : undefined,
      type: i < 3 ? 'hero' : 'offer',
      displayOrder: i + 1,
      startDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      isActive: true,
    });
  }

  // 12. 100 Historical Orders + Payments + Invoices + Status History
  const orderIdsForReviews = [];
  for (let i = 0; i < 100; i++) {
    const cust = customers[i % customers.length];
    const branch = branches[i % branches.length];
    const food1 = foodItems[i % foodItems.length];
    const food2 = foodItems[(i + 7) % foodItems.length];
    const daysAgo = Math.floor(i / 4);
    const createdAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000 - (i % 12) * 3600000);

    const isRecentActive = i < 6;
    const status = isRecentActive
      ? (['Order Placed', 'Order Confirmed', 'Preparing', 'Ready for Pickup', 'Out for Delivery', 'Order Confirmed'][i] as never)
      : i % 15 === 0
        ? ('Cancelled' as never)
        : ('Delivered' as never);

    const orderType = (['delivery', 'takeaway', 'dine-in'][i % 3] as 'delivery' | 'takeaway' | 'dine-in');
    const subtotalMinor = food1.sellingPriceMinor + food2.sellingPriceMinor;
    const taxMinor = Math.round(subtotalMinor * 0.05);
    const deliveryChargeMinor = orderType === 'delivery' ? 4000 : 0;
    const packagingChargeMinor = orderType === 'dine-in' ? 0 : 2000;
    const totalMinor = subtotalMinor + taxMinor + deliveryChargeMinor + packagingChargeMinor;
    const paymentStatus = status === 'Cancelled' ? 'Refunded' : status === 'Delivered' ? 'Paid' : 'Pending';

    const order = await OrderModel.create({
      orderNumber: `ORD-SEED-${String(1000 + i)}`,
      customerId: cust._id,
      branchId: branch._id,
      orderType,
      items: [
        {
          foodItemId: food1._id,
          name: food1.name,
          image: food1.images[0],
          addons: [],
          quantity: 1,
          unitPriceMinor: food1.sellingPriceMinor,
          totalPriceMinor: food1.sellingPriceMinor,
        },
        {
          foodItemId: food2._id,
          name: food2.name,
          image: food2.images[0],
          addons: [],
          quantity: 1,
          unitPriceMinor: food2.sellingPriceMinor,
          totalPriceMinor: food2.sellingPriceMinor,
        },
      ],
      customerInfo: { name: cust.name, phone: cust.phone, email: cust.email },
      deliveryAddress:
        orderType === 'delivery'
          ? {
            line1: `${10 + (i % 20)}, 12th Main Road`,
            city: 'Bengaluru',
            state: 'Karnataka',
            postalCode: '560038',
          }
          : undefined,
      subtotalMinor,
      taxMinor,
      packagingChargeMinor,
      deliveryChargeMinor,
      totalMinor,
      paymentMethod: i % 2 === 0 ? 'razorpay' : 'cod',
      paymentStatus,
      status,
      assignedDeliveryPartnerId:
        orderType === 'delivery' && (status === 'Out for Delivery' || status === 'Delivered')
          ? deliveryPartners[i % deliveryPartners.length]._id
          : undefined,
      deliveryOtp: '1234',
      createdAt,
      updatedAt: createdAt,
    });

    if (status === 'Delivered') {
      orderIdsForReviews.push({ order, cust, food: food1, branch });
    }

    await OrderStatusHistoryModel.create({
      orderId: order._id,
      toStatus: status,
      note: 'Seeded historical order',
    });

    await PaymentModel.create({
      orderId: order._id,
      customerId: cust._id,
      branchId: branch._id,
      amountMinor: totalMinor,
      method: order.paymentMethod,
      status: paymentStatus,
      receiptNumber: `RCPT-SEED-${1000 + i}`,
      paidAt: paymentStatus === 'Paid' ? createdAt : undefined,
    });

    await InvoiceModel.create({
      invoiceNumber: `INV-SEED-${1000 + i}`,
      orderId: order._id,
      branchId: branch._id,
      customerId: cust._id,
      subtotalMinor,
      taxMinor,
      packagingChargeMinor,
      deliveryChargeMinor,
      totalMinor,
      issuedAt: createdAt,
    });

    if (order.assignedDeliveryPartnerId) {
      await DeliveryModel.create({
        orderId: order._id,
        branchId: branch._id,
        deliveryPartnerId: order.assignedDeliveryPartnerId,
        status: status === 'Delivered' ? 'Delivered' : 'Out for Delivery',
        otpCode: '1234',
        otpVerified: status === 'Delivered',
        deliveredAt: status === 'Delivered' ? createdAt : undefined,
      });
    }

    if (status === 'Delivered') {
      await LoyaltyTransactionModel.create({
        customerId: cust._id,
        orderId: order._id,
        type: 'earned',
        points: Math.floor(totalMinor / 10000),
        description: `Earned on order ${order.orderNumber}`,
        balanceAfter: 150,
      });
    }
  }

  // 13. 30 Customer Reviews
  for (let i = 0; i < Math.min(30, orderIdsForReviews.length); i++) {
    const { order, cust, food, branch } = orderIdsForReviews[i];
    await ReviewModel.create({
      customerId: cust._id,
      orderId: order._id,
      foodItemId: food._id,
      branchId: branch._id,
      rating: 4 + (i % 2),
      restaurantRating: 5,
      comment: [
        'Absolutely delicious! Authentic spices and piping hot delivery.',
        'Great portion size and super fresh ingredients.',
        'My go-to spot in Bengaluru for biryani and starters.',
        'Quick preparation and neat packaging.',
      ][i % 4],
      status: 'published',
    });
  }

  // 14. 20 Table Reservations
  for (let i = 0; i < 20; i++) {
    const branch = branches[i % 2];
    const branchTables = tables.filter((t) => String(t.branchId) === String(branch._id));
    const table = branchTables[i % branchTables.length];
    const resDate = new Date(Date.now() + (i % 7) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await ReservationModel.create({
      reservationCode: `RES-SEED-${200 + i}`,
      customerId: customers[i % customers.length]._id,
      branchId: branch._id,
      tableId: table._id,
      date: resDate,
      timeSlot: ['13:00', '19:00', '20:30'][i % 3],
      guests: Math.min(table.capacity, 2 + (i % 3)),
      status: i < 15 ? 'Confirmed' : 'Completed',
    });
  }

  // 15. 30 Expense Records
  const expenseCats = ['ingredients', 'salary', 'electricity', 'rent', 'maintenance', 'delivery', 'marketing'] as const;
  for (let i = 0; i < 30; i++) {
    await ExpenseModel.create({
      branchId: branches[i % 2]._id,
      category: expenseCats[i % expenseCats.length],
      title: `Monthly ${expenseCats[i % expenseCats.length]} expense #${i + 1}`,
      amountMinor: (1500 + (i % 10) * 500) * 100,
      expenseDate: new Date(Date.now() - i * 24 * 60 * 60 * 1000),
      recordedBy: superAdmin._id,
    });
  }

  return { seeded: true, message: 'Database seeded successfully with all sample records.' };
}
