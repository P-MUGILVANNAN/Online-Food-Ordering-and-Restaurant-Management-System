import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function CartPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [couponInput, setCouponInput] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['cart'],
    queryFn: async () => (await api.get('/cart')).data.data,
  });

  const updateQtyMut = useMutation({
    mutationFn: async ({ itemId, quantity }: { itemId: string; quantity: number }) =>
      api.patch(`/cart/items/${itemId}`, { quantity }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
  });

  const removeItemMut = useMutation({
    mutationFn: async (itemId: string) => api.delete(`/cart/items/${itemId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      dispatch(addToast({ type: 'info', message: 'Item removed' }));
    },
  });

  const applyCouponMut = useMutation({
    mutationFn: async (code: string) => api.post('/cart/coupon', { code }),
    onSuccess: (_res, code) => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      dispatch(
        addToast({
          type: 'success',
          message: code ? `Coupon ${code.toUpperCase()} applied!` : 'Coupon removed',
        })
      );
      setCouponInput('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({
          type: 'error',
          message: err.response?.data?.message || 'Invalid coupon code',
        })
      );
    },
  });

  if (isLoading) {
    return <div className="max-w-5xl mx-auto p-8 text-center">Loading your cart...</div>;
  }

  const items = data?.items || [];
  const summary = data?.summary || {
    subtotalMinor: 0,
    discountMinor: 0,
    taxMinor: 0,
    packagingChargeMinor: 0,
    deliveryChargeMinor: 0,
    totalMinor: 0,
  };

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-3xl p-12 shadow-soft border border-orange-100">
          <ShoppingBag className="w-14 h-14 text-orange-300 mx-auto mb-4" />
          <h2 className="font-display text-2xl font-bold text-[#1F2937]">Your cart is empty</h2>
          <p className="text-sm text-gray-500 mt-2 mb-6">
            Explore our freshly cooked biryanis, curries, dosas, and wood-fired pizzas!
          </p>
          <Link
            to="/menu"
            className="inline-flex px-6 py-3 rounded-xl bg-[#EA580C] text-white font-semibold text-sm hover:bg-[#C2410C] transition"
          >
            Browse Menu
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-6 sm:py-8">
      <h1 className="font-display text-3xl font-bold text-[#1F2937] mb-6">Your Shopping Cart</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Items */}
        <div className="lg:col-span-2 space-y-4">
          {items.map((item: {
            _id: string;
            foodItem: { _id: string; name: string; images: string[] };
            variation?: { name: string };
            addons?: { name: string }[];
            spiceLevel?: string;
            specialInstructions?: string;
            quantity: number;
            unitPriceMinor: number;
            totalPriceMinor: number;
          }) => (
            <div
              key={item._id}
              className="bg-white rounded-2xl p-4 shadow-soft border border-orange-100 flex items-center gap-4"
            >
              <img
                src={item.foodItem.images?.[0] || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200'}
                alt={item.foodItem.name}
                className="w-20 h-20 rounded-xl object-cover shrink-0"
              />
              <div className="flex-1 min-w-0">
                <Link
                  to={`/food/${item.foodItem._id}`}
                  className="font-semibold text-base text-[#1F2937] hover:text-[#EA580C] truncate block"
                >
                  {item.foodItem.name}
                </Link>
                <div className="text-xs text-gray-500 mt-0.5 space-x-2">
                  {item.variation && <span>{item.variation.name}</span>}
                  {item.spiceLevel && <span className="capitalize">• {item.spiceLevel}</span>}
                  {item.addons && item.addons.length > 0 && (
                    <span>• +{item.addons.map((a) => a.name).join(', ')}</span>
                  )}
                </div>
                {item.specialInstructions && (
                  <p className="text-xs text-amber-700 mt-1 italic">
                    Note: {item.specialInstructions}
                  </p>
                )}
                <div className="font-bold text-sm text-[#EA580C] mt-1.5">
                  {formatCurrency(item.totalPriceMinor)}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center border border-gray-200 rounded-xl">
                  <button
                    onClick={() =>
                      updateQtyMut.mutate({ itemId: item._id, quantity: item.quantity - 1 })
                    }
                    className="p-2 hover:text-[#EA580C]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2.5 text-sm font-bold">{item.quantity}</span>
                  <button
                    onClick={() =>
                      updateQtyMut.mutate({ itemId: item._id, quantity: item.quantity + 1 })
                    }
                    className="p-2 hover:text-[#EA580C]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  onClick={() => removeItemMut.mutate(item._id)}
                  className="p-2 text-gray-400 hover:text-red-600"
                  aria-label="Remove item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          <Link to="/menu" className="inline-block text-sm font-semibold text-[#EA580C] hover:underline">
            + Continue Shopping
          </Link>
        </div>

        {/* Summary */}
        <div className="bg-white rounded-2xl p-6 shadow-soft border border-orange-100 h-fit space-y-5">
          <h2 className="font-display font-bold text-lg text-[#1F2937]">Bill Summary</h2>

          {/* Coupon */}
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">
              Apply Coupon Code
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="e.g. WELCOME20"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
                />
              </div>
              <button
                type="button"
                onClick={() => applyCouponMut.mutate(couponInput)}
                className="px-4 py-2 rounded-xl bg-[#1F2937] text-white text-xs font-semibold hover:bg-black"
              >
                Apply
              </button>
            </div>
            {data?.coupon && (
              <div className="mt-2 flex items-center justify-between text-xs text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg">
                <span>Applied: <strong>{data.coupon.code}</strong></span>
                <button onClick={() => applyCouponMut.mutate('')} className="underline">
                  Remove
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2.5 text-sm border-t border-gray-100 pt-4">
            <div className="flex justify-between">
              <span className="text-gray-600">Subtotal</span>
              <span className="font-semibold">{formatCurrency(summary.subtotalMinor)}</span>
            </div>
            {summary.discountMinor > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Coupon Discount</span>
                <span>-{formatCurrency(summary.discountMinor)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-gray-600">Taxes & GST</span>
              <span>{formatCurrency(summary.taxMinor)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Packaging Charges</span>
              <span>{formatCurrency(summary.packagingChargeMinor)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Delivery Charges</span>
              <span>
                {summary.deliveryChargeMinor === 0
                  ? 'FREE'
                  : formatCurrency(summary.deliveryChargeMinor)}
              </span>
            </div>
            <div className="flex justify-between text-base font-extrabold text-[#1F2937] border-t border-gray-100 pt-3">
              <span>Total Payable</span>
              <span className="text-[#EA580C]">{formatCurrency(summary.totalMinor)}</span>
            </div>
          </div>

          <button
            onClick={() => navigate('/checkout')}
            className="w-full py-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-sm transition shadow-md"
          >
            Proceed to Checkout →
          </button>
        </div>
      </div>
    </div>
  );
}
