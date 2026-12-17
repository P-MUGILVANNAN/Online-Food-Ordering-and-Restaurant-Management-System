import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Clock, Flame, Minus, Plus, ShoppingBag, Star } from 'lucide-react';
import { api } from '../../services/api';
import { Addon, FoodItem, FoodVariation } from '../../types';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch, useAppSelector } from '../../store';
import { addToast } from '../../store/toastSlice';
import { FoodCard } from '../../components/customer/FoodCard';

export function FoodDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const { selectedBranchId } = useAppSelector((s) => s.cart);

  const [selectedVariationId, setSelectedVariationId] = useState<string>('');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [spiceLevel, setSpiceLevel] = useState<'mild' | 'medium' | 'hot' | 'extra-hot'>('medium');
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['food', id],
    queryFn: async () => (await api.get(`/foods/${id}`)).data.data,
  });

  const food: FoodItem | undefined = data?.food;
  const variations: FoodVariation[] = data?.variations || [];
  const reviews = data?.reviews || [];
  const related: FoodItem[] = data?.related || [];

  useEffect(() => {
    if (variations.length > 0 && !selectedVariationId) {
      const def = variations.find((v) => v.isDefault) || variations[0];
      setSelectedVariationId(def._id);
    }
  }, [variations, selectedVariationId]);

  const addMutation = useMutation({
    mutationFn: async () =>
      api.post('/cart/items', {
        foodItemId: food!._id,
        branchId: selectedBranchId || undefined,
        variationId: selectedVariationId || undefined,
        addonIds: selectedAddonIds,
        spiceLevel,
        quantity,
        specialInstructions: specialInstructions.trim() || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      dispatch(addToast({ type: 'success', message: `${food?.name} added to cart!` }));
      navigate('/cart');
    },
    onError: () => {
      dispatch(addToast({ type: 'error', message: 'Failed to add item to cart' }));
    },
  });

  if (isLoading) {
    return <div className="max-w-6xl mx-auto p-8 text-center">Loading dish details...</div>;
  }

  if (!food) {
    return <div className="max-w-6xl mx-auto p-8 text-center">Food item not found.</div>;
  }

  const selectedVar = variations.find((v) => v._id === selectedVariationId);
  const selectedAddons = (food.addonIds || []).filter((a: Addon) =>
    selectedAddonIds.includes(a._id)
  );
  const unitPriceMinor =
    food.sellingPriceMinor +
    (selectedVar?.priceDeltaMinor || 0) +
    selectedAddons.reduce((s: number, a: Addon) => s + a.priceMinor, 0);
  const totalPriceMinor = unitPriceMinor * quantity;

  const toggleAddon = (addonId: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((x) => x !== addonId) : [...prev, addonId]
    );
  };

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-6 sm:py-8">
      <button
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-[#EA580C] mb-6"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Menu
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 bg-white rounded-3xl p-6 sm:p-8 shadow-soft border border-orange-100">
        {/* Image & Nutrition */}
        <div>
          <div className="rounded-2xl overflow-hidden h-80 sm:h-96 bg-orange-50">
            <img
              src={food.images?.[0] || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800'}
              alt={food.name}
              className="w-full h-full object-cover"
            />
          </div>

          {food.ingredientsList?.length > 0 && (
            <div className="mt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                Key Ingredients
              </h3>
              <div className="flex flex-wrap gap-2">
                {food.ingredientsList.map((ing) => (
                  <span
                    key={ing}
                    className="px-3 py-1 rounded-full bg-orange-50 text-xs font-medium text-[#1F2937]"
                  >
                    {ing}
                  </span>
                ))}
              </div>
            </div>
          )}

          {food.nutrition && (
            <div className="mt-5 grid grid-cols-4 gap-2 bg-[#FFF7ED] p-3 rounded-2xl text-center">
              <div>
                <p className="text-[11px] text-gray-500">Calories</p>
                <p className="font-bold text-sm">{food.nutrition.calories || 350} kcal</p>
              </div>
              <div>
                <p className="text-[11px] text-gray-500">Protein</p>
                <p className="font-bold text-sm">{food.nutrition.proteinGrams || 15}g</p>
              </div>
              <div>
                <p className="text-[11px] text-gray-500">Carbs</p>
                <p className="font-bold text-sm">{food.nutrition.carbsGrams || 40}g</p>
              </div>
              <div>
                <p className="text-[11px] text-gray-500">Fat</p>
                <p className="font-bold text-sm">{food.nutrition.fatGrams || 12}g</p>
              </div>
            </div>
          )}

          {food.allergens?.length > 0 && (
            <p className="mt-3 text-xs text-amber-700 font-medium">
              Allergen Info: Contains {food.allergens.join(', ')}
            </p>
          )}
        </div>

        {/* Customization Controls */}
        <div className="flex flex-col">
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-emerald-600" />
              {food.averageRating.toFixed(1)} ({food.reviewCount} reviews)
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-50 text-[#EA580C] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> {food.prepTimeMinutes} mins
            </span>
          </div>

          <h1 className="font-display text-3xl font-bold text-[#1F2937]">{food.name}</h1>
          <p className="text-sm text-gray-600 mt-2 leading-relaxed">{food.description}</p>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[#EA580C]">
              {formatCurrency(unitPriceMinor)}
            </span>
            {food.originalPriceMinor > food.sellingPriceMinor && (
              <span className="text-sm text-gray-400 line-through">
                {formatCurrency(food.originalPriceMinor)}
              </span>
            )}
          </div>

          {/* Portion Sizes */}
          {variations.length > 0 && (
            <div className="mt-6">
              <h3 className="text-sm font-bold text-[#1F2937] mb-2">Select Portion Size</h3>
              <div className="grid grid-cols-2 gap-2.5">
                {variations.map((v) => (
                  <button
                    key={v._id}
                    type="button"
                    onClick={() => setSelectedVariationId(v._id)}
                    className={`p-3 rounded-xl border text-left transition ${
                      selectedVariationId === v._id
                        ? 'border-[#EA580C] bg-orange-50'
                        : 'border-gray-200 hover:border-orange-200'
                    }`}
                  >
                    <div className="font-semibold text-sm">{v.name}</div>
                    <div className="text-xs text-gray-500">
                      {v.priceDeltaMinor > 0 ? `+${formatCurrency(v.priceDeltaMinor)}` : 'Standard'}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Spice Level */}
          <div className="mt-5">
            <h3 className="text-sm font-bold text-[#1F2937] mb-2 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#EA580C]" /> Spice Level
            </h3>
            <div className="flex flex-wrap gap-2">
              {(food.spiceLevels || ['mild', 'medium', 'hot']).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSpiceLevel(lvl)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize border transition ${
                    spiceLevel === lvl
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white text-gray-700 border-gray-200'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Add-ons */}
          {food.addonIds?.length > 0 && (
            <div className="mt-5">
              <h3 className="text-sm font-bold text-[#1F2937] mb-2">Extra Toppings & Add-ons</h3>
              <div className="space-y-2">
                {food.addonIds.map((addon: Addon) => {
                  const checked = selectedAddonIds.includes(addon._id);
                  return (
                    <label
                      key={addon._id}
                      className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer ${
                        checked ? 'border-[#EA580C] bg-orange-50/50' : 'border-gray-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAddon(addon._id)}
                          className="accent-[#EA580C]"
                        />
                        <span className="text-sm font-medium">{addon.name}</span>
                      </div>
                      <span className="text-xs font-semibold text-gray-600">
                        +{formatCurrency(addon.priceMinor)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Special Cooking Instructions */}
          <div className="mt-5">
            <label className="block text-sm font-bold text-[#1F2937] mb-1.5">
              Special Cooking Instructions
            </label>
            <textarea
              rows={2}
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="e.g., Less oil, no garlic, extra crispy..."
              className="w-full rounded-xl border border-gray-200 p-3 text-sm focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          {/* Quantity & Add to Cart */}
          <div className="mt-6 pt-5 border-t border-gray-100 flex items-center gap-4">
            <div className="flex items-center border border-gray-200 rounded-xl bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="p-3 hover:text-[#EA580C]"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 font-bold text-sm">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                className="p-3 hover:text-[#EA580C]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!food.isAvailable || addMutation.isPending}
              onClick={() => {
                if (!isAuthenticated) {
                  dispatch(addToast({ type: 'info', message: 'Sign in to add items to cart' }));
                  return navigate('/login');
                }
                addMutation.mutate();
              }}
              className="flex-1 flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-gray-300 text-white font-bold text-sm transition shadow-md"
            >
              <ShoppingBag className="w-4 h-4" />
              {food.isAvailable
                ? `Add to Cart • ${formatCurrency(totalPriceMinor)}`
                : 'Currently Unavailable'}
            </button>
          </div>
        </div>
      </div>

      {/* Reviews */}
      {reviews.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-bold mb-5">Customer Reviews</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((rev: { _id: string; rating: number; comment: string; adminReply?: string; customerId?: { name: string } }) => (
              <div key={rev._id} className="bg-white rounded-2xl p-5 border border-orange-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-sm">{rev.customerId?.name || 'Customer'}</span>
                  <span className="text-xs font-bold text-[#F59E0B]">{rev.rating} ★</span>
                </div>
                <p className="text-sm text-gray-700">{rev.comment}</p>
                {rev.adminReply && (
                  <div className="mt-3 p-2.5 rounded-xl bg-orange-50 text-xs text-gray-700">
                    <strong>Restaurant Reply:</strong> {rev.adminReply}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Related Dishes */}
      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-bold mb-5">You Might Also Like</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((item) => (
              <FoodCard key={item._id} food={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
