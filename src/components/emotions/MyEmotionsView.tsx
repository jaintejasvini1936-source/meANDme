import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Moon, Sun, X } from 'lucide-react';
import { addDaysToDateKey, formatShortDate } from '../../lib/dateUtils';
import { db, getFriendlyErrorMessage } from '../../lib/firebase';
import {
  getMoodDotColor,
  type EmotionCheckin,
  type EmotionSlot,
  type EmotionSummary,
} from '../../types/emotions';
import { EmotionCheckinModal } from './EmotionCheckinModal';
import { EmotionsCalendarTab } from './EmotionsCalendarTab';
import { EmotionsHistoryTab } from './EmotionsHistoryTab';
import { EmotionsInsightsTab } from './EmotionsInsightsTab';

type EmotionTabId = 'dashboard' | 'calendar' | 'insights' | 'history';

interface MyEmotionsViewProps {
  uid: string;
  todayKey: string;
  timeZone?: string;
  checkins: EmotionCheckin[];
}

const TABS: readonly { id: EmotionTabId; label: string }[] = [
  { id: 'dashboard', label: 'Overview' },
  { id: 'calendar', label: 'Mood Calendar' },
  { id: 'insights', label: 'Weekly Insights' },
  { id: 'history', label: 'History' },
];

export function MyEmotionsView({
  uid,
  todayKey,
  timeZone,
  checkins,
}: MyEmotionsViewProps) {
  const [activeTab, setActiveTab] = useState<EmotionTabId>('dashboard');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summaries, setSummaries] = useState<EmotionSummary[]>([]);

  const [modalTarget, setModalTarget] = useState<{
    dateKey: string;
    slot: EmotionSlot;
    existing?: EmotionCheckin | null;
  } | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'users', uid, 'emotionSummaries'), where('ownerId', '==', uid), limit(30)),
      (snap) => {
        setSummaries(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmotionSummary, 'id'>) }))
        );
      },
      (err) => setErrorMsg(getFriendlyErrorMessage(err))
    );
    return unsub;
  }, [uid]);

  const todayMorning = useMemo(
    () => checkins.find((c) => c.dateKey === todayKey && c.slot === 'morning') ?? null,
    [checkins, todayKey]
  );
  const todayEvening = useMemo(
    () => checkins.find((c) => c.dateKey === todayKey && c.slot === 'evening') ?? null,
    [checkins, todayKey]
  );
  const currentState = todayEvening ?? todayMorning;

  const recentCheckins = useMemo(
    () =>
      [...checkins]
        .sort((a, b) => (b.dateKey + b.slot).localeCompare(a.dateKey + a.slot))
        .slice(0, 6),
    [checkins]
  );

  const energyTrendData = useMemo(() => {
    const rows: Array<{ label: string; morning: number | null; evening: number | null }> = [];
    for (let offset = -6; offset <= 0; offset++) {
      const dk = addDaysToDateKey(todayKey, offset);
      const m = checkins.find((c) => c.dateKey === dk && c.slot === 'morning');
      const e = checkins.find((c) => c.dateKey === dk && c.slot === 'evening');
      rows.push({
        label: formatShortDate(dk),
        morning: m ? m.energyLevel : null,
        evening: e ? e.energyLevel : null,
      });
    }
    return rows;
  }, [checkins, todayKey]);

  const emotionFreqData = useMemo(() => {
    const counts = new Map<string, number>();
    checkins.forEach((c) => {
      c.emotions.forEach((e) => counts.set(e, (counts.get(e) ?? 0) + 1));
      if (c.emotions.length === 0) counts.set(c.primaryMood, (counts.get(c.primaryMood) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [checkins]);

  return (
    <div className="space-y-6 pb-12">
      <div>
        <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
          how today feels
        </p>
        <h1 className="font-serif-display text-3xl sm:text-4xl font-medium tracking-tight text-[var(--ink-primary)]">
          My Emotions
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Quick morning and evening check-ins. Completely separate from your encrypted private diary.
        </p>
      </div>

      <div className="overflow-x-auto pb-1">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)] min-w-max"
          role="tablist"
          aria-label="My Emotions sections"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => {
                setErrorMsg(null);
                setActiveTab(tab.id);
              }}
              className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 text-sm text-[var(--accent-rust)] flex items-start justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-0.5 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {/* Today's morning, evening & current state */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {([
              { slot: 'morning' as EmotionSlot, label: 'Morning check-in', rec: todayMorning, icon: Sun },
              { slot: 'evening' as EmotionSlot, label: 'Evening check-in', rec: todayEvening, icon: Moon },
            ]).map(({ slot, label, rec, icon: Icon }) => (
              <section key={slot} className="notebook-card rounded-xl p-5 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4 text-[var(--accent-coffee)]" />
                    <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                      {label}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalTarget({ dateKey: todayKey, slot, existing: rec })}
                    className="text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer"
                  >
                    {rec ? 'Edit' : 'Check in'}
                  </button>
                </div>

                {rec ? (
                  <div className="space-y-1.5">
                    <p className="text-lg font-serif-display text-[var(--ink-primary)] inline-flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: getMoodDotColor(rec.primaryMood) }}
                      />
                      {rec.primaryMood}
                    </p>
                    <p className="text-xs font-mono-data text-[var(--ink-muted)]">
                      Intensity {rec.intensity}/10 · Energy {rec.energyLevel}/10
                    </p>
                    {rec.emotions.length > 0 && (
                      <p className="text-xs text-[var(--ink-secondary)]">{rec.emotions.join(', ')}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ink-muted)]">
                    Not recorded yet today. Take a quiet minute whenever you’re ready.
                  </p>
                )}
              </section>
            ))}

            <section className="notebook-card rounded-xl p-5 space-y-2">
              <p className="text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                Current emotional state
              </p>
              {currentState ? (
                <>
                  <p className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
                    {currentState.primaryMood}
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    From today’s {currentState.slot} check-in
                    {currentState.timeHHMM ? ` at ${currentState.timeHHMM}` : ''}
                  </p>
                  <p className="text-xs font-mono-data text-[var(--ink-muted)]">
                    Intensity {currentState.intensity}/10 · Energy {currentState.energyLevel}/10
                  </p>
                </>
              ) : (
                <p className="text-xs text-[var(--ink-muted)] pt-2">
                  Complete today’s morning or evening check-in to reflect your current state.
                </p>
              )}
            </section>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="notebook-card rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                  7-day energy trend
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Morning (coffee) vs. evening (olive) energy levels (1–10)
                </p>
              </div>
              {checkins.length === 0 ? (
                <div className="h-52 flex items-center justify-center text-xs text-[var(--ink-muted)] border border-dashed border-[var(--border-beige)] rounded-lg">
                  No check-ins recorded yet.
                </div>
              ) : (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={energyTrendData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                      <YAxis domain={[0, 10]} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--bg-paper-elevated)',
                          border: '1px solid var(--border-beige)',
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="morning"
                        stroke="var(--accent-coffee)"
                        strokeWidth={2}
                        connectNulls
                        name="Morning"
                      />
                      <Line
                        type="monotone"
                        dataKey="evening"
                        stroke="var(--accent-olive)"
                        strokeWidth={2}
                        connectNulls
                        name="Evening"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="notebook-card rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                  Emotion frequency
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Most frequently recorded emotion tags across your history
                </p>
              </div>
              {emotionFreqData.length === 0 ? (
                <div className="h-52 flex items-center justify-center text-xs text-[var(--ink-muted)] border border-dashed border-[var(--border-beige)] rounded-lg">
                  No emotion tags recorded yet.
                </div>
              ) : (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={emotionFreqData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--bg-paper-elevated)',
                          border: '1px solid var(--border-beige)',
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="count" fill="var(--accent-olive)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          {/* Recent check-ins */}
          <section className="notebook-card rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Recent check-ins
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className="text-xs text-[var(--accent-coffee)] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>
            {recentCheckins.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-4">No check-ins recorded yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {recentCheckins.map((c) => (
                  <li key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--ink-primary)] inline-flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: getMoodDotColor(c.primaryMood) }}
                        />
                        {c.primaryMood}
                        <span className="text-xs font-normal text-[var(--ink-muted)] capitalize">
                          · {c.slot}
                        </span>
                      </p>
                      {c.emotions.length > 0 && (
                        <p className="text-xs text-[var(--ink-secondary)] truncate">
                          {c.emotions.join(', ')}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-mono-data text-[var(--ink-muted)]">{c.dateKey}</p>
                      <p className="text-[11px] font-mono-data text-[var(--ink-muted)]">
                        I:{c.intensity} · E:{c.energyLevel}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {activeTab === 'calendar' && (
        <EmotionsCalendarTab
          todayKey={todayKey}
          checkins={checkins}
          onOpenCheckin={(dateKey, slot, existing) => setModalTarget({ dateKey, slot, existing })}
        />
      )}

      {activeTab === 'insights' && (
        <EmotionsInsightsTab
          uid={uid}
          todayKey={todayKey}
          checkins={checkins}
          summaries={summaries}
          onError={(m) => setErrorMsg(m)}
        />
      )}

      {activeTab === 'history' && (
        <EmotionsHistoryTab
          uid={uid}
          checkins={checkins}
          onEdit={(dateKey, slot, existing) => setModalTarget({ dateKey, slot, existing })}
          onError={(m) => setErrorMsg(m)}
        />
      )}

      {modalTarget && (
        <EmotionCheckinModal
          uid={uid}
          dateKey={modalTarget.dateKey}
          slot={modalTarget.slot}
          timeZone={timeZone}
          existing={modalTarget.existing}
          onClose={() => setModalTarget(null)}
          onSaved={() => {}}
          onError={(m) => setErrorMsg(m)}
        />
      )}
    </div>
  );
}
