import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, LocateFixed, MapPin, Plus, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';
import { Branch } from '../../types';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch, useAppSelector } from '../../store';
import { addToast } from '../../store/toastSlice';

export function CheckoutPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranchId } = useAppSelector((s) => s.cart);

  const [orderType, setOrderType] = useState<'delivery' | 'takeaway' | 'dine-in'>('delivery');
  const [branchId, setBranchId] = useState(selectedBranchId);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    recipientName: user?.name || '',
    phone: user?.phone || '',
    line1: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560038',
    latitude: undefined as number | undefined,
    longitude: undefined as number | undefined,
  });
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'razorpay' | 'upi' | 'card'>('razorpay');
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [idempotencyKey] = useState(() => `chk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: async () => (await api.get('/branches')).data.data,
  });

  const { data: cartData } = useQuery({
    queryKey: ['cart'],
    queryFn: async () => (await api.get('/cart')).data.data,
  });

  const { data: addresses = [] } = useQuery({
    queryKey: ['addresses'],
    queryFn: async () => (await api.get('/addresses')).data.data,
  });

  const { data: loyalty } = useQuery({
    queryKey: ['loyalty'],
    queryFn: async () => (await api.get('/loyalty')).data.data,
  });

  const activeBranchId = branchId || branches[0]?._id || '';
  const activeAddress =
    addresses.find((a: { _id: string }) => a._id === selectedAddressId) || addresses[0];

  const addAddressMut = useMutation({
    mutationFn: async () => api.post('/addresses', { ...newAddr, isDefault: true }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      setSelectedAddressId(res.data.data._id);
      setShowNewAddress(false);
      dispatch(addToast({ type: 'success', message: 'Address saved' }));
    },
  });

  const placeOrderMut = useMutation({
    mutationFn: async () => {
      const items = (cartData?.items || []).map((i: {
        foodItem: { _id: string };
        variation?: { _id: string };
        addons?: { _id: string }[];
        spiceLevel?: string;
        quantity: number;
        specialInstructions?: string;
      }) => ({
        foodItemId: i.foodItem._id,
        variationId: i.variation?._id,
        addonIds: (i.addons || []).map((a) => a._id),
        spiceLevel: i.spiceLevel,
        quantity: i.quantity,
        specialInstructions: i.specialInstructions,
      }));

      const orderRes = await api.post('/orders', {
        idempotencyKey,
        branchId: activeBranchId,
        orderType,
        items,
        customerInfo: {
          name: user?.name || 'Guest',
          phone: user?.phone || '9876543210',
          email: user?.email,
        },
        deliveryAddress:
          orderType === 'delivery' && activeAddress
            ? {
                line1: activeAddress.line1,
                line2: activeAddress.line2,
                landmark: activeAddress.landmark,
                city: activeAddress.city,
                state: activeAddress.state,
                postalCode: activeAddress.postalCode,
                latitude: activeAddress.latitude,
                longitude: activeAddress.longitude,
              }
            : undefined,
        deliveryInstructions,
        couponCode: cartData?.coupon?.code,
        redeemLoyaltyPoints: redeemPoints,
        paymentMethod,
      });

      const createdOrder = orderRes.data.data;

      if (paymentMethod !== 'cod') {
        const gwRes = await api.post('/payments/create-order', { orderId: createdOrder._id });
        const gw = gwRes.data.data;
        // In local test-mode without live Razorpay checkout popup, verify test payment
        if (gw.mode === 'simulated_test') {
          navigate(`/payment-gateway/${createdOrder._id}`, {
            state: { order: createdOrder, gatewayOrder: gw },
          });
          return createdOrder;
        }
      }

      navigate(`/orders/${createdOrder._id}`);
      return createdOrder;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      dispatch(addToast({ type: 'success', message: 'Order placed successfully!' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({
          type: 'error',
          message: err.response?.data?.message || 'Failed to place order',
        })
      );
    },
  });

  const handleUseGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setNewAddr((prev) => ({
        ...prev,
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      }));
      dispatch(addToast({ type: 'success', message: 'GPS coordinates attached to address' }));
    });
  };

  const summary = cartData?.summary || { totalMinor: 0, subtotalMinor: 0 };

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-6 sm:py-8">
      <h1 className="font-display text-3xl font-bold text-[#1F2937] mb-6">Checkout</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* Order Type & Branch */}
          <div className="bg-white rounded-2xl p-6 shadow-soft border border-orange-100 space-y-4">
            <h2 className="font-bold text-base">1. Order Type & Branch</h2>
            <div className="grid grid-cols-3 gap-3">
              {(['delivery', 'takeaway', 'dine-in'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setOrderType(t)}
                  className={`py-2.5 rounded-xl text-sm font-semibold capitalize border transition ${
                    orderType === t
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white text-gray-700 border-gray-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Restaurant Branch
              </label>
              <select
                value={activeBranchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
              >
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name} — {b.address.line1}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Delivery Address */}
          {orderType === 'delivery' && (
            <div className="bg-white rounded-2xl p-6 shadow-soft border border-orange-100 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#EA580C]" /> 2. Delivery Address
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewAddress((v) => !v)}
                  className="text-xs font-semibold text-[#EA580C] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add New Address
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {addresses.map((addr: { _id: string; label: string; line1: string; city: string; postalCode: string }) => {
                  const selected = (activeAddress?._id || '') === addr._id;
                  return (
                    <button
                      key={addr._id}
                      type="button"
                      onClick={() => setSelectedAddressId(addr._id)}
                      className={`p-3.5 rounded-xl border text-left transition ${
                        selected ? 'border-[#EA580C] bg-orange-50' : 'border-gray-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase text-[#EA580C]">
                          {addr.label}
                        </span>
                        {selected && <CheckCircle2 className="w-4 h-4 text-[#EA580C]" />}
                      </div>
                      <p className="text-xs text-gray-700 mt-1">{addr.line1}</p>
                      <p className="text-xs text-gray-500">
                        {addr.city} - {addr.postalCode}
                      </p>
                    </button>
                  );
                })}
              </div>

              {showNewAddress && (
                <div className="p-4 rounded-xl bg-[#FFF7ED] border border-orange-200 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold">New Delivery Address</span>
                    <button
                      type="button"
                      onClick={handleUseGps}
                      className="text-xs font-semibold text-[#EA580C] flex items-center gap-1"
                    >
                      <LocateFixed className="w-3.5 h-3.5" /> Detect GPS
                    </button>
                  </div>
                  <input
                    placeholder="Street / Flat / Building"
                    value={newAddr.line1}
                    onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                    className="w-full rounded-xl border border-gray-200 p-2 text-sm bg-white"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      placeholder="City"
                      value={newAddr.city}
                      onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                      className="rounded-xl border border-gray-200 p-2 text-sm bg-white"
                    />
                    <input
                      placeholder="State"
                      value={newAddr.state}
                      onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                      className="rounded-xl border border-gray-200 p-2 text-sm bg-white"
                    />
                    <input
                      placeholder="Pincode"
                      value={newAddr.postalCode}
                      onChange={(e) => setNewAddr({ ...newAddr, postalCode: e.target.value })}
                      className="rounded-xl border border-gray-200 p-2 text-sm bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => addAddressMut.mutate()}
                    className="px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold"
                  >
                    Save Address
                  </button>
                </div>
              )}

              <input
                placeholder="Delivery instructions (e.g., Leave at gate, ring bell)"
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
              />
            </div>
          )}

          {/* Payment Method */}
          <div className="bg-white rounded-2xl p-6 shadow-soft border border-orange-100 space-y-4">
            <h2 className="font-bold text-base flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#EA580C]" /> 3. Payment Method
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { id: 'razorpay', label: 'Razorpay (Test)' },
                { id: 'upi', label: 'UPI' },
                { id: 'card', label: 'Card' },
                { id: 'cod', label: 'Cash on Delivery' },
              ].map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setPaymentMethod(pm.id as typeof paymentMethod)}
                  className={`p-3 rounded-xl border text-xs font-semibold transition ${
                    paymentMethod === pm.id
                      ? 'border-[#EA580C] bg-orange-50 text-[#EA580C]'
                      : 'border-gray-200 text-gray-700'
                  }`}
                >
                  {pm.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Summary */}
        <div className="bg-white rounded-2xl p-6 shadow-soft border border-orange-100 h-fit space-y-4">
          <h2 className="font-display font-bold text-lg">Order Summary</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Items ({cartData?.items?.length || 0})</span>
              <span>{formatCurrency(summary.subtotalMinor)}</span>
            </div>
            <div className="flex justify-between font-bold text-base border-t pt-3">
              <span>Payable Amount</span>
              <span className="text-[#EA580C]">{formatCurrency(summary.totalMinor)}</span>
            </div>
          </div>

          {loyalty?.points > 0 && (
            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
              <p className="text-xs font-semibold text-amber-900">
                Available Loyalty Points: {loyalty.points}
              </p>
              <input
                type="number"
                min={0}
                max={loyalty.points}
                value={redeemPoints}
                onChange={(e) =>
                  setRedeemPoints(Math.min(loyalty.points, Math.max(0, Number(e.target.value))))
                }
                placeholder="Points to redeem"
                className="mt-1.5 w-full rounded-lg border border-amber-200 p-1.5 text-xs bg-white"
              />
            </div>
          )}

          <button
            type="button"
            disabled={placeOrderMut.isPending || !cartData?.items?.length}
            onClick={() => placeOrderMut.mutate()}
            className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 disabled:bg-gray-300 text-white font-bold text-sm transition shadow-md flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            {placeOrderMut.isPending ? 'Placing Order...' : 'Place Order'}
          </button>
        </div>
      </div>
    </div>
  );
}
