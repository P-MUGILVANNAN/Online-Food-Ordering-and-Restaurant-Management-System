import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, Eye, MapPin, Phone } from 'lucide-react';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { Order } from '../../types';
import { formatCurrency, getStatusColor } from '../../utils/format';
import { OrderDetailsModal } from '../../components/common/OrderDetailsModal';
import { ModalPortal } from '../../components/common/ModalPortal';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function DeliveryActiveDeliveriesPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [failModalId, setFailModalId] = useState<string | null>(null);
  const [failureReason, setFailureReason] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const { data: deliveries = [], isLoading } = useQuery({
    queryKey: ['deliveries', 'active'],
    queryFn: async () => (await api.get('/deliveries?statusGroup=active')).data.data,
    refetchInterval: 15000,
  });

  useEffect(() => {
    const socket = getSocket();
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['deliveries'] });
    socket.on('order:updated', refresh);
    return () => {
      socket.off('order:updated', refresh);
    };
  }, [queryClient]);

  const updateMut = useMutation({
    mutationFn: async ({
      id,
      status,
      otpCode,
      reason,
    }: {
      id: string;
      status: string;
      otpCode?: string;
      reason?: string;
    }) => api.patch(`/deliveries/${id}/status`, { status, otpCode, failureReason: reason }),
    onSuccess: (_res, vars) => {
      setFailModalId(null);
      setFailureReason('');
      queryClient.invalidateQueries({ queryKey: ['deliveries'] });
      queryClient.invalidateQueries({ queryKey: ['delivery-stats'] });
      dispatch(
        addToast({
          type: 'success',
          message:
            vars.status === 'Delivered'
              ? 'Delivery verified & completed!'
              : 'Delivery failure reported',
        })
      );
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(addToast({ type: 'error', message: err.response?.data?.message || 'Action failed' }));
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1F2937]">Active Deliveries</h1>
        <p className="text-xs text-gray-500">
          Orders currently out for delivery. Verify customer OTP to complete delivery.
        </p>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-sm text-gray-500">Loading active deliveries...</div>
      ) : deliveries.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-gray-200 text-gray-500 text-sm">
          No active deliveries in transit.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {deliveries.map((d: {
            _id: string;
            status: string;
            pickedUpAt?: string;
            assignedAt: string;
            branchId?: { name: string };
            orderId: Order & { deliveryInstructions?: string };
          }) => {
            const startMs = new Date(d.pickedUpAt || d.assignedAt).getTime();
            const elapsedMins = Math.max(0, Math.floor((now - startMs) / 60000));
            const addrStr = `${d.orderId?.deliveryAddress?.line1 || ''}, ${
              d.orderId?.deliveryAddress?.city || ''
            } ${d.orderId?.deliveryAddress?.postalCode || ''}`;
            const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              addrStr
            )}`;
            const isCod = d.orderId?.paymentMethod === 'cod' && d.orderId?.paymentStatus !== 'Paid';

            return (
              <div
                key={d._id}
                className="bg-white rounded-2xl p-5 border border-orange-200 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-lg text-[#EA580C]">
                      {d.orderId?.orderNumber}
                    </span>
                    <p className="text-[11px] text-gray-400">From: {d.branchId?.name}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-gray-700 bg-gray-100 px-2.5 py-1 rounded-lg flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#EA580C]" /> {elapsedMins}m
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getStatusColor(
                        d.status
                      )}`}
                    >
                      {d.status}
                    </span>
                  </div>
                </div>

                {/* Progress Timeline */}
                <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">✓ Assigned</div>
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">✓ Picked Up</div>
                  <div className="p-1.5 rounded-lg bg-orange-50 text-[#EA580C]">● In Transit</div>
                </div>

                <div className="bg-gray-50 rounded-xl p-3.5 space-y-2 text-xs">
                  <div className="font-bold text-sm text-[#1F2937]">
                    {d.orderId?.customerInfo?.name}
                  </div>
                  <div className="flex items-start gap-1.5 text-gray-600">
                    <MapPin className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
                    <span>{addrStr}</span>
                  </div>
                  {d.orderId?.deliveryInstructions && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded-lg">
                      Instructions: {d.orderId.deliveryInstructions}
                    </div>
                  )}
                  <div className="font-bold text-sm text-[#1F2937] pt-1">
                    {isCod
                      ? `Collect COD: ${formatCurrency(d.orderId?.totalMinor || 0)}`
                      : `Paid (${d.orderId?.paymentMethod?.toUpperCase()})`}
                  </div>
                </div>

                {/* Quick Communication & Maps */}
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`tel:${d.orderId?.customerInfo?.phone}`}
                    className="flex-1 py-2 px-3 rounded-xl border border-gray-200 hover:border-[#EA580C] text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#EA580C]" /> Call Customer
                  </a>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-2 px-3 rounded-xl border border-gray-200 hover:border-[#EA580C] text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#EA580C]" /> Open Maps
                  </a>
                  <button
                    onClick={() => setSelectedOrder(d.orderId)}
                    className="p-2 rounded-xl border border-gray-200 hover:border-[#EA580C]"
                    title="View Order Details"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>

                {/* OTP Confirmation & Failure Report */}
                <div className="pt-3 border-t border-gray-100 space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      value={otpInputs[d._id] || ''}
                      onChange={(e) => setOtpInputs({ ...otpInputs, [d._id]: e.target.value })}
                      placeholder="Enter 4-digit customer OTP"
                      className="flex-1 min-w-0 rounded-xl border border-gray-200 px-3 py-2.5 text-xs font-mono"
                    />
                    <button
                      onClick={() =>
                        updateMut.mutate({
                          id: d._id,
                          status: 'Delivered',
                          otpCode: (otpInputs[d._id] || '').trim(),
                        })
                      }
                      disabled={updateMut.isPending || !(otpInputs[d._id] || '').trim()}
                      className="px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 shrink-0 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Confirm Delivery
                    </button>
                  </div>
                  <button
                    onClick={() => setFailModalId(d._id)}
                    className="w-full py-2 rounded-xl border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 flex items-center justify-center gap-1"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" /> Report Delivery Failure
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ModalPortal isOpen={Boolean(failModalId)} onClose={() => setFailModalId(null)}>
        <div className="bg-white rounded-2xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto space-y-4">
          <h3 className="font-bold text-base">Report Delivery Failure</h3>
          <textarea
            rows={3}
            value={failureReason}
            onChange={(e) => setFailureReason(e.target.value)}
            placeholder="Reason (e.g., Customer unreachable, wrong address)..."
            className="w-full rounded-xl border p-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setFailModalId(null)}
              className="px-4 py-2 rounded-xl border text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              disabled={!failureReason.trim()}
              onClick={() =>
                failModalId &&
                updateMut.mutate({ id: failModalId, status: 'Failed', reason: failureReason })
              }
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold disabled:opacity-50"
            >
              Submit Failure
            </button>
          </div>
        </div>
      </ModalPortal>

      <OrderDetailsModal order={selectedOrder} onClose={() => setSelectedOrder(null)} />
    </div>
  );
}
