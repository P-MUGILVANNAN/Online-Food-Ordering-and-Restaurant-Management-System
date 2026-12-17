import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Download, Star, XCircle } from 'lucide-react';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { Order } from '../../types';
import { formatCurrency, formatDateTime, getStatusColor } from '../../utils/format';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

const TIMELINE_STEPS = [
  'Order Placed',
  'Order Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Out for Delivery',
  'Delivered',
];

export function OrderTrackingPage() {
  const { id } = useParams();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [reviewFoodId, setReviewFoodId] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['order', id],
    enabled: Boolean(id),
    queryFn: async () => (await api.get(`/orders/${id}`)).data.data,
    retry: 1,
  });

  const order: Order | undefined = data?.order;
  const resolvedId = order?._id || id;

  useEffect(() => {
    if (!resolvedId) return;
    const socket = getSocket();
    socket.emit('join:order', resolvedId);
    const onUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['order', id] });
    };
    socket.on('order:updated', onUpdated);
    return () => {
      socket.emit('leave:order', resolvedId);
      socket.off('order:updated', onUpdated);
    };
  }, [resolvedId, id, queryClient]);

  const cancelMut = useMutation({
    mutationFn: async () =>
      api.post(`/orders/${resolvedId}/cancel`, { reason: 'Cancelled by customer' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['order', id] });
      dispatch(addToast({ type: 'info', message: 'Order cancelled' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({ type: 'error', message: err.response?.data?.message || 'Cannot cancel order' })
      );
    },
  });

  const reviewMut = useMutation({
    mutationFn: async () =>
      api.post('/reviews', {
        orderId: resolvedId,
        foodItemId: reviewFoodId || order?.items[0]?.foodItemId,
        rating,
        comment,
      }),
    onSuccess: () => {
      setComment('');
      dispatch(addToast({ type: 'success', message: 'Thank you for your review!' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({ type: 'error', message: err.response?.data?.message || 'Could not submit review' })
      );
    },
  });

  if (isLoading) {
    return (
      <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 xl:px-10 py-12 text-center">
        Loading order details...
      </div>
    );
  }
  if (isError) {
    const errMsg =
      (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
      'Unable to load order details';
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center bg-white rounded-3xl mt-8 border border-orange-100 shadow-soft space-y-4">
        <p className="text-red-600 font-semibold">{errMsg}</p>
        <button
          onClick={() => refetch()}
          className="px-5 py-2.5 rounded-xl bg-[#EA580C] text-white text-sm font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!order) {
    return (
      <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 xl:px-10 py-12 text-center">
        Order not found.
      </div>
    );
  }

  const steps =
    order.orderType === 'delivery'
      ? TIMELINE_STEPS
      : TIMELINE_STEPS.filter((s) => s !== 'Out for Delivery');
  const currentIdx = steps.indexOf(order.status);

  const downloadPdf = async () => {
    const res = await api.get(`/invoices/${order._id}/pdf`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `invoice-${order.orderNumber}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-6 sm:py-8 space-y-6">
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-soft border border-orange-100">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#1F2937]">
              Order {order.orderNumber}
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Placed on {formatDateTime(order.createdAt)} • {order.orderType.toUpperCase()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border ${getStatusColor(
                order.status
              )}`}
            >
              {order.status}
            </span>
            <button
              onClick={downloadPdf}
              className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-semibold flex items-center gap-1 hover:border-[#EA580C]"
            >
              <Download className="w-3.5 h-3.5" /> PDF Invoice
            </button>
          </div>
        </div>

        {/* Visual Progress Timeline */}
        {['Cancelled', 'Rejected', 'Refund Initiated'].includes(order.status) ? (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-3 text-red-800 text-sm">
            <XCircle className="w-5 h-5 shrink-0" />
            <span>This order is marked as {order.status}.</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 my-6">
            {steps.map((step, idx) => {
              const completed = currentIdx >= idx;
              return (
                <div key={step} className="flex flex-col items-center text-center">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center mb-2 ${
                      completed ? 'bg-[#16A34A] text-white' : 'bg-gray-100 text-gray-400'
                    }`}
                  >
                    {completed ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-4 h-4" />}
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      completed ? 'text-[#1F2937]' : 'text-gray-400'
                    }`}
                  >
                    {step}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Delivery OTP & Partner */}
        {order.orderType === 'delivery' && order.deliveryOtp && order.status !== 'Delivered' && (
          <div className="mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-amber-900">Delivery Confirmation OTP</p>
              <p className="text-xs text-amber-700">
                Share this OTP with your delivery partner upon arrival
              </p>
            </div>
            <span className="px-4 py-1.5 rounded-xl bg-white font-mono font-extrabold text-lg text-[#EA580C] border border-amber-200">
              {order.deliveryOtp}
            </span>
          </div>
        )}

        {order.assignedDeliveryPartnerId && (
          <div className="mt-3 text-xs text-gray-600">
            Delivery Partner: <strong>{order.assignedDeliveryPartnerId.name}</strong> (
            {order.assignedDeliveryPartnerId.phone})
          </div>
        )}

        {['Order Placed', 'Order Confirmed'].includes(order.status) && (
          <button
            onClick={() => cancelMut.mutate()}
            disabled={cancelMut.isPending}
            className="mt-5 px-4 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50"
          >
            Cancel Order
          </button>
        )}
      </div>

      {/* Items & Bill */}
      <div className="bg-white rounded-3xl p-6 shadow-soft border border-orange-100 space-y-4">
        <h2 className="font-bold text-base">Order Summary</h2>
        <div className="divide-y divide-gray-100">
          {order.items.map((item, idx) => (
            <div key={idx} className="py-3 flex justify-between text-sm">
              <div>
                <p className="font-semibold">
                  {item.quantity} × {item.name}{' '}
                  {item.variationName && (
                    <span className="text-gray-400 font-normal">({item.variationName})</span>
                  )}
                </p>
                {item.addons?.length > 0 && (
                  <p className="text-xs text-gray-500">
                    Add-ons: {item.addons.map((a) => a.name).join(', ')}
                  </p>
                )}
              </div>
              <span className="font-semibold">{formatCurrency(item.totalPriceMinor)}</span>
            </div>
          ))}
        </div>

        <div className="border-t pt-3 space-y-1.5 text-sm">
          <div className="flex justify-between text-gray-600">
            <span>Subtotal</span>
            <span>{formatCurrency(order.subtotalMinor)}</span>
          </div>
          <div className="flex justify-between text-gray-600">
            <span>Taxes</span>
            <span>{formatCurrency(order.taxMinor)}</span>
          </div>
          <div className="flex justify-between font-bold text-base pt-2">
            <span>Total Paid / Payable</span>
            <span className="text-[#EA580C]">{formatCurrency(order.totalMinor)}</span>
          </div>
        </div>
      </div>

      {/* Review form for Delivered orders */}
      {order.status === 'Delivered' && (
        <div className="bg-white rounded-3xl p-6 shadow-soft border border-orange-100 space-y-4">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Star className="w-4 h-4 text-[#F59E0B]" /> Rate Your Order
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={reviewFoodId || order.items[0]?.foodItemId}
              onChange={(e) => setReviewFoodId(e.target.value)}
              className="rounded-xl border border-gray-200 p-2.5 text-sm"
            >
              {order.items.map((item, idx) => (
                <option key={idx} value={item.foodItemId}>
                  {item.name}
                </option>
              ))}
            </select>
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="rounded-xl border border-gray-200 p-2.5 text-sm"
            >
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>
                  {r} Stars
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share your feedback about the dish..."
            className="w-full rounded-xl border border-gray-200 p-3 text-sm"
          />
          <button
            onClick={() => reviewMut.mutate()}
            disabled={!comment.trim() || reviewMut.isPending}
            className="px-5 py-2.5 rounded-xl bg-[#EA580C] text-white text-xs font-semibold disabled:opacity-50"
          >
            Submit Review
          </button>
        </div>
      )}
    </div>
  );
}
