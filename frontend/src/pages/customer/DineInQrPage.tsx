import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { QrCode, Receipt, ShoppingBag } from 'lucide-react';
import { api } from '../../services/api';
import { FoodItem } from '../../types';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch, useAppSelector } from '../../store';
import { addToast } from '../../store/toastSlice';

export function DineInQrPage() {
  const { branchCode, tableNumber } = useParams();
  const [searchParams] = useSearchParams();
  const dispatch = useAppDispatch();
  const { isAuthenticated, user } = useAppSelector((s) => s.auth);
  const qrToken = searchParams.get('token') || '';

  const [sessionData, setSessionData] = useState<{
    session: { _id: string; sessionToken: string };
    table: { _id: string; tableNumber: string; branchId: { _id: string; name: string } };
  } | null>(null);
  const [selectedItems, setSelectedItems] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!qrToken) return;
    api
      .post('/dine-in/session/start', { qrToken })
      .then((res) => setSessionData(res.data.data))
      .catch(() =>
        dispatch(addToast({ type: 'error', message: 'Invalid or expired table QR code' }))
      );
  }, [qrToken, dispatch]);

  const { data: foods = [] } = useQuery<FoodItem[]>({
    queryKey: ['foods', 'dinein'],
    queryFn: async () => (await api.get('/foods?limit=30')).data.data,
  });

  const placeDineInMut = useMutation({
    mutationFn: async () => {
      if (!sessionData) throw new Error('No active session');
      const items = Object.entries(selectedItems)
        .filter(([, qty]) => qty > 0)
        .map(([foodItemId, quantity]) => ({ foodItemId, quantity }));

      return api.post('/orders', {
        branchId: sessionData.table.branchId._id,
        orderType: 'dine-in',
        tableId: sessionData.table._id,
        dineInSessionId: sessionData.session._id,
        items,
        customerInfo: {
          name: user?.name || 'Dine-In Guest',
          phone: user?.phone || '9876543210',
        },
        paymentMethod: 'cod',
      });
    },
    onSuccess: () => {
      setSelectedItems({});
      dispatch(addToast({ type: 'success', message: 'Order sent to kitchen!' }));
    },
    onError: () => {
      dispatch(
        addToast({
          type: 'error',
          message: isAuthenticated
            ? 'Could not place dine-in order'
            : 'Please sign in to place your table order',
        })
      );
    },
  });

  const requestBillMut = useMutation({
    mutationFn: async () =>
      api.post(`/dine-in/session/${sessionData?.session.sessionToken}/request-bill`),
    onSuccess: (res) => {
      dispatch(
        addToast({
          type: 'info',
          message: `Bill requested! Total: ${formatCurrency(res.data.data.grandTotalMinor)}`,
        })
      );
    },
  });

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-6 sm:py-8 space-y-6">
      <div className="bg-white rounded-3xl p-6 shadow-soft border border-orange-100 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
            <QrCode className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#1F2937]">
              Dine-In Menu • Table {tableNumber}
            </h1>
            <p className="text-xs text-gray-500">
              Branch: {sessionData?.table?.branchId?.name || branchCode}
            </p>
          </div>
        </div>

        {sessionData && (
          <button
            onClick={() => requestBillMut.mutate()}
            className="px-4 py-2.5 rounded-xl border border-[#EA580C] text-[#EA580C] text-xs font-bold flex items-center gap-1.5"
          >
            <Receipt className="w-4 h-4" /> Request Final Bill
          </button>
        )}
      </div>

      {!isAuthenticated && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3">
          <p className="text-xs text-amber-900 font-medium">
            Sign in to send your table order directly to the kitchen.
          </p>
          <Link to="/login" className="px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-bold shrink-0">
            Sign In
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {foods.map((food) => {
          const qty = selectedItems[food._id] || 0;
          return (
            <div
              key={food._id}
              className="bg-white rounded-2xl p-4 shadow-soft border border-orange-100 flex items-center gap-3"
            >
              <img
                src={food.images?.[0]}
                alt={food.name}
                className="w-16 h-16 rounded-xl object-cover shrink-0"
              />
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-sm truncate">{food.name}</h3>
                <p className="text-xs font-bold text-[#EA580C] mt-0.5">
                  {formatCurrency(food.sellingPriceMinor)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {qty > 0 && (
                  <button
                    onClick={() =>
                      setSelectedItems((p) => ({ ...p, [food._id]: Math.max(0, qty - 1) }))
                    }
                    className="w-7 h-7 rounded-lg bg-gray-100 font-bold text-sm"
                  >
                    -
                  </button>
                )}
                {qty > 0 && <span className="text-xs font-bold w-5 text-center">{qty}</span>}
                <button
                  onClick={() => setSelectedItems((p) => ({ ...p, [food._id]: qty + 1 }))}
                  className="px-2.5 py-1.5 rounded-lg bg-[#EA580C] text-white text-xs font-semibold"
                >
                  + Add
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {Object.values(selectedItems).some((q) => q > 0) && (
        <div className="sticky bottom-4 flex justify-end">
          <button
            onClick={() => placeDineInMut.mutate()}
            disabled={placeDineInMut.isPending}
            className="px-6 py-3.5 rounded-2xl bg-[#16A34A] text-white font-bold text-sm shadow-xl flex items-center gap-2"
          >
            <ShoppingBag className="w-4 h-4" /> Send Order to Kitchen
          </button>
        </div>
      )}
    </div>
  );
}
