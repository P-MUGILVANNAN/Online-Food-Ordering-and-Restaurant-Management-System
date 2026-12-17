import { useState } from 'react';
import { MessageCircle, Send, X, Bot } from 'lucide-react';
import { api } from '../../services/api';

interface ChatMessage {
  sender: 'user' | 'bot';
  text: string;
}

export function SupportChatbot() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      sender: 'bot',
      text: 'Hi! I am SpiceCraft Assistant. Ask me about our menu, opening hours, delivery fees, your order status, or table reservations!',
    },
  ]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg = input.trim();
    setMessages((prev) => [...prev, { sender: 'user', text: userMsg }]);
    setInput('');
    setLoading(true);

    try {
      const { data } = await api.post('/assistant/chat', { message: userMsg });
      setMessages((prev) => [...prev, { sender: 'bot', text: data.data.reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: 'Sorry, I could not fetch that right now. Please try again.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-20 md:bottom-6 right-5 z-40">
      {open ? (
        <div className="w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-orange-100 overflow-hidden flex flex-col max-h-[460px]">
          <div className="bg-[#EA580C] text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="w-5 h-5" />
              <div>
                <h4 className="font-semibold text-sm">SpiceCraft Assistant</h4>
                <p className="text-[11px] text-orange-100">Live menu & order support</p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close assistant">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 p-3 space-y-2.5 overflow-y-auto bg-[#FFF7ED]/40 min-h-[240px]">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs whitespace-pre-line ${
                    m.sender === 'user'
                      ? 'bg-[#EA580C] text-white rounded-br-sm'
                      : 'bg-white text-gray-800 border border-orange-100 rounded-bl-sm shadow-sm'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {loading && <p className="text-xs text-gray-400 italic">Checking live data...</p>}
          </div>

          <form onSubmit={sendMessage} className="p-2.5 border-t border-gray-100 flex gap-2 bg-white">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about orders, hours, biryani..."
              className="flex-1 text-xs px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
            />
            <button
              type="submit"
              disabled={loading}
              className="p-2 rounded-xl bg-[#EA580C] text-white hover:bg-[#C2410C] transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 px-4 py-3 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-lg transition font-semibold text-sm"
        >
          <MessageCircle className="w-5 h-5" />
          <span className="hidden sm:inline">Help</span>
        </button>
      )}
    </div>
  );
}
