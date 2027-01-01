import { useState } from 'react';
import { GsocCommandCentre } from './GsocCommandCentre';

type GoalsPillar = 'gsoc' | 'dsa' | 'extra';

interface MyGoalsViewProps {
  uid: string;
  todayKey: string;
}

export function MyGoalsView({ uid, todayKey }: MyGoalsViewProps) {
  const [pillar, setPillar] = useState<GoalsPillar>('gsoc');

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
            learning &amp; career
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-medium tracking-tight text-[var(--ink-primary)]">
            My Goals
          </h1>
          <p className="text-xs text-[var(--ink-muted)] mt-1 font-mono-data">
            GSoC 2027 preparation window · 7 Jan – 30 Mar 2027
          </p>
        </div>

        <div className="inline-flex items-center gap-4 text-sm">
          {(
            [
              { id: 'gsoc', label: 'GSoC 2027' },
              { id: 'dsa', label: 'DSA' },
              { id: 'extra', label: 'Extra Learning' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPillar(item.id)}
              className={`pb-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                pillar === item.id
                  ? 'border-[var(--accent-coffee)] text-[var(--ink-primary)] font-medium'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {pillar === 'gsoc' && <GsocCommandCentre uid={uid} todayKey={todayKey} />}

      {pillar === 'dsa' && (
        <section className="notebook-paper-sheet rounded-2xl p-10 text-center max-w-2xl">
          <p className="font-handwritten text-2xl text-[var(--accent-coffee)] mb-2">
            saved for a later chapter
          </p>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)] mb-2">
            DSA preparation
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            This space is intentionally kept open for future Data Structures &amp; Algorithms practice once your GSoC 2027 roadmap is underway.
          </p>
        </section>
      )}

      {pillar === 'extra' && (
        <section className="notebook-paper-sheet rounded-2xl p-10 text-center max-w-2xl">
          <p className="font-handwritten text-2xl text-[var(--accent-coffee)] mb-2">
            coming next
          </p>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)] mb-2">
            Extra Learning
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            Flexible tracking for additional courses, internship prep, programming languages, and certificates will build on top of your existing Learning category in a future update.
          </p>
        </section>
      )}
    </div>
  );
}
