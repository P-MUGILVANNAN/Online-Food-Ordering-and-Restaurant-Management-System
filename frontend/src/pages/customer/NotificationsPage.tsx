import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../../services/api';
import { formatDateTime } from '../../utils/format';

export function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data.data,
  });

  const markReadMut = useMutation({
    mutationFn: async (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMut = useMutation({
    mutationFn: async () => api.patch('/notifications/read-all'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const notifications = data?.notifications || [];

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-6 sm:py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-3xl font-bold text-[#1F2937] flex items-center gap-2.5">
          <Bell className="w-7 h-7 text-[#EA580C]" /> Notifications
        </h1>
        {notifications.length > 0 && (
          <button
            onClick={() => markAllMut.mutate()}
            className="text-xs font-semibold text-[#EA580C] flex items-center gap-1 hover:underline"
          >
            <CheckCheck className="w-4 h-4" /> Mark all as read
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="text-center py-12">Loading notifications...</div>
      ) : notifications.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-orange-100 text-gray-500">
          You have no notifications yet.
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n: { _id: string; title: string; message: string; link?: string; isRead: boolean; createdAt: string }) => (
            <button
              key={n._id}
              onClick={() => {
                if (!n.isRead) markReadMut.mutate(n._id);
                if (n.link) navigate(n.link);
              }}
              className={`w-full text-left p-4 rounded-2xl border transition ${
                n.isRead
                  ? 'bg-white border-gray-100'
                  : 'bg-orange-50/70 border-orange-200 shadow-sm'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm text-[#1F2937]">{n.title}</h3>
                <span className="text-[11px] text-gray-400">{formatDateTime(n.createdAt)}</span>
              </div>
              <p className="text-xs text-gray-600 mt-1">{n.message}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
