import { Router } from 'express';
import { z } from 'zod';
import { AddonModel, CategoryModel, FoodItemModel, FoodVariationModel, ReviewModel } from '../models';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { upload, uploadImageAsset } from '../middleware/upload.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';

const router = Router();

// ==================== CATEGORIES ====================
router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const includeInactive = req.query.includeInactive === 'true';
    const search = (req.query.search as string) || '';
    const filter: Record<string, unknown> = { isDeleted: false };
    if (!includeInactive) filter.isActive = true;
    if (search) filter.name = new RegExp(search, 'i');

    const categories = await CategoryModel.find(filter).sort({ displayOrder: 1, name: 1 });
    return sendSuccess(res, categories);
  })
);

const categorySchema = z.object({
  name: z.string().min(2).max(80),
  slug: z.string().min(2).max(100).optional(),
  description: z.string().optional(),
  imageUrl: z.string().optional(),
  displayOrder: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
});

router.post(
  '/categories',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({ body: categorySchema }),
  asyncHandler(async (req, res) => {
    const slug =
      req.body.slug ||
      req.body.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    const category = await CategoryModel.create({ ...req.body, slug });
    return sendSuccess(res, category, 'Category created', 201);
  })
);

router.put(
  '/categories/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({ body: categorySchema.partial() }),
  asyncHandler(async (req, res) => {
    const category = await CategoryModel.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: req.body },
      { new: true }
    );
    if (!category) throw new AppError('Category not found', 404, 'NOT_FOUND');
    return sendSuccess(res, category, 'Category updated');
  })
);

router.delete(
  '/categories/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const activeFoodsCount = await FoodItemModel.countDocuments({
      categoryId: req.params.id,
      isDeleted: false,
    });
    if (activeFoodsCount > 0) {
      throw new AppError(
        `Cannot delete category with ${activeFoodsCount} active food item(s). Archive or reassign items first.`,
        409,
        'CATEGORY_IN_USE'
      );
    }

    const category = await CategoryModel.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: { isDeleted: true, isActive: false } },
      { new: true }
    );
    if (!category) throw new AppError('Category not found', 404, 'NOT_FOUND');
    return sendSuccess(res, null, 'Category deleted');
  })
);

// ==================== FOOD ITEMS ====================
router.get(
  '/foods',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 12));
    const search = (req.query.search as string) || '';
    const category = req.query.category as string | undefined;
    const dietaryType = req.query.dietaryType as string | undefined;
    const branchId = req.query.branchId as string | undefined;
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
    const minRating = req.query.minRating ? Number(req.query.minRating) : undefined;
    const sortBy = (req.query.sort as string) || 'popular';
    const includeUnavailable = req.query.includeUnavailable === 'true';

    const filter: Record<string, unknown> = { isDeleted: false };
    if (!includeUnavailable) filter.isAvailable = true;

    if (search) {
      filter.$or = [
        { name: new RegExp(search, 'i') },
        { description: new RegExp(search, 'i') },
        { ingredientsList: new RegExp(search, 'i') },
      ];
    }

    if (category) {
      if (category.match(/^[0-9a-fA-F]{24}$/)) {
        filter.categoryId = category;
      } else {
        const catDoc = await CategoryModel.findOne({ slug: category, isDeleted: false }).lean();
        if (catDoc) filter.categoryId = catDoc._id;
      }
    }

    if (dietaryType) filter.dietaryType = dietaryType;
    if (branchId) filter.branchIds = branchId;
    if (req.query.isFeatured === 'true') filter.isFeatured = true;
    if (req.query.isBestSeller === 'true') filter.isBestSeller = true;
    if (req.query.isChefSpecial === 'true') filter.isChefSpecial = true;
    if (req.query.isTrending === 'true') filter.isTrending = true;

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.sellingPriceMinor = {
        ...(minPrice !== undefined ? { $gte: minPrice } : {}),
        ...(maxPrice !== undefined ? { $lte: maxPrice } : {}),
      };
    }
    if (minRating !== undefined) {
      filter.averageRating = { $gte: minRating };
    }

    let sortOption: Record<string, 1 | -1> = { orderCount: -1, createdAt: -1 };
    if (sortBy === 'price_asc') sortOption = { sellingPriceMinor: 1 };
    else if (sortBy === 'price_desc') sortOption = { sellingPriceMinor: -1 };
    else if (sortBy === 'rating') sortOption = { averageRating: -1 };
    else if (sortBy === 'newest') sortOption = { createdAt: -1 };

    const [items, total] = await Promise.all([
      FoodItemModel.find(filter)
        .populate('categoryId', 'name slug')
        .populate('addonIds')
        .sort(sortOption)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      FoodItemModel.countDocuments(filter),
    ]);

    return sendSuccess(res, items, 'Food items fetched', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  })
);

router.get(
  '/foods/:id',
  asyncHandler(async (req, res) => {
    const idParam = String(req.params.id);
    const query = idParam.match(/^[0-9a-fA-F]{24}$/)
      ? { _id: idParam, isDeleted: false }
      : { slug: idParam, isDeleted: false };

    const food = await FoodItemModel.findOne(query)
      .populate('categoryId', 'name slug')
      .populate('addonIds')
      .populate('branchIds', 'name code')
      .lean();

    if (!food) throw new AppError('Food item not found', 404, 'NOT_FOUND');

    const [variations, reviews, related] = await Promise.all([
      FoodVariationModel.find({ foodItemId: food._id }).lean(),
      ReviewModel.find({ foodItemId: food._id, status: 'published', isDeleted: false })
        .populate('customerId', 'name')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      FoodItemModel.find({
        categoryId: (food.categoryId as { _id?: unknown })?._id || food.categoryId,
        _id: { $ne: food._id },
        isAvailable: true,
        isDeleted: false,
      })
        .limit(4)
        .lean(),
    ]);

    return sendSuccess(res, { food, variations, reviews, related });
  })
);

const foodSchema = z.object({
  name: z.string().min(2),
  slug: z.string().optional(),
  description: z.string().min(5),
  categoryId: z.string(),
  branchIds: z.array(z.string()).default([]),
  images: z.array(z.string()).default([]),
  originalPriceMinor: z.number().int().min(0),
  sellingPriceMinor: z.number().int().min(0),
  dietaryType: z.enum(['veg', 'non-veg', 'vegan', 'egg']).default('veg'),
  spiceLevels: z.array(z.enum(['mild', 'medium', 'hot', 'extra-hot'])).default(['mild', 'medium', 'hot']),
  ingredientsList: z.array(z.string()).default([]),
  allergens: z.array(z.string()).default([]),
  nutrition: z
    .object({
      calories: z.number().optional(),
      proteinGrams: z.number().optional(),
      carbsGrams: z.number().optional(),
      fatGrams: z.number().optional(),
    })
    .optional(),
  prepTimeMinutes: z.number().int().min(1).default(20),
  addonIds: z.array(z.string()).default([]),
  isAvailable: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isChefSpecial: z.boolean().default(false),
  isTrending: z.boolean().default(false),
  variations: z
    .array(
      z.object({
        name: z.string(),
        priceDeltaMinor: z.number().int().default(0),
        servingSize: z.string().optional(),
        isDefault: z.boolean().default(false),
      })
    )
    .optional(),
});

router.post(
  '/foods',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({ body: foodSchema }),
  asyncHandler(async (req, res) => {
    const { variations, ...foodData } = req.body;
    const slug =
      foodData.slug ||
      `${foodData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;

    const food = await FoodItemModel.create({ ...foodData, slug });
    if (variations && variations.length > 0) {
      await FoodVariationModel.insertMany(
        variations.map((v: Record<string, unknown>) => ({ ...v, foodItemId: food._id }))
      );
    }

    return sendSuccess(res, food, 'Food item created', 201);
  })
);

router.put(
  '/foods/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({ body: foodSchema.partial() }),
  asyncHandler(async (req, res) => {
    const { variations, ...updateData } = req.body;
    const food = await FoodItemModel.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: updateData },
      { new: true }
    );
    if (!food) throw new AppError('Food item not found', 404, 'NOT_FOUND');

    if (variations) {
      await FoodVariationModel.deleteMany({ foodItemId: food._id });
      if (variations.length > 0) {
        await FoodVariationModel.insertMany(
          variations.map((v: Record<string, unknown>) => ({ ...v, foodItemId: food._id }))
        );
      }
    }

    return sendSuccess(res, food, 'Food item updated');
  })
);

router.patch(
  '/foods/bulk-availability',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      ids: z.array(z.string()).min(1),
      isAvailable: z.boolean(),
    }),
  }),
  asyncHandler(async (req, res) => {
    await FoodItemModel.updateMany(
      { _id: { $in: req.body.ids } },
      { $set: { isAvailable: req.body.isAvailable } }
    );
    return sendSuccess(res, null, 'Availability updated for selected items');
  })
);

router.delete(
  '/foods/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const food = await FoodItemModel.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: { isDeleted: true, isAvailable: false } },
      { new: true }
    );
    if (!food) throw new AppError('Food item not found', 404, 'NOT_FOUND');
    return sendSuccess(res, null, 'Food item archived');
  })
);

router.post(
  '/foods/upload-image',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'customer'),
  upload.single('image'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('No image file provided', 400, 'NO_FILE');
    const url = await uploadImageAsset(req.file, 'rms/foods');
    return sendSuccess(res, { url }, 'Image uploaded');
  })
);

// ==================== ADDONS ====================
router.get(
  '/addons',
  asyncHandler(async (_req, res) => {
    const addons = await AddonModel.find({ isDeleted: false }).sort({ name: 1 });
    return sendSuccess(res, addons);
  })
);

const addonSchema = z.object({
  name: z.string().min(2),
  category: z.enum(['topping', 'extra-ingredient', 'sauce', 'beverage', 'side']).default('topping'),
  priceMinor: z.number().int().min(0),
  isVeg: z.boolean().default(true),
  isAvailable: z.boolean().default(true),
});

router.post(
  '/addons',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({ body: addonSchema }),
  asyncHandler(async (req, res) => {
    const addon = await AddonModel.create(req.body);
    return sendSuccess(res, addon, 'Add-on created', 201);
  })
);

router.put(
  '/addons/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({ body: addonSchema.partial() }),
  asyncHandler(async (req, res) => {
    const addon = await AddonModel.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: req.body },
      { new: true }
    );
    if (!addon) throw new AppError('Add-on not found', 404, 'NOT_FOUND');
    return sendSuccess(res, addon, 'Add-on updated');
  })
);

router.delete(
  '/addons/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    await AddonModel.updateOne({ _id: req.params.id }, { $set: { isDeleted: true } });
    return sendSuccess(res, null, 'Add-on deleted');
  })
);

export default router;
