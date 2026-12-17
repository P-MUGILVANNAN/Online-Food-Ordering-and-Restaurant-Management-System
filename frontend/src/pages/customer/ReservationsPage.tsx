import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Users } from 'lucide-react';
import { api } from '../../services/api';
import { Branch } from '../../types';
import { getStatusColor } from '../../utils/format';
import { useAppDispatch, useAppSelector } from '../../store';
import { addToast } from '../../store/toastSlice';

export function ReservationsPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAppSelector((s) => s.auth);

  const [branchId, setBranchId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [timeSlot, setTimeSlot] = useState('19:30');
  const [guests, setGuests] = useState(2);
  const [tableId, setTableId] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: async () => (await api.get('/branches')).data.data,
  });

  const activeBranchId = branchId || branches[0]?._id || '';

  const { data: tables = [] } = useQuery({
    queryKey: ['tables', activeBranchId],
    enabled: Boolean(activeBranchId),
    queryFn: async () => (await api.get(`/tables?branchId=${activeBranchId}`)).data.data,
  });

  const { data: reservations = [] } = useQuery({
    queryKey: ['my-reservations', isAuthenticated],
    enabled: isAuthenticated,
    queryFn: async () => (await api.get('/reservations')).data.data,
  });

  const bookMut = useMutation({
    mutationFn: async () =>
      api.post('/reservations', {
        branchId: activeBranchId,
        tableId,
        date,
        timeSlot,
        guests,
        specialRequests,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
      dispatch(addToast({ type: 'success', message: 'Table reserved successfully!' }));
      setSpecialRequests('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({
          type: 'error',
          message: err.response?.data?.message || 'Could not reserve table',
        })
      );
    },
  });

  const cancelMut = useMutation({
    mutationFn: async (id: string) =>
      api.patch(`/reservations/${id}/status`, { status: 'Cancelled' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
      dispatch(addToast({ type: 'info', message: 'Reservation cancelled' }));
    },
  });

  const eligibleTables = tables.filter((t: { capacity: number }) => t.capacity >= guests);

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-6 sm:py-8 space-y-10">
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-soft border border-orange-100">
        <h1 className="font-display text-3xl font-bold text-[#1F2937] flex items-center gap-2.5 mb-2">
          <CalendarDays className="w-7 h-7 text-[#EA580C]" /> Reserve a Table
        </h1>
        <p className="text-sm text-gray-500 mb-6">
          Book your table in advance for a seamless dining experience.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Branch</label>
            <select
              value={activeBranchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setTableId('');
              }}
              className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
            >
              {branches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Date</label>
            <input
              type="date"
              value={date}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Time Slot</label>
            <select
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
            >
              {['12:30', '13:30', '18:30', '19:30', '20:30', '21:30'].map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Guests</label>
            <input
              type="number"
              min={1}
              max={12}
              value={guests}
              onChange={(e) => {
                setGuests(Number(e.target.value));
                setTableId('');
              }}
              className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
            />
          </div>
        </div>

        <h3 className="text-sm font-bold text-[#1F2937] mb-3">Select Available Table</h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
          {eligibleTables.map((t: { _id: string; tableNumber: string; capacity: number; floorZone: string }) => (
            <button
              key={t._id}
              type="button"
              onClick={() => setTableId(t._id)}
              className={`p-3 rounded-xl border text-left transition ${
                tableId === t._id ? 'border-[#EA580C] bg-orange-50' : 'border-gray-200'
              }`}
            >
              <div className="font-bold text-sm">{t.tableNumber}</div>
              <div className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                <Users className="w-3 h-3" /> Up to {t.capacity}
              </div>
              <div className="text-[11px] text-gray-400">{t.floorZone}</div>
            </button>
          ))}
        </div>

        <input
          value={specialRequests}
          onChange={(e) => setSpecialRequests(e.target.value)}
          placeholder="Special requests (e.g., Birthday celebration, window seat, baby chair)"
          className="w-full rounded-xl border border-gray-200 p-3 text-sm mb-4"
        />

        <button
          disabled={!tableId || !isAuthenticated || bookMut.isPending}
          onClick={() => bookMut.mutate()}
          className="px-6 py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-gray-300 text-white font-bold text-sm"
        >
          {!isAuthenticated ? 'Sign in to Reserve' : 'Confirm Reservation'}
        </button>
      </div>

      {/* Reservation History */}
      {isAuthenticated && reservations.length > 0 && (
        <div className="bg-white rounded-3xl p-6 shadow-soft border border-orange-100">
          <h2 className="font-display text-xl font-bold mb-4">Your Reservations</h2>
          <div className="space-y-3">
            {reservations.map((r: {
              _id: string;
              reservationCode: string;
              date: string;
              timeSlot: string;
              guests: number;
              status: string;
              branchId?: { name: string };
              tableId?: { tableNumber: string };
            }) => (
              <div
                key={r._id}
                className="p-4 rounded-2xl border border-gray-100 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{r.reservationCode}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusColor(
                        r.status
                      )}`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {r.branchId?.name} • Table {r.tableId?.tableNumber} • {r.date} at {r.timeSlot}{' '}
                    ({r.guests} guests)
                  </p>
                </div>
                {['Pending', 'Confirmed'].includes(r.status) && (
                  <button
                    onClick={() => cancelMut.mutate(r._id)}
                    className="px-3 py-1.5 rounded-xl border border-red-200 text-red-600 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
