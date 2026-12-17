import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { QrCode } from 'lucide-react';
import { ModalPortal } from '../../components/common/ModalPortal';
import { api } from '../../services/api';
import { getStatusColor } from '../../utils/format';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function AdminTablesPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [selectedQr, setSelectedQr] = useState<{ tableNumber: string; qrCodeDataUrl: string } | null>(
    null
  );

  const { data: tables = [] } = useQuery({
    queryKey: ['admin-tables'],
    queryFn: async () => (await api.get('/tables')).data.data,
  });

  const { data: reservations = [] } = useQuery({
    queryKey: ['admin-reservations'],
    queryFn: async () => (await api.get('/reservations')).data.data,
  });

  const tableStatusMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/tables/${id}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-tables'] });
      dispatch(addToast({ type: 'success', message: 'Table status updated' }));
    },
  });

  const resStatusMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/reservations/${id}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-reservations'] });
      queryClient.invalidateQueries({ queryKey: ['admin-tables'] });
      dispatch(addToast({ type: 'success', message: 'Reservation updated' }));
    },
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold mb-4">Floor Layout & QR Tables</h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {tables.map((t: {
            _id: string;
            tableNumber: string;
            capacity: number;
            floorZone: string;
            status: string;
            qrCodeDataUrl?: string;
            branchId?: { code: string };
          }) => (
            <div
              key={t._id}
              className="bg-white rounded-2xl p-4 border border-gray-200 shadow-sm space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-base">
                  {t.branchId?.code} • {t.tableNumber}
                </span>
                <button
                  onClick={() =>
                    t.qrCodeDataUrl &&
                    setSelectedQr({ tableNumber: t.tableNumber, qrCodeDataUrl: t.qrCodeDataUrl })
                  }
                  className="p-1.5 rounded-lg bg-orange-50 text-[#EA580C]"
                  title="Show QR Code"
                >
                  <QrCode className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-gray-500">
                {t.capacity} Seats • {t.floorZone}
              </p>
              <select
                value={t.status}
                onChange={(e) => tableStatusMut.mutate({ id: t._id, status: e.target.value })}
                className={`w-full rounded-lg px-2 py-1 text-xs font-semibold border ${getStatusColor(
                  t.status
                )}`}
              >
                {['Available', 'Reserved', 'Occupied', 'Cleaning', 'Unavailable'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      <ModalPortal isOpen={Boolean(selectedQr)} onClose={() => setSelectedQr(null)}>
        <div className="bg-white rounded-3xl p-6 max-w-xs w-full max-h-[90vh] overflow-y-auto text-center space-y-4">
          <h3 className="font-bold text-lg">Table {selectedQr?.tableNumber} QR Code</h3>
          <img src={selectedQr?.qrCodeDataUrl} alt="Table QR" className="w-56 h-56 mx-auto" />
          <p className="text-xs text-gray-500">
            Guests can scan this QR code to view the menu and place dine-in orders.
          </p>
          <button
            onClick={() => setSelectedQr(null)}
            className="w-full py-2.5 rounded-xl bg-[#EA580C] text-white font-semibold text-sm"
          >
            Close
          </button>
        </div>
      </ModalPortal>

      <div>
        <h2 className="font-display text-xl font-bold mb-4">Table Reservations</h2>
        <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Code</th>
                <th className="p-3.5">Guest</th>
                <th className="p-3.5">Date & Slot</th>
                <th className="p-3.5">Table</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {reservations.map((r: {
                _id: string;
                reservationCode: string;
                customerId?: { name: string; phone: string };
                date: string;
                timeSlot: string;
                guests: number;
                tableId?: { tableNumber: string };
                status: string;
              }) => (
                <tr key={r._id}>
                  <td className="p-3.5 font-bold">{r.reservationCode}</td>
                  <td className="p-3.5">
                    {r.customerId?.name} ({r.guests} guests)
                  </td>
                  <td className="p-3.5">
                    {r.date} • {r.timeSlot}
                  </td>
                  <td className="p-3.5">{r.tableId?.tableNumber}</td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusColor(
                        r.status
                      )}`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="p-3.5 flex gap-1.5">
                    {r.status === 'Confirmed' && (
                      <button
                        onClick={() => resStatusMut.mutate({ id: r._id, status: 'Checked In' })}
                        className="px-2.5 py-1 rounded-lg bg-[#16A34A] text-white font-semibold"
                      >
                        Check In
                      </button>
                    )}
                    {r.status === 'Checked In' && (
                      <button
                        onClick={() => resStatusMut.mutate({ id: r._id, status: 'Completed' })}
                        className="px-2.5 py-1 rounded-lg bg-[#EA580C] text-white font-semibold"
                      >
                        Complete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
