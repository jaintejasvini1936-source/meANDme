import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { HandStarDoodle } from './ScrapbookDoodles';

const REMINDER_NOTES: readonly { text: string; tag: string }[] = [
  { text: 'Drink water like a houseplant with slightly complicated feelings.', tag: 'hydration note' },
  { text: 'Small, slightly messy progress still laps a spotless untouched list.', tag: 'gentle truth' },
  { text: 'You do not have to win the whole month before lunch.', tag: 'pace check' },
  { text: 'One boring task finished right now buys you a weirdly good afternoon.', tag: 'little nudge' },
  { text: 'Rest is part of the recipe, not a glitch in the plan.', tag: 'reminder' },
  { text: 'Close three tabs you stopped reading four days ago. Instant peace.', tag: 'brain space' },
  { text: 'Becoming yourself takes drafts. Scribbles count.', tag: 'notebook wisdom' },
  { text: 'Eat something actual, stretch your shoulders, then decide what is urgent.', tag: 'reset' },
  { text: 'You are allowed to start over at 3:17 PM on a random Tuesday.', tag: 'fresh page' },
  { text: 'Good enough today beats imaginary perfection next week.', tag: 'reality check' },
  { text: 'Protect your quiet hours like they pay rent.', tag: 'boundaries' },
  { text: 'Notice one tiny thing that went right today before it sneaks past you.', tag: 'evening note' },
];

export function MotivationCorner({ todayKey }: { todayKey: string }) {
  // Pick a deterministic starting note per calendar day so returning visitors get a fresh note daily
  const dailyStartIndex = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < todayKey.length; i++) {
      hash = (hash * 31 + todayKey.charCodeAt(i)) % REMINDER_NOTES.length;
    }
    return Math.abs(hash) % REMINDER_NOTES.length;
  }, [todayKey]);

  const [offset, setOffset] = useState(0);
  const activeIndex = (dailyStartIndex + offset) % REMINDER_NOTES.length;
  const note = REMINDER_NOTES[activeIndex];

  return (
    <section
      aria-label="A little reminder"
      className="relative rounded-2xl p-6 sm:p-7 scrap-card bg-[var(--scrap-butter-soft)] flex flex-col justify-between gap-4 sm:-rotate-[0.4deg] hover:rotate-0 transition-transform"
    >
      <div className="scrap-washi scrap-washi-lavender" aria-hidden="true" />

      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-handwritten text-xl text-[var(--scrap-cobalt-ink)] leading-none mb-1 flex items-center gap-1.5">
            <HandStarDoodle className="w-3.5 h-3.5 text-[var(--scrap-coral)]" />
            {note.tag}
          </p>
          <h2 className="font-serif-display text-lg font-medium text-[var(--scrap-ink)]">
            A little reminder
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setOffset((n) => n + 1)}
          aria-label="Show another reminder"
          title="Flip to another note"
          className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--scrap-white)] border border-[var(--scrap-border)] text-[var(--scrap-ink-muted)] hover:text-[var(--scrap-ink)] hover:rotate-45 transition-all cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      <p
        key={activeIndex}
        className="animate-note-fade font-serif-display text-[19px] sm:text-[21px] leading-snug text-[var(--scrap-ink)] text-balance"
      >
        “{note.text}”
      </p>

      <div className="flex items-center justify-between pt-2 border-t border-[var(--scrap-border)]/70">
        <span className="font-handwritten text-base text-[var(--scrap-ink-muted)]">
          — taped to today’s page
        </span>
        <span className="font-mono-data text-[11px] text-[var(--scrap-ink-muted)] tabular-nums">
          {String(activeIndex + 1).padStart(2, '0')} / {String(REMINDER_NOTES.length).padStart(2, '0')}
        </span>
      </div>
    </section>
  );
}
