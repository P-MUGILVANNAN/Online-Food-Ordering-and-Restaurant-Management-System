import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, QrCode, Split, Merge } from 'lucide-react';
import { ModalPortal } from '../../components/common/ModalPortal';
import { api } from '../../services/api';
import { formatCurrency, getStatusColor } from '../../utils/format';
import { useAppDispatch, useAppSelector } from '../../store';
import { addToast } from '../../store/toastSlice';

export function AdminTablesPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user } = useAppSelector((s) => s.auth);
  const defaultBranchId =
    typeof user?.branchId === 'string' ? user.branchId : user?.branchId?._id || '';
  const [selectedQr, setSelectedQr] = useState<{ tableNumber: string; qrCodeDataUrl: string } | null>(
    null
  );
  const [showAddTable, setShowAddTable] = useState(false);
  const [tableForm, setTableForm] = useState({
    branchId: defaultBranchId,
    tableNumber: '',
    capacity: 4,
    floorZone: 'Main Hall',
    status: 'Available',
  });
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [splitResult, setSplitResult] = useState<{
    sessionId: string;
    grandTotalMinor: number;
    splitCount: number;
    shares: Array<{ guestIndex: number; amountMinor: number }>;
  } | null>(null);

  const { data: branches = [] } = useQuery({
    queryKey: ['admin-branches-list'],
    queryFn: async () => (await api.get('/branches')).data.data,
  });

  const { data: tables = [] } = useQuery({
    queryKey: ['admin-tables', defaultBranchId],
    queryFn: async () =>
      (await api.get(`/tables${defaultBranchId ? `?branchId=${defaultBranchId}` : ''}`)).data.data,
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ['admin-dinein-sessions'],
    queryFn: async () => (await api.get('/dine-in/sessions')).data.data,
  });

  const { data: reservations = [] } = useQuery({
    queryKey: ['admin-reservations'],
    queryFn: async () => (await api.get('/reservations')).data.data,
  });

  const createTableMut = useMutation({
    mutationFn: async () =>
      api.post('/tables', {
        ...tableForm,
        branchId: tableForm.branchId || branches[0]?._id,
        capacity: Number(tableForm.capacity),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-tables'] });
      setShowAddTable(false);
      setTableForm({ branchId: defaultBranchId, tableNumber: '', capacity: 4, floorZone: 'Main Hall', status: 'Available' });
      dispatch(addToast({ type: 'success', message: 'Table created with QR code' }));
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to create table';
      dispatch(addToast({ type: 'error', message: msg }));
    },
  });

  const closeSessionMut = useMutation({
    mutationFn: async (id: string) => api.post(`/dine-in/session/${id}/close`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-dinein-sessions'] });
      queryClient.invalidateQueries({ queryKey: ['admin-tables'] });
      dispatch(addToast({ type: 'success', message: 'Session closed & table freed' }));
    },
  });

  const mergeSessionMut = useMutation({
    mutationFn: async ({ sourceSessionId, targetSessionId }: { sourceSessionId: string; targetSessionId: string }) =>
      api.post('/dine-in/sessions/merge', { sourceSessionId, targetSessionId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-dinein-sessions'] });
      queryClient.invalidateQueries({ queryKey: ['admin-tables'] });
      setMergeTargetId('');
      dispatch(addToast({ type: 'success', message: 'Bills merged successfully' }));
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Merge failed';
      dispatch(addToast({ type: 'error', message: msg }));
    },
  });

  const splitBillMut = useMutation({
    mutationFn: async ({ id, splitCount }: { id: string; splitCount: number }) =>
      (await api.post(`/dine-in/session/${id}/split-bill`, { splitCount })).data.data,
    onSuccess: (data) => {
      setSplitResult(data);
    },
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
        <div className="flex items-center justify-between mb-4">
          <h1 className="font-display text-2xl font-bold">Floor Layout & QR Tables</h1>
          <button
            onClick={() => setShowAddTable(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Add Table
          </button>
        </div>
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
          <div className="flex gap-2">
            {selectedQr?.qrCodeDataUrl && (
              <a
                href={selectedQr.qrCodeDataUrl}
                download={`table-${selectedQr.tableNumber}-qr.png`}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-semibold text-sm"
              >
                Download QR
              </a>
            )}
            <button
              onClick={() => setSelectedQr(null)}
              className="flex-1 py-2.5 rounded-xl bg-[#EA580C] text-white font-semibold text-sm"
            >
              Close
            </button>
          </div>
        </div>
      </ModalPortal>

      <ModalPortal isOpen={showAddTable} onClose={() => setShowAddTable(false)}>
        <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-3">
          <h3 className="font-bold text-lg">Add Restaurant Table</h3>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Branch</label>
            <select
              value={tableForm.branchId || defaultBranchId || branches[0]?._id || ''}
              disabled={Boolean(defaultBranchId)}
              onChange={(e) => setTableForm({ ...tableForm, branchId: e.target.value })}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm disabled:bg-gray-100 disabled:text-gray-600"
            >
              {!defaultBranchId && <option value="">Select Branch</option>}
              {branches.map((b: { _id: string; name: string }) => (
                <option key={b._id} value={b._id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Table Number</label>
            <input
              type="text"
              placeholder="T-11"
              value={tableForm.tableNumber}
              onChange={(e) => setTableForm({ ...tableForm, tableNumber: e.target.value })}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Capacity (Seats)</label>
            <input
              type="number"
              min={1}
              max={24}
              placeholder="4"
              value={tableForm.capacity}
              onChange={(e) => setTableForm({ ...tableForm, capacity: Number(e.target.value) })}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Floor Zone</label>
            <select
              value={tableForm.floorZone}
              onChange={(e) => setTableForm({ ...tableForm, floorZone: e.target.value })}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
            >
              {[
                'Main Hall',
                'Indoor AC',
                'Outdoor Patio',
                'Rooftop',
                'VIP Lounge',
                'Window Side',
                'Family Section',
              ].map((z) => (
                <option key={z} value={z}>{z}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Initial Status</label>
            <select
              value={tableForm.status}
              onChange={(e) => setTableForm({ ...tableForm, status: e.target.value })}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
            >
              {['Available', 'Cleaning', 'Unavailable', 'Reserved', 'Occupied'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowAddTable(false)}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              onClick={() => createTableMut.mutate()}
              disabled={!tableForm.tableNumber || createTableMut.isPending}
              className="flex-1 py-2.5 rounded-xl bg-[#EA580C] text-white text-sm font-semibold disabled:opacity-50"
            >
              Create
            </button>
          </div>
        </div>
      </ModalPortal>

      <div>
        <h2 className="font-display text-xl font-bold mb-4">Active Dine-In Sessions & Billing</h2>
        {sessions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-6 text-sm text-gray-500">
            No active dine-in sessions right now.
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b text-gray-500 uppercase">
                <tr>
                  <th className="p-3.5">Table</th>
                  <th className="p-3.5">Guest</th>
                  <th className="p-3.5">Orders</th>
                  <th className="p-3.5">Total Bill</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sessions.map((s: {
                  _id: string;
                  tableId?: { tableNumber: string };
                  guestName: string;
                  guestCount: number;
                  orders?: Array<{ _id: string }>;
                  grandTotalMinor: number;
                  status: string;
                }) => (
                  <tr key={s._id}>
                    <td className="p-3.5 font-bold">{s.tableId?.tableNumber || 'Table'}</td>
                    <td className="p-3.5">{s.guestName} ({s.guestCount} guests)</td>
                    <td className="p-3.5">{s.orders?.length || 0}</td>
                    <td className="p-3.5 font-bold text-[#EA580C]">{formatCurrency(s.grandTotalMinor || 0)}</td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded-full bg-orange-50 text-[#EA580C] font-semibold">
                        {s.status}
                      </span>
                    </td>
                    <td className="p-3.5 flex flex-wrap gap-1.5 items-center">
                      <button
                        onClick={() => splitBillMut.mutate({ id: s._id, splitCount: Math.max(2, s.guestCount || 2) })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 font-semibold"
                      >
                        <Split className="w-3 h-3" /> Split
                      </button>
                      {sessions.length > 1 && (
                        <div className="inline-flex items-center gap-1">
                          <select
                            value={mergeTargetId}
                            onChange={(e) => setMergeTargetId(e.target.value)}
                            className="rounded-lg border border-gray-200 px-1.5 py-1 text-[11px]"
                          >
                            <option value="">Merge into...</option>
                            {sessions
                              .filter((other: { _id: string }) => other._id !== s._id)
                              .map((other: { _id: string; tableId?: { tableNumber: string } }) => (
                                <option key={other._id} value={other._id}>
                                  {other.tableId?.tableNumber}
                                </option>
                              ))}
                          </select>
                          {mergeTargetId && mergeTargetId !== s._id && (
                            <button
                              onClick={() =>
                                mergeSessionMut.mutate({ sourceSessionId: s._id, targetSessionId: mergeTargetId })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-600 text-white font-semibold"
                            >
                              <Merge className="w-3 h-3" /> Merge
                            </button>
                          )}
                        </div>
                      )}
                      <button
                        onClick={() => closeSessionMut.mutate(s._id)}
                        className="px-2.5 py-1 rounded-lg bg-[#16A34A] text-white font-semibold"
                      >
                        Close & Clear
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ModalPortal isOpen={Boolean(splitResult)} onClose={() => setSplitResult(null)}>
        <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-3">
          <h3 className="font-bold text-lg">Split Bill Summary</h3>
          <p className="text-xs text-gray-500">
            Total: <span className="font-bold text-gray-900">{formatCurrency(splitResult?.grandTotalMinor || 0)}</span> split across {splitResult?.splitCount} guests
          </p>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {splitResult?.shares.map((sh) => (
              <div key={sh.guestIndex} className="flex justify-between text-sm bg-gray-50 px-3 py-2 rounded-xl">
                <span>Guest #{sh.guestIndex}</span>
                <span className="font-bold">{formatCurrency(sh.amountMinor)}</span>
              </div>
            ))}
          </div>
          <button
            onClick={() => setSplitResult(null)}
            className="w-full py-2.5 rounded-xl bg-[#EA580C] text-white font-semibold text-sm"
          >
            Done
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
