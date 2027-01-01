import { useMemo, useState, type FormEvent } from 'react';
import { Info, Loader2, Send, Sparkles } from 'lucide-react';
import { askIngredientAssistant } from '../../lib/skincareApi';
import type { SkincareAssistantMessage, SkincareProduct } from '../../types/skincare';

interface SkincareAssistantTabProps {
  products: SkincareProduct[];
  onError: (msg: string) => void;
}

const STARTER_PROMPTS = [
  'Identify key active ingredients and any overlapping actives across my selected products.',
  'Are there any combinations among these products that could potentially cause irritation?',
  'Explain how to organise these owned products into a gentle AM / PM schedule for me to review.',
  'Which of my selected products have missing or incomplete ingredient information?',
];

export function SkincareAssistantTab({ products, onError }: SkincareAssistantTabProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    products.filter((p) => p.status === 'Currently using').map((p) => p.id)
  );
  const [messages, setMessages] = useState<SkincareAssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const toggleProduct = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const productsContext = useMemo(() => {
    const picked = products.filter((p) => selectedIds.includes(p.id));
    if (picked.length === 0) return '';
    return picked
      .map((p, idx) =>
        [
          `${idx + 1}. ${p.name}${p.brand ? ` (${p.brand})` : ''} — Category: ${p.category}, Status: ${p.status}`,
          `   Ingredients: ${p.ingredients?.trim() || '[NOT PROVIDED — ingredient list missing]'}`,
          p.usageInstructions?.trim() ? `   Saved usage instructions: ${p.usageInstructions.trim()}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      )
      .join('\n\n');
  }, [products, selectedIds]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    const nextMessages: SkincareAssistantMessage[] = [
      ...messages,
      { role: 'user', content: trimmed },
    ];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);
    try {
      const { reply } = await askIngredientAssistant({
        messages: nextMessages,
        productsContext,
      });
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to reach the Ingredient Assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="space-y-5">
      {/* Cosmetic info boundary notice */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--bg-paper-subtle)] border border-[var(--border-beige)] text-xs text-[var(--ink-secondary)]">
        <Info className="w-4 h-4 text-[var(--accent-coffee)] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          General cosmetic ingredient information only — not medical advice or diagnosis. The assistant reads only the owned products you select below (never your private diary), does not invent missing ingredients or concentrations, and never automatically edits your saved routines.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Product context selector */}
        <section className="notebook-card rounded-xl p-4 space-y-3 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
              Attached products
            </h2>
            {products.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === products.length ? [] : products.map((p) => p.id)
                  )
                }
                className="text-[11px] text-[var(--accent-coffee)] hover:underline cursor-pointer"
              >
                {selectedIds.length === products.length ? 'Clear all' : 'Select all'}
              </button>
            )}
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Select owned products whose saved ingredient lists you want to inspect.
          </p>

          {products.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-4">
              Add products in your inventory first for ingredient-grounded notes.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
              {products.map((p) => {
                const checked = selectedIds.includes(p.id);
                return (
                  <li key={p.id}>
                    <label className="flex items-start gap-2 p-2 rounded-lg hover:bg-[var(--bg-paper-subtle)] cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleProduct(p.id)}
                        className="mt-0.5 accent-[var(--accent-coffee)]"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium text-[var(--ink-primary)] truncate">
                          {p.name}
                        </span>
                        <span className="block text-[11px] text-[var(--ink-muted)]">
                          {p.category} · {p.ingredients ? 'Ingredients saved' : 'No ingredients'}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Chat workspace */}
        <section className="notebook-card rounded-xl p-4 lg:col-span-2 flex flex-col min-h-[420px]">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-coffee)]" />
              <h2 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
                Ingredient Assistant
              </h2>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                Clear conversation
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto py-4 space-y-3">
            {messages.length === 0 ? (
              <div className="space-y-4">
                <p className="text-sm text-[var(--ink-secondary)]">
                  Ask about active ingredients, potential overlaps, gentle layering notes, or compare products you already own.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="text-left p-3 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] hover:bg-[var(--bg-paper-subtle)] text-xs text-[var(--ink-primary)] transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, i) => (
                <div
                  key={i}
                  className={`p-3.5 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[var(--accent-coffee-soft)] text-[var(--ink-primary)] ml-6'
                      : 'bg-[var(--bg-paper)] border border-[var(--border-subtle)] text-[var(--ink-primary)] mr-6'
                  }`}
                >
                  <p className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                    {m.role === 'user' ? 'You' : 'Ingredient note'}
                  </p>
                  {m.content}
                </div>
              ))
            )}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)] px-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Reading saved ingredient lists…
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="pt-3 border-t border-[var(--border-subtle)] flex items-center gap-2"
          >
            <input
              type="text"
              maxLength={2000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your selected products or an ingredient…"
              className="flex-1 px-3.5 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Ask
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
