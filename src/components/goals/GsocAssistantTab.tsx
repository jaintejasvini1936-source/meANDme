import { useMemo, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { askGsocAssistant } from '../../lib/gsocApi';
import type {
  AssistantMessage,
  GsocContribution,
  GsocLearningLog,
  GsocMilestone,
  GsocOrganisation,
  GsocProposal,
  GsocTask,
} from '../../types/gsoc';

interface GsocAssistantTabProps {
  tasks: GsocTask[];
  learningLogs: GsocLearningLog[];
  contributions: GsocContribution[];
  organisations: GsocOrganisation[];
  proposals: GsocProposal[];
  milestones: GsocMilestone[];
  geminiConfigured: boolean | null;
}

const STARTER_PROMPTS = [
  'Review my current weekly GSoC progress and suggest one realistic adjustment.',
  'Break down how to make my first meaningful open-source pull request.',
  'Explain accessibility essentials every frontend contributor should know.',
  'Give me a checklist for evaluating candidate GSoC organisations.',
];

export function GsocAssistantTab({
  tasks,
  learningLogs,
  contributions,
  organisations,
  proposals,
  milestones,
  geminiConfigured,
}: GsocAssistantTabProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Build concise factual context exclusively from saved GSoC records (never diary!)
  const contextSummary = useMemo(() => {
    const done = tasks.filter((t) => t.completed).length;
    const totalMins =
      learningLogs.reduce((a, l) => a + l.minutesSpent, 0) +
      tasks.reduce((a, t) => a + (t.actualMinutes || 0), 0);
    const msDone = milestones.filter((m) => m.completed).length;
    const pendingSample = tasks
      .filter((t) => !t.completed)
      .slice(0, 8)
      .map((t) => `- [W${t.weekNumber}] ${t.title} (${t.dueDate || 'unscheduled'})`)
      .join('\n');
    const orgNames = organisations.slice(0, 8).map((o) => `${o.name} (${o.status})`).join(', ');
    const propNames = proposals.slice(0, 5).map((p) => `${p.title} (${p.status}, ${p.draftProgress}%)`).join(', ');
    return [
      `Prep window: 2027-01-07 to 2027-03-30`,
      `GSoC tasks: ${done} completed out of ${tasks.length} total.`,
      `Focused learning logged: ${(totalMins / 60).toFixed(1)} hours across ${learningLogs.length} learning logs.`,
      `Contributions recorded: ${contributions.length}.`,
      `Milestones: ${msDone} of ${milestones.length} completed.`,
      orgNames ? `Organisations tracked: ${orgNames}` : 'Organisations tracked: none yet.',
      propNames ? `Proposals: ${propNames}` : 'Proposals: none yet.',
      pendingSample ? `Next pending tasks:\n${pendingSample}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [tasks, learningLogs, contributions, organisations, proposals, milestones]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    const nextHistory: AssistantMessage[] = [...messages, { role: 'user', content: clean }];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    setError(null);
    try {
      const { reply } = await askGsocAssistant({ messages: nextHistory, contextSummary });
      setMessages([...nextHistory, { role: 'assistant', content: reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach GSoC assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
          GSoC study assistant
        </h2>
        <p className="text-xs text-[var(--ink-muted)] mt-0.5">
          Powered by server-side Gemini. Uses only your saved GSoC progress and never accesses your private diary.
        </p>
      </div>

      {geminiConfigured === false && (
        <div className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] text-sm text-[var(--accent-rust)]">
          The GSoC assistant requires <code className="font-mono-data text-xs">GEMINI_API_KEY</code> configured in Settings &gt; Secrets on the server.
        </div>
      )}

      <div className="notebook-paper-sheet rounded-2xl overflow-hidden flex flex-col min-h-[420px] max-h-[68vh]">
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <p className="font-handwritten text-xl text-[var(--accent-coffee)]">
                ask anything about your prep
              </p>
              <p className="text-sm text-[var(--ink-secondary)]">
                Ask to break a task into smaller steps, review a proposal section, explain a technical concept, or suggest schedule adjustments based on your real progress.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="p-3 rounded-xl text-left text-xs text-[var(--ink-secondary)] bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] hover:bg-[var(--accent-coffee-soft)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[var(--accent-coffee-soft)] text-[var(--ink-primary)] ml-auto max-w-[85%]'
                    : 'bg-[var(--bg-paper-elevated)] border border-[var(--border-subtle)] text-[var(--ink-primary)] mr-auto max-w-[92%]'
                }`}
              >
                <span className="block text-[11px] font-mono-data text-[var(--ink-muted)] mb-1">
                  {m.role === 'user' ? 'You' : 'GSoC Assistant'}
                </span>
                {m.content}
              </div>
            ))
          )}
          {sending && (
            <p className="text-xs text-[var(--ink-muted)] italic">Drafting a thoughtful reply…</p>
          )}
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[var(--accent-rust-soft)] text-xs text-[var(--accent-rust)]">
              {error}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-paper-elevated)] flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about a concept, task breakdown, or proposal feedback…"
            className="flex-1 px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
