import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, Send, ShoppingCart, Sparkles } from 'lucide-react';
import { api } from '../../lib/api';

interface ChatMsg {
  role: 'user' | 'bot';
  text: string;
  draftItems?: { item_id: number; name: string; size: string; qty: number }[];
}

interface AiChatWidgetProps {
  hello: string;
  suggestions?: string[];
  onAddDraft?: (items: { item_id: number; name: string; size: string; qty: number }[]) => void;
  heightClass?: string;
}

export function AiChatWidget({ hello, suggestions = [], onAddDraft, heightClass = 'h-80' }: AiChatWidgetProps) {
  const [messages, setMessages] = useState<ChatMsg[]>([{ role: 'bot', text: hello }]);
  const [history, setHistory] = useState<{ role: string; text: string }[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [meta, setMeta] = useState('');
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || loading) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setLoading(true);
    try {
      const res = await api<{
        reply: string;
        source: string;
        tools_used: string[];
        actions?: { type: string; items: { item_id: number; name: string; size: string; qty: number }[] }[];
      }>('/api/chat', { body: { message: q, history }, public: true });

      const draft = res.actions?.find((a) => a.type === 'cart')?.items;
      setMessages((m) => [...m, { role: 'bot', text: res.reply, draftItems: draft }]);
      setHistory((h) => [...h, { role: 'user', text: q }, { role: 'model', text: res.reply }]);
      setMeta(
        (res.source === 'offline' ? '⚡ Trợ lý nội bộ (Offline)' : `✨ AI: ${res.source}`) +
          (res.tools_used?.length ? ` · Dữ liệu: ${res.tools_used.join(', ')}` : '')
      );
    } catch (e: any) {
      setMessages((m) => [...m, { role: 'bot', text: `Lỗi: ${e.message}` }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => send(s)}
              className="px-3 py-1 rounded-full text-xs font-semibold bg-white border border-espresso-200 text-espresso-700 hover:bg-espresso-100 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div
        ref={logRef}
        className={`${heightClass} overflow-y-auto p-3 rounded-xl bg-espresso-50/80 border border-espresso-200 space-y-2.5`}
      >
        {messages.map((m, idx) => (
          <motion.div
            key={idx}
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.2 }}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-sm whitespace-pre-wrap shadow-sm ${
                m.role === 'user'
                  ? 'bg-espresso-800 text-white rounded-br-sm'
                  : 'bg-white border border-espresso-200 text-espresso-900 rounded-bl-sm'
              }`}
            >
              {m.role === 'bot' && (
                <div className="flex items-center gap-1 text-[11px] font-bold text-caramel-600 mb-0.5">
                  <Bot className="w-3.5 h-3.5" /> Trợ lý Rovix
                </div>
              )}
              {m.text}
              {m.draftItems && m.draftItems.length > 0 && onAddDraft && (
                <div className="mt-2 pt-2 border-t border-espresso-100">
                  <button
                    type="button"
                    onClick={() => onAddDraft(m.draftItems!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    Thêm {m.draftItems.map((i) => `${i.qty}× ${i.name} ${i.size}`).join(', ')} vào giỏ
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        ))}
        {loading && (
          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white border border-espresso-200 text-xs text-espresso-500">
            <Sparkles className="w-3.5 h-3.5 animate-spin text-caramel-500" /> Đang phân tích dữ liệu...
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Nhập câu hỏi cho trợ lý AI..."
          maxLength={500}
          className="flex-1 px-3.5 py-2 rounded-xl border border-espresso-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-caramel-500/30 focus:border-caramel-500"
        />
        <motion.button
          whileTap={{ scale: 0.95 }}
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-caramel-500 hover:bg-caramel-600 text-white font-semibold text-sm shadow-sm disabled:opacity-50"
        >
          <Send className="w-4 h-4" /> Gửi
        </motion.button>
      </form>
      {meta && <div className="text-[11px] text-espresso-500">{meta}</div>}
    </div>
  );
}
