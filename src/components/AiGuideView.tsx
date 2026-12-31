import { useState } from 'react';
import { AlertCircle, Send, Sparkles } from 'lucide-react';
import { formatInrCompact, humanizeLabel } from '../lib/format.ts';
import type { IntegrationStatusMap } from '../types.ts';

interface MatchedProperty {
  id: number;
  title: string;
  city: string;
  locality: string;
  intent: string;
  propertyType: string;
  bhk: number | null;
  areaSqft: number;
  priceInr: string;
  furnishing: string;
  isSample: boolean;
  imageUrl: string | null;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  properties?: MatchedProperty[];
}

interface AiGuideViewProps {
  integrations: IntegrationStatusMap | null;
  onSelectProperty: (id: number) => void;
}

const SUGGESTIONS = [
  'Show me 3 BHK residences in Mumbai or New Delhi',
  'Find furnished rentals in Bengaluru or Pune under ₹60,000/month',
  'Are there commercial office spaces available in Hyderabad?',
  'List PG or studio options for single occupancy',
];

export function AiGuideView({ integrations, onSelectProperty }: AiGuideViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hello. I can search live published inventory on FreeProperty.in across Indian cities, budgets, BHK configurations, and commercial categories. Tell me what you are looking for.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed || busy) return;
    setError(null);
    const nextHistory: ChatMessage[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setBusy(true);

    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await resp.json()) as {
        reply?: string;
        properties?: MatchedProperty[];
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'Assistant request failed.');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply || 'Here is what I found in our published inventory.',
          properties: data.properties ?? [],
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Property Guide.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 flex flex-col gap-6">
      <div className="border-b border-[#E5E0D5] pb-5">
        <p className="text-xs text-[#5A5A60] mb-1">Grounded in Live Published Inventory</p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1A1D]">
          AI Property Guide
        </h1>
      </div>

      {integrations && !integrations.gemini.configured && (
        <div className="p-4 rounded-xl border border-[#92400E]/25 bg-amber-50/70 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-[#1A1A1D]">
            <p className="font-semibold">AI Assistant Setup Required</p>
            <p className="text-[#5A5A60] mt-0.5">{integrations.gemini.note}</p>
          </div>
        </div>
      )}

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={busy}
            onClick={() => sendMessage(s)}
            className="text-xs px-3.5 py-2 rounded-lg bg-white border border-[#E5E0D5] text-[#1A1A1D] hover:bg-[#F2EFE9] transition-colors text-left"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Conversation Feed */}
      <div className="bg-white border border-[#E5E0D5] rounded-2xl p-4 sm:p-6 space-y-5 min-h-[380px]">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] sm:max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                msg.role === 'user'
                  ? 'bg-[#1A1A1D] text-white'
                  : 'bg-[#FAF8F4] text-[#1A1A1D] border border-[#E5E0D5]'
              }`}
            >
              {msg.text}
            </div>

            {msg.properties && msg.properties.length > 0 && (
              <div className="mt-3 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                {msg.properties.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectProperty(p.id)}
                    className="text-left p-3 rounded-xl bg-white border border-[#E5E0D5] hover:border-[#1A1A1D] transition-colors flex gap-3 items-center"
                  >
                    <div className="w-20 h-16 rounded-lg overflow-hidden bg-[#F2EFE9] shrink-0">
                      {p.imageUrl && (
                        <img
                          src={p.imageUrl}
                          alt={p.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-[#5A5A60] truncate">
                        {humanizeLabel(p.intent)} · {p.city}
                        {p.isSample ? ' · Sample' : ''}
                      </p>
                      <p className="text-sm font-semibold text-[#1A1A1D] truncate">{p.title}</p>
                      <p className="font-mono tabular-nums text-xs font-medium text-[#1A1A1D] mt-0.5">
                        {formatInrCompact(p.priceInr, p.intent)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {busy && (
          <div className="flex items-center gap-2 text-xs text-[#5A5A60]">
            <Sparkles className="w-4 h-4 animate-pulse" />
            <span>Searching live published listings...</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-[#991B1B]/25 text-xs text-[#991B1B]">
            {error}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about cities, budgets, BHK, Vastu, RERA, or commercial listings..."
          className="flex-1 h-12 px-4 rounded-xl bg-white border border-[#E5E0D5] text-sm focus:outline-none focus:ring-2 focus:ring-[#F7B731]"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="h-12 px-5 rounded-xl bg-[#F7B731] hover:bg-[#E5A41F] text-[#1A1A1D] font-semibold text-sm inline-flex items-center gap-2 disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </div>
  );
}
