import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Droplets,
  Dumbbell,
  Footprints,
  Palette,
  Pill,
  Smile,
  Sparkles,
} from 'lucide-react';
import { shiftMonthKey } from '../../lib/calendarProjection';
import { computeMonthColoursDataset } from '../../lib/monthColoursAnalytics';
import type { EmotionCheckin } from '../../types/emotions';
import { formatLitres, type ExerciseLog, type ExercisePlan } from '../../types/health';
import { getLocalTimeHHMM, type Medication, type MedicationDose } from '../../types/medications';
import {
  FEATURED_MOOD_LEGEND,
  resolveMoodColor,
  STATUS_COLORS,
  type MonthColoursInspectorPayload,
  type MoodColorMap,
} from '../../types/monthInColours';
import type { DailyCheckin, NavSectionId, UserProfile } from '../../types/notebook';
import type { SkincareRoutine, SkincareRoutineLog, SkincareRoutineType } from '../../types/skincare';
import {
  HandStarDoodle,
  SparkleDots,
  SquiggleUnderline,
  StarburstGlyph,
} from '../myday/ScrapbookDoodles';
import { DayCellInspectorModal } from './DayCellInspectorModal';
import { MoodColorCustomizerModal } from './MoodColorCustomizerModal';

interface MonthColoursViewProps {
  uid: string;
  todayKey: string;
  profile: UserProfile | null;
  checkins: DailyCheckin[];
  emotionCheckins: EmotionCheckin[];
  exercisePlans: ExercisePlan[];
  exerciseLogs: ExerciseLog[];
  medications: Medication[];
  medicationDoses: MedicationDose[];
  skincareRoutines: Partial<Record<SkincareRoutineType, SkincareRoutine>>;
  skincareRoutineLogs: SkincareRoutineLog[];
  onSaveMoodColors: (nextColors: MoodColorMap) => Promise<void>;
  onNavigate: (section: NavSectionId) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function buildYearChoices(currentYear: number, selectedYear: number): number[] {
  const minY = Math.min(2024, currentYear - 2, selectedYear);
  const maxY = Math.max(currentYear + 1, selectedYear);
  const years: number[] = [];
  for (let y = minY; y <= maxY; y++) years.push(y);
  return years;
}

/** Ensures crisp readable dark/light day numbers inside any colour square. */
function getSquareTextColor(hex: string): string {
  if (!hex || hex === 'transparent' || !hex.startsWith('#') || hex.length !== 7) {
    return 'var(--scrap-ink-muted)';
  }
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.56 ? '#FFFDF7' : '#2C2733';
}

export function MonthColoursView({
  uid,
  todayKey,
  profile,
  checkins,
  emotionCheckins,
  exercisePlans,
  exerciseLogs,
  medications,
  medicationDoses,
  skincareRoutines,
  skincareRoutineLogs,
  onSaveMoodColors,
  onNavigate,
}: MonthColoursViewProps) {
  const currentMonthKey = todayKey.slice(0, 7);
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthKey);
  const [inspector, setInspector] = useState<MonthColoursInspectorPayload | null>(null);
  const [customizerOpen, setCustomizerOpen] = useState(false);

  const timeZone = profile?.timezone;
  const dateFormat = profile?.dateFormat ?? 'MMM D, YYYY';
  const timeFormat = profile?.timeFormat ?? '12h';
  const waterTargetGlasses = profile?.waterTargetGlasses ?? 8;
  const glassSizeMl = profile?.glassSizeMl ?? 200;
  const stepGoal = profile?.stepGoal ?? 0;
  const customMoodColors = profile?.moodColors;

  const dataset = useMemo(() => {
    const nowHHMM = getLocalTimeHHMM(new Date(), timeZone);
    return computeMonthColoursDataset({
      uid,
      monthKey: selectedMonthKey,
      todayKey,
      nowHHMM,
      waterTargetGlasses,
      glassSizeMl,
      stepGoal,
      customMoodColors,
      checkins,
      emotionCheckins,
      exercisePlans,
      exerciseLogs,
      medications,
      medicationDoses,
      skincareRoutines,
      skincareRoutineLogs,
    });
  }, [
    uid,
    selectedMonthKey,
    todayKey,
    timeZone,
    waterTargetGlasses,
    glassSizeMl,
    stepGoal,
    customMoodColors,
    checkins,
    emotionCheckins,
    exercisePlans,
    exerciseLogs,
    medications,
    medicationDoses,
    skincareRoutines,
    skincareRoutineLogs,
  ]);

  const monthLabel = MONTH_NAMES[dataset.monthIndex] ?? 'January';
  const currentYear = Number.parseInt(currentMonthKey.slice(0, 4), 10) || 2027;
  const yearChoices = useMemo(
    () => buildYearChoices(currentYear, dataset.year),
    [currentYear, dataset.year]
  );

  const handleSelectMonth = (nextMonthIdx: number) => {
    const mm = String(nextMonthIdx + 1).padStart(2, '0');
    setSelectedMonthKey(`${dataset.year}-${mm}`);
  };

  const handleSelectYear = (nextYear: number) => {
    const mm = String(dataset.monthIndex + 1).padStart(2, '0');
    setSelectedMonthKey(`${nextYear}-${mm}`);
  };

  const { summary } = dataset;

  // Legend items shown cleanly on the Mood tracker card (featured 8 + any custom/extra recorded moods)
  const moodLegendNames = useMemo(() => {
    const set = new Set<string>(FEATURED_MOOD_LEGEND);
    for (const item of summary.moodDistribution) {
      set.add(item.mood);
    }
    return Array.from(set);
  }, [summary.moodDistribution]);

  return (
    <div className="myday-scrapbook space-y-8 pb-12 text-[var(--scrap-ink)]">
      {/* 1. Journal Sheet Header & Month Selector */}
      <section className="scrap-paper-hero rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--scrap-cobalt-ink)]">
              <SparkleDots className="w-6 h-5 text-[var(--scrap-cobalt)]" />
              Printable habit journal
            </p>
            <h1 className="font-serif-display text-3xl sm:text-5xl font-semibold tracking-tight text-[var(--scrap-ink)] flex flex-wrap items-center gap-2.5 leading-[1.06]">
              <span>My Month in Colours</span>
              <StarburstGlyph className="w-8 h-8 text-[var(--scrap-coral)] scrap-star-spin shrink-0" />
            </h1>
            <div className="inline-flex flex-col">
              <p className="font-handwritten text-2xl text-[var(--scrap-ink-muted)] leading-snug">
                every little square tells how this month really felt.
              </p>
              <SquiggleUnderline className="w-40 h-3 text-[var(--scrap-sage)] -mt-0.5" />
            </div>
          </div>

          {/* Month Sticker Controls */}
          <div className="flex flex-col items-start lg:items-end gap-3 shrink-0">
            <div className="relative flex items-center gap-2 rounded-2xl bg-[var(--scrap-butter)] border-[1.5px] border-[var(--scrap-border)] px-3 py-2.5 shadow-[var(--scrap-sticker-shadow)] sm:-rotate-1 hover:rotate-0 transition-transform">
              <button
                type="button"
                onClick={() => setSelectedMonthKey(shiftMonthKey(selectedMonthKey, -1))}
                aria-label="Previous month"
                className="w-9 h-9 rounded-xl bg-[var(--scrap-white)] border border-[var(--scrap-border)] inline-flex items-center justify-center text-[var(--scrap-ink)] hover:bg-[var(--scrap-butter-soft)] cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Select month"
                  value={dataset.monthIndex}
                  onChange={(e) => handleSelectMonth(Number.parseInt(e.target.value, 10))}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--scrap-white)] border border-[var(--scrap-border)] font-serif-display text-sm sm:text-base font-semibold text-[var(--scrap-ink)] cursor-pointer"
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Select year"
                  value={dataset.year}
                  onChange={(e) => handleSelectYear(Number.parseInt(e.target.value, 10))}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--scrap-white)] border border-[var(--scrap-border)] font-mono-data text-sm font-semibold text-[var(--scrap-ink)] cursor-pointer tabular-nums"
                >
                  {yearChoices.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setSelectedMonthKey(shiftMonthKey(selectedMonthKey, 1))}
                aria-label="Next month"
                className="w-9 h-9 rounded-xl bg-[var(--scrap-white)] border border-[var(--scrap-border)] inline-flex items-center justify-center text-[var(--scrap-ink)] hover:bg-[var(--scrap-butter-soft)] cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedMonthKey !== currentMonthKey && (
                <button
                  type="button"
                  onClick={() => setSelectedMonthKey(currentMonthKey)}
                  className="scrap-sticker-btn min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[var(--scrap-white)] text-[var(--scrap-ink)] cursor-pointer"
                >
                  Jump to this month
                </button>
              )}
              <button
                type="button"
                onClick={() => setCustomizerOpen(true)}
                className="scrap-sticker-btn inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[var(--scrap-lavender-soft)] text-[var(--scrap-lavender-ink)] cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                Mood colours
              </button>
            </div>
          </div>
        </div>

        {/* Compact Month Overview Strip */}
        <div className="mt-7 pt-5 border-t border-dashed border-[var(--scrap-border)] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-2xl p-3 bg-[var(--scrap-butter-soft)] border border-[var(--scrap-border)]/70">
            <p className="text-[11px] font-semibold text-[var(--scrap-ink-muted)]">Mood logged</p>
            <p className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-0.5">
              {summary.moodLoggedDays}
              <span className="text-xs font-normal text-[var(--scrap-ink-muted)]"> d</span>
            </p>
          </div>
          <div className="rounded-2xl p-3 bg-[var(--scrap-sage-soft)] border border-[var(--scrap-border)]/70">
            <p className="text-[11px] font-semibold text-[var(--scrap-sage-ink)]">Exercise</p>
            <p className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-0.5">
              {summary.exerciseRatePct !== null ? `${summary.exerciseRatePct}%` : '—'}
            </p>
          </div>
          <div className="rounded-2xl p-3 bg-[var(--scrap-lavender-soft)] border border-[var(--scrap-border)]/70">
            <p className="text-[11px] font-semibold text-[var(--scrap-lavender-ink)]">Medication</p>
            <p className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-0.5">
              {summary.medicationAdherencePct !== null
                ? `${summary.medicationAdherencePct}%`
                : '—'}
            </p>
          </div>
          <div className="rounded-2xl p-3 bg-[var(--scrap-coral-soft)] border border-[var(--scrap-border)]/70">
            <p className="text-[11px] font-semibold text-[var(--scrap-coral-ink)]">Skincare</p>
            <p className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-0.5">
              {summary.skincareRatePct !== null ? `${summary.skincareRatePct}%` : '—'}
            </p>
          </div>
          <div className="rounded-2xl p-3 bg-[var(--scrap-cobalt-soft)] border border-[var(--scrap-border)]/70">
            <p className="text-[11px] font-semibold text-[var(--scrap-cobalt-ink)]">Water goal</p>
            <p className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-0.5">
              {summary.waterRatePct !== null ? `${summary.waterRatePct}%` : '—'}
            </p>
          </div>
          <div className="rounded-2xl p-3 bg-[var(--scrap-white)] border border-[var(--scrap-border)]/70">
            <p className="text-[11px] font-semibold text-[var(--scrap-ink-muted)]">Steps</p>
            <p className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-0.5">
              {summary.hasStepGoal
                ? summary.stepsGoalRatePct !== null
                  ? `${summary.stepsGoalRatePct}%`
                  : '—'
                : `${summary.stepsLoggedDays} d`}
            </p>
          </div>
        </div>
      </section>

      {/* 2. MOOD TRACKER SHEET */}
      <section
        aria-label="Mood tracker"
        className="relative rounded-3xl p-6 sm:p-7 scrap-card bg-[var(--scrap-white)] space-y-5"
      >
        <div className="scrap-washi scrap-washi-lavender" aria-hidden="true" />

        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[var(--scrap-butter)] border border-[var(--scrap-border)] inline-flex items-center justify-center shrink-0">
              <Smile className="w-5 h-5 text-[var(--scrap-coral)]" />
            </span>
            <div>
              <h2 className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)] flex items-baseline gap-2">
                Mood tracker
                <span className="font-handwritten text-xl font-normal text-[var(--scrap-cobalt-ink)]">
                  {monthLabel} {dataset.year}
                </span>
              </h2>
              <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5 tabular-nums">
                {summary.moodLoggedDays} of {summary.elapsedDays} elapsed days recorded · split
                squares show two check-ins (AM &amp; PM)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCustomizerOpen(true)}
            className="text-xs font-semibold text-[var(--scrap-lavender-ink)] hover:underline cursor-pointer whitespace-nowrap"
          >
            Customise colours
          </button>
        </div>

        {/* Crisp 31-day colour square grid */}
        <div className="grid grid-cols-7 sm:grid-cols-10 md:grid-cols-11 lg:grid-cols-[repeat(16,minmax(0,1fr))] gap-2">
          {dataset.moodCells.map((cell) => {
            const isToday = cell.dateKey === todayKey;
            const aria = cell.hasEntry
              ? `Mood on ${cell.dateKey}: ${cell.primaryMood}${
                  cell.checkInCount === 2 ? ` and ${cell.secondaryMood} (2 check-ins)` : ''
                }`
              : `Mood on ${cell.dateKey}: not logged`;

            return (
              <button
                key={cell.dateKey}
                type="button"
                aria-label={aria}
                onClick={() =>
                  setInspector({
                    kind: 'mood',
                    dateKey: cell.dateKey,
                    sourceLabel: 'My Emotions',
                    sourceSection: 'my-emotions',
                    moodCell: cell,
                  })
                }
                style={
                  cell.hasEntry
                    ? {
                        backgroundColor: cell.primaryColor,
                        color: getSquareTextColor(cell.primaryColor),
                      }
                    : undefined
                }
                className={`relative aspect-square rounded-lg border text-[11px] font-mono-data font-semibold tabular-nums flex items-center justify-center transition-transform hover:scale-110 hover:z-10 cursor-pointer overflow-hidden ${
                  cell.hasEntry
                    ? 'border-black/15 shadow-[0_1px_0_rgba(48,44,56,0.12)]'
                    : 'bg-[var(--scrap-white)] border-[var(--scrap-border)] text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-butter-soft)]/60'
                } ${isToday ? 'ring-2 ring-[var(--scrap-cobalt)] ring-offset-1 ring-offset-[var(--scrap-white)]' : ''} ${
                  cell.isFuture && !cell.hasEntry ? 'opacity-45' : ''
                }`}
              >
                {cell.checkInCount === 2 && cell.secondaryColor && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 right-0 w-0 h-0 border-l-[14px] border-l-transparent border-b-[14px]"
                    style={{ borderBottomColor: cell.secondaryColor }}
                  />
                )}
                <span className="relative z-10">{cell.dayNumber}</span>
              </button>
            );
          })}
        </div>

        {/* Mood Colour Legend */}
        <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--scrap-ink-muted)]">
          {moodLegendNames.map((mood) => (
            <span key={mood} className="inline-flex items-center gap-1.5">
              <span
                className="w-3.5 h-3.5 rounded-[4px] border border-black/15 shrink-0"
                style={{ backgroundColor: resolveMoodColor(mood, customMoodColors) }}
              />
              <span>{mood}</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-[4px] border border-[var(--scrap-border)] bg-[var(--scrap-white)] shrink-0" />
            <span>Not logged</span>
          </span>
        </div>
      </section>

      {/* 3. EXERCISE + WATER + STEPS (2-col on wide screens where neat) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* EXERCISE TRACKER SHEET */}
        <section
          aria-label="Exercise tracker"
          className="relative rounded-3xl p-6 scrap-card bg-[var(--scrap-white)] space-y-5"
        >
          <div className="scrap-washi scrap-washi-sage" aria-hidden="true" />

          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-[var(--scrap-sage-soft)] inline-flex items-center justify-center shrink-0">
                <Dumbbell className="w-5 h-5 text-[var(--scrap-sage-ink)]" />
              </span>
              <div>
                <h2 className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)]">
                  Exercise tracker
                </h2>
                <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5 tabular-nums">
                  {summary.exerciseLoggedDays > 0
                    ? `${summary.exerciseCompletedDays} of ${summary.exerciseLoggedDays} logged days completed (${summary.exerciseRatePct}%)`
                    : 'No exercise records logged in this month yet'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 sm:grid-cols-10 md:grid-cols-11 gap-2">
            {dataset.exerciseCells.map((cell) => {
              const isToday = cell.dateKey === todayKey;
              const isRest = cell.status === 'rest';
              const isFilled = cell.status !== 'unlogged' && !isRest;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  aria-label={`Exercise on ${cell.dateKey}: ${cell.status}`}
                  onClick={() =>
                    setInspector({
                      kind: 'exercise',
                      dateKey: cell.dateKey,
                      sourceLabel: 'My Health',
                      sourceSection: 'my-health',
                      exerciseCell: cell,
                    })
                  }
                  style={
                    isFilled
                      ? {
                          backgroundColor: cell.color,
                          color: getSquareTextColor(cell.color),
                        }
                      : undefined
                  }
                  className={`aspect-square rounded-lg border text-[11px] font-mono-data font-semibold tabular-nums flex items-center justify-center transition-transform hover:scale-110 cursor-pointer ${
                    isFilled
                      ? 'border-black/15'
                      : isRest
                      ? 'border-dashed border-[var(--scrap-border)] bg-[var(--scrap-butter-soft)]/70 text-[var(--scrap-ink-muted)]'
                      : 'bg-[var(--scrap-white)] border-[var(--scrap-border)] text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-sage-soft)]/50'
                  } ${isToday ? 'ring-2 ring-[var(--scrap-cobalt)] ring-offset-1 ring-offset-[var(--scrap-white)]' : ''} ${
                    cell.isFuture && cell.status === 'unlogged' ? 'opacity-45' : ''
                  }`}
                >
                  {cell.dayNumber}
                </button>
              );
            })}
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--scrap-ink-muted)]">
            <LegendDot color={STATUS_COLORS.exercise.completed} label="Completed" />
            <LegendDot color={STATUS_COLORS.exercise.partial} label="Partial" />
            <LegendDot color={STATUS_COLORS.exercise.skipped} label="Skipped" />
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-[4px] border border-dashed border-[var(--scrap-border)] bg-[var(--scrap-butter-soft)]/70 shrink-0" />
              <span>Rest day</span>
            </span>
            <LegendDot color="transparent" label="Not logged" bordered />
          </div>
        </section>

        {/* WATER TRACKER SHEET */}
        <section
          aria-label="Water tracker"
          className="relative rounded-3xl p-6 scrap-card bg-[var(--scrap-white)] space-y-5"
        >
          <div className="scrap-washi scrap-washi-butter" aria-hidden="true" />

          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-[var(--scrap-cobalt-soft)] inline-flex items-center justify-center shrink-0">
                <Droplets className="w-5 h-5 text-[var(--scrap-cobalt)]" />
              </span>
              <div>
                <h2 className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)]">
                  Water tracker
                </h2>
                <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5 tabular-nums">
                  Target {formatLitres(waterTargetGlasses * glassSizeMl)}/day
                  {summary.waterAvgMl !== null
                    ? ` · Avg ${formatLitres(summary.waterAvgMl)} on logged days`
                    : ' · No water logs yet this month'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 sm:grid-cols-10 md:grid-cols-11 gap-2">
            {dataset.waterCells.map((cell) => {
              const isToday = cell.dateKey === todayKey;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  aria-label={
                    cell.isLogged
                      ? `Water on ${cell.dateKey}: ${formatLitres(cell.ml)} (${cell.pct}%)`
                      : `Water on ${cell.dateKey}: not logged`
                  }
                  onClick={() =>
                    setInspector({
                      kind: 'water',
                      dateKey: cell.dateKey,
                      sourceLabel: 'My Health',
                      sourceSection: 'my-health',
                      waterCell: cell,
                    })
                  }
                  style={
                    cell.isLogged
                      ? {
                          backgroundColor: cell.color,
                          color: getSquareTextColor(cell.color),
                        }
                      : undefined
                  }
                  className={`aspect-square rounded-lg border text-[11px] font-mono-data font-semibold tabular-nums flex items-center justify-center transition-transform hover:scale-110 cursor-pointer ${
                    cell.isLogged
                      ? 'border-black/10'
                      : 'bg-[var(--scrap-white)] border-[var(--scrap-border)] text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-cobalt-soft)]/50'
                  } ${isToday ? 'ring-2 ring-[var(--scrap-coral)] ring-offset-1 ring-offset-[var(--scrap-white)]' : ''} ${
                    cell.isFuture && !cell.isLogged ? 'opacity-45' : ''
                  }`}
                >
                  {cell.dayNumber}
                </button>
              );
            })}
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--scrap-ink-muted)]">
            <LegendDot color="transparent" label="0%" bordered />
            <LegendDot color={STATUS_COLORS.water.low} label="1–39%" />
            <LegendDot color={STATUS_COLORS.water.mid} label="40–69%" />
            <LegendDot color={STATUS_COLORS.water.high} label="70–99%" />
            <LegendDot color={STATUS_COLORS.water.full} label="100%+" />
          </div>
        </section>
      </div>

      {/* 4. MEDICATION TRACKER — Authentic Printable Row x Day Matrix */}
      <section
        aria-label="Medication tracker"
        className="relative rounded-3xl p-6 sm:p-7 scrap-card bg-[var(--scrap-white)] space-y-5"
      >
        <div className="scrap-washi scrap-washi-coral" aria-hidden="true" />

        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[var(--scrap-lavender-soft)] inline-flex items-center justify-center shrink-0">
              <Pill className="w-5 h-5 text-[var(--scrap-lavender-ink)]" />
            </span>
            <div>
              <h2 className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)]">
                Medication tracker
              </h2>
              <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5 tabular-nums">
                {summary.medicationApplicableDoses > 0
                  ? `${summary.medicationTakenDoses} of ${summary.medicationApplicableDoses} due doses taken (${summary.medicationAdherencePct}%)`
                  : 'One row per medication — multi-dose days require every dose taken for green'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('my-medications')}
            className="text-xs font-semibold text-[var(--scrap-lavender-ink)] hover:underline cursor-pointer whitespace-nowrap"
          >
            Manage schedules
          </button>
        </div>

        {dataset.medicationRows.length === 0 ? (
          <div className="rounded-2xl p-6 text-center bg-[var(--scrap-lavender-soft)]/35 border border-dashed border-[var(--scrap-border)]">
            <p className="font-handwritten text-xl text-[var(--scrap-lavender-ink)]">
              no medications scheduled in {monthLabel}
            </p>
            <p className="text-xs text-[var(--scrap-ink-muted)] mt-1">
              Add an active medication in My Medications and each day will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2 pb-2">
            <table className="w-full border-separate border-spacing-y-1.5 border-spacing-x-1 min-w-[780px]">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-[var(--scrap-white)] text-left text-[11px] font-semibold text-[var(--scrap-ink-muted)] pr-3 py-1 min-w-[148px]">
                    Medication
                  </th>
                  {dataset.dateKeys.map((dk, idx) => {
                    const isToday = dk === todayKey;
                    return (
                      <th
                        key={dk}
                        className={`text-center font-mono-data text-[10px] font-semibold tabular-nums pb-1 ${
                          isToday ? 'text-[var(--scrap-cobalt-ink)] underline' : 'text-[var(--scrap-ink-muted)]'
                        }`}
                      >
                        {idx + 1}
                      </th>
                    );
                  })}
                  <th className="text-right text-[11px] font-semibold text-[var(--scrap-ink-muted)] pl-2 py-1 whitespace-nowrap">
                    Rate
                  </th>
                </tr>
              </thead>
              <tbody>
                {dataset.medicationRows.map((row) => (
                  <tr key={row.medicationId}>
                    <td className="sticky left-0 z-10 bg-[var(--scrap-white)] pr-3 py-0.5 align-middle">
                      <p className="text-xs font-semibold text-[var(--scrap-ink)] truncate max-w-[144px]">
                        {row.medicationName}
                      </p>
                      {row.dosageLabel && (
                        <p className="text-[10px] text-[var(--scrap-ink-muted)] truncate max-w-[144px]">
                          {row.dosageLabel}
                          {row.scheduledTimesCount > 1 ? ` · ${row.scheduledTimesCount}×/day` : ''}
                        </p>
                      )}
                    </td>
                    {row.cells.map((cell) => {
                      const isFilled = cell.status !== 'none';
                      return (
                        <td key={cell.dateKey} className="p-0 text-center">
                          <button
                            type="button"
                            aria-label={`${row.medicationName} on ${cell.dateKey}: ${cell.status} (${cell.takenCount}/${cell.scheduledCount} taken)`}
                            onClick={() =>
                              setInspector({
                                kind: 'medication',
                                dateKey: cell.dateKey,
                                sourceLabel: 'My Medications',
                                sourceSection: 'my-medications',
                                medicationCell: cell,
                                medicationName: row.medicationName,
                              })
                            }
                            style={isFilled ? { backgroundColor: cell.color } : undefined}
                            className={`w-[18px] h-[18px] sm:w-5 sm:h-5 mx-auto block rounded-[5px] border transition-transform hover:scale-125 cursor-pointer ${
                              isFilled
                                ? 'border-black/15'
                                : 'bg-[var(--scrap-white)] border-[var(--scrap-border)]'
                            } ${cell.dateKey === todayKey ? 'ring-1 ring-[var(--scrap-cobalt)]' : ''} ${
                              cell.isFuture && cell.status === 'none' ? 'opacity-40' : ''
                            }`}
                          />
                        </td>
                      );
                    })}
                    <td className="pl-2 text-right font-mono-data text-[11px] font-semibold text-[var(--scrap-ink-muted)] tabular-nums whitespace-nowrap">
                      {row.adherencePct !== null ? `${row.adherencePct}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--scrap-ink-muted)]">
          <LegendDot color={STATUS_COLORS.medication.allTaken} label="All taken" />
          <LegendDot color={STATUS_COLORS.medication.partial} label="Partially taken" />
          <LegendDot color={STATUS_COLORS.medication.missed} label="Missed" />
          <LegendDot color={STATUS_COLORS.medication.skipped} label="Skipped" />
          <LegendDot color="transparent" label="No dose / future" bordered />
        </div>
      </section>

      {/* 5. SKINCARE TRACKER — Printable AM / PM / Haircare Matrix */}
      <section
        aria-label="Skincare tracker"
        className="relative rounded-3xl p-6 sm:p-7 scrap-card bg-[var(--scrap-white)] space-y-5"
      >
        <div className="scrap-washi scrap-washi-lavender" aria-hidden="true" />

        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[var(--scrap-coral-soft)] inline-flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[var(--scrap-coral-ink)]" />
            </span>
            <div>
              <h2 className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)]">
                Skincare &amp; haircare tracker
              </h2>
              <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5 tabular-nums">
                {summary.skincareLoggedRows > 0
                  ? `${summary.skincareCompletedRows} of ${summary.skincareLoggedRows} logged routines completed (${summary.skincareRatePct}%)`
                  : 'AM, PM, and configured haircare rows sync automatically'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('my-skincare')}
            className="text-xs font-semibold text-[var(--scrap-coral-ink)] hover:underline cursor-pointer whitespace-nowrap"
          >
            Open My Skincare
          </button>
        </div>

        <div className="overflow-x-auto -mx-2 px-2 pb-2">
          <table className="w-full border-separate border-spacing-y-2 border-spacing-x-1 min-w-[780px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-[var(--scrap-white)] text-left text-[11px] font-semibold text-[var(--scrap-ink-muted)] pr-3 py-1 min-w-[148px]">
                  Routine
                </th>
                {dataset.dateKeys.map((dk, idx) => {
                  const isToday = dk === todayKey;
                  return (
                    <th
                      key={dk}
                      className={`text-center font-mono-data text-[10px] font-semibold tabular-nums pb-1 ${
                        isToday ? 'text-[var(--scrap-coral-ink)] underline' : 'text-[var(--scrap-ink-muted)]'
                      }`}
                    >
                      {idx + 1}
                    </th>
                  );
                })}
                <th className="text-right text-[11px] font-semibold text-[var(--scrap-ink-muted)] pl-2 py-1 whitespace-nowrap">
                  Rate
                </th>
              </tr>
            </thead>
            <tbody>
              {dataset.skincareRows.map((row) => (
                <tr key={row.routineType}>
                  <td className="sticky left-0 z-10 bg-[var(--scrap-white)] pr-3 py-0.5 align-middle">
                    <p className="text-xs font-semibold text-[var(--scrap-ink)] whitespace-nowrap">
                      {row.label}
                    </p>
                    <p className="text-[10px] text-[var(--scrap-ink-muted)] tabular-nums">
                      {row.completedDays}/{row.loggedDays} logged done
                    </p>
                  </td>
                  {row.cells.map((cell) => {
                    const isFilled = cell.status !== 'unlogged';
                    return (
                      <td key={cell.dateKey} className="p-0 text-center">
                        <button
                          type="button"
                          aria-label={`${row.label} on ${cell.dateKey}: ${cell.status}`}
                          onClick={() =>
                            setInspector({
                              kind: 'skincare',
                              dateKey: cell.dateKey,
                              sourceLabel: 'My Skincare',
                              sourceSection: 'my-skincare',
                              skincareCell: cell,
                              skincareLabel: row.label,
                            })
                          }
                          style={isFilled ? { backgroundColor: cell.color } : undefined}
                          className={`w-[18px] h-[18px] sm:w-5 sm:h-5 mx-auto block rounded-[5px] border transition-transform hover:scale-125 cursor-pointer ${
                            isFilled
                              ? 'border-black/15'
                              : 'bg-[var(--scrap-white)] border-[var(--scrap-border)]'
                          } ${cell.dateKey === todayKey ? 'ring-1 ring-[var(--scrap-coral)]' : ''} ${
                            cell.isFuture && !isFilled ? 'opacity-40' : ''
                          }`}
                        />
                      </td>
                    );
                  })}
                  <td className="pl-2 text-right font-mono-data text-[11px] font-semibold text-[var(--scrap-ink-muted)] tabular-nums whitespace-nowrap">
                    {row.completionPct !== null ? `${row.completionPct}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--scrap-ink-muted)]">
          <LegendDot color={STATUS_COLORS.skincare.completed} label="Completed" />
          <LegendDot color={STATUS_COLORS.skincare.partial} label="Partial" />
          <LegendDot color={STATUS_COLORS.skincare.skipped} label="Skipped" />
          <LegendDot color="transparent" label="Not logged" bordered />
        </div>
      </section>

      {/* 6. STEPS TRACKER SHEET */}
      <section
        aria-label="Steps tracker"
        className="relative rounded-3xl p-6 sm:p-7 scrap-card bg-[var(--scrap-white)] space-y-5"
      >
        <div className="scrap-washi scrap-washi-sage" aria-hidden="true" />

        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[var(--scrap-sage-soft)] inline-flex items-center justify-center shrink-0">
              <Footprints className="w-5 h-5 text-[var(--scrap-sage-ink)]" />
            </span>
            <div>
              <h2 className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)]">
                Steps tracker
              </h2>
              <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5 tabular-nums">
                {stepGoal > 0
                  ? `Goal ${stepGoal.toLocaleString()} steps/day${
                      summary.stepsAvg !== null
                        ? ` · Avg ${summary.stepsAvg.toLocaleString()} on logged days`
                        : ''
                    }`
                  : summary.stepsAvg !== null
                  ? `No step goal set · Avg ${summary.stepsAvg.toLocaleString()} steps across ${summary.stepsLoggedDays} logged days`
                  : 'No step goal set yet — logged steps appear softly shaded without assuming a target'}
              </p>
            </div>
          </div>

          {stepGoal <= 0 && (
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-semibold text-[var(--scrap-sage-ink)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Set step goal in Settings
            </button>
          )}
        </div>

        <div className="grid grid-cols-7 sm:grid-cols-10 md:grid-cols-11 lg:grid-cols-[repeat(16,minmax(0,1fr))] gap-2">
          {dataset.stepsCells.map((cell) => {
            const isToday = cell.dateKey === todayKey;
            return (
              <button
                key={cell.dateKey}
                type="button"
                aria-label={
                  cell.isLogged
                    ? `Steps on ${cell.dateKey}: ${cell.steps.toLocaleString()}${
                        cell.pct !== null ? ` (${cell.pct}% of goal)` : ''
                      }`
                    : `Steps on ${cell.dateKey}: not logged`
                }
                onClick={() =>
                  setInspector({
                    kind: 'steps',
                    dateKey: cell.dateKey,
                    sourceLabel: 'My Health',
                    sourceSection: 'my-health',
                    stepsCell: cell,
                  })
                }
                style={
                  cell.isLogged
                    ? {
                        backgroundColor: cell.color,
                        color: getSquareTextColor(cell.color),
                      }
                    : undefined
                }
                className={`aspect-square rounded-lg border text-[11px] font-mono-data font-semibold tabular-nums flex items-center justify-center transition-transform hover:scale-110 cursor-pointer ${
                  cell.isLogged
                    ? 'border-black/10'
                    : 'bg-[var(--scrap-white)] border-[var(--scrap-border)] text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-sage-soft)]/50'
                } ${isToday ? 'ring-2 ring-[var(--scrap-cobalt)] ring-offset-1 ring-offset-[var(--scrap-white)]' : ''} ${
                  cell.isFuture && !cell.isLogged ? 'opacity-45' : ''
                }`}
              >
                {cell.dayNumber}
              </button>
            );
          })}
        </div>

        <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--scrap-ink-muted)]">
          <LegendDot color="transparent" label="Not logged" bordered />
          {stepGoal > 0 ? (
            <>
              <LegendDot color={STATUS_COLORS.steps.low} label="1–39%" />
              <LegendDot color={STATUS_COLORS.steps.mid} label="40–69%" />
              <LegendDot color={STATUS_COLORS.steps.high} label="70–99%" />
              <LegendDot color={STATUS_COLORS.steps.full} label="100%+" />
            </>
          ) : (
            <LegendDot color={STATUS_COLORS.steps.loggedNoGoal} label="Logged (no goal set)" />
          )}
        </div>
      </section>

      {/* 7. MONTHLY VISUAL SUMMARY / RECAP */}
      <section
        aria-label="Monthly summary"
        className="scrap-paper-hero rounded-3xl p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
          <div>
            <p className="font-handwritten text-xl text-[var(--scrap-coral-ink)] flex items-center gap-1.5">
              <HandStarDoodle className="w-3.5 h-3.5" />
              monthly recap
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[var(--scrap-ink)]">
              {monthLabel} {dataset.year} at a glance
            </h2>
          </div>
          <span className="text-xs text-[var(--scrap-ink-muted)]">
            Missing days are never counted as failed habits
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Mood Distribution */}
          <div className="lg:col-span-5 rounded-2xl p-5 bg-[var(--scrap-white)] border border-[var(--scrap-border)] space-y-4">
            <h3 className="font-serif-display text-lg font-semibold text-[var(--scrap-ink)]">
              Mood distribution
            </h3>
            {summary.moodDistribution.length === 0 ? (
              <p className="text-sm text-[var(--scrap-ink-muted)]">
                Log morning or evening moods to see your colour mix for {monthLabel}.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {summary.moodDistribution.slice(0, 8).map((item) => (
                  <li key={item.mood} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-[var(--scrap-ink)]">
                        <span
                          className="w-3 h-3 rounded-[4px] border border-black/15"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.mood}
                      </span>
                      <span className="font-mono-data text-[var(--scrap-ink-muted)] tabular-nums">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--scrap-butter-soft)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${item.pct}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Real Completion Rates Grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <SummaryStatCard
              title="Exercise completion"
              value={summary.exerciseRatePct !== null ? `${summary.exerciseRatePct}%` : '—'}
              caption={
                summary.exerciseLoggedDays > 0
                  ? `${summary.exerciseCompletedDays} / ${summary.exerciseLoggedDays} logged days`
                  : 'No exercise logs yet'
              }
              tint="bg-[var(--scrap-sage-soft)]"
            />
            <SummaryStatCard
              title="Medication adherence"
              value={
                summary.medicationAdherencePct !== null
                  ? `${summary.medicationAdherencePct}%`
                  : '—'
              }
              caption={
                summary.medicationApplicableDoses > 0
                  ? `${summary.medicationTakenDoses} / ${summary.medicationApplicableDoses} due doses`
                  : 'No due doses this month'
              }
              tint="bg-[var(--scrap-lavender-soft)]"
            />
            <SummaryStatCard
              title="Skincare completion"
              value={summary.skincareRatePct !== null ? `${summary.skincareRatePct}%` : '—'}
              caption={
                summary.skincareLoggedRows > 0
                  ? `${summary.skincareCompletedRows} / ${summary.skincareLoggedRows} logged routines`
                  : 'No routine logs yet'
              }
              tint="bg-[var(--scrap-coral-soft)]"
            />
            <SummaryStatCard
              title="Water target"
              value={summary.waterRatePct !== null ? `${summary.waterRatePct}%` : '—'}
              caption={
                summary.waterLoggedDays > 0
                  ? `${summary.waterTargetDays} / ${summary.waterLoggedDays} logged days hit goal`
                  : 'No water logs yet'
              }
              tint="bg-[var(--scrap-cobalt-soft)]"
            />
            <SummaryStatCard
              title="Step goal"
              value={
                summary.hasStepGoal
                  ? summary.stepsGoalRatePct !== null
                    ? `${summary.stepsGoalRatePct}%`
                    : '—'
                  : 'Not set'
              }
              caption={
                summary.hasStepGoal
                  ? summary.stepsLoggedDays > 0
                    ? `${summary.stepsGoalDays} / ${summary.stepsLoggedDays} logged days hit goal`
                    : 'No steps logged yet'
                  : `${summary.stepsLoggedDays} logged days recorded`
              }
              tint="bg-[var(--scrap-butter-soft)]"
            />
            <SummaryStatCard
              title="Days with no records"
              value={`${summary.daysWithNoRecords}`}
              caption={`of ${summary.elapsedDays} elapsed day${summary.elapsedDays === 1 ? '' : 's'} so far`}
              tint="bg-[var(--scrap-white)]"
            />
          </div>
        </div>
      </section>

      {/* Modals */}
      <DayCellInspectorModal
        payload={inspector}
        todayKey={todayKey}
        onClose={() => setInspector(null)}
        onNavigate={onNavigate}
        dateFormat={dateFormat}
        timeFormat={timeFormat}
      />

      <MoodColorCustomizerModal
        open={customizerOpen}
        onClose={() => setCustomizerOpen(false)}
        currentColors={customMoodColors}
        onSave={onSaveMoodColors}
      />
    </div>
  );
}

function LegendDot({
  color,
  label,
  bordered = false,
}: {
  color: string;
  label: string;
  bordered?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`w-3.5 h-3.5 rounded-[4px] shrink-0 ${
          bordered ? 'border border-[var(--scrap-border)] bg-[var(--scrap-white)]' : 'border border-black/15'
        }`}
        style={bordered ? undefined : { backgroundColor: color }}
      />
      <span>{label}</span>
    </span>
  );
}

function SummaryStatCard({
  title,
  value,
  caption,
  tint,
}: {
  title: string;
  value: string;
  caption: string;
  tint: string;
}) {
  return (
    <div className={`rounded-2xl p-4 border border-[var(--scrap-border)] flex flex-col justify-between gap-2 ${tint}`}>
      <p className="text-xs font-semibold text-[var(--scrap-ink-muted)]">{title}</p>
      <p className="font-serif-display text-3xl font-semibold text-[var(--scrap-ink)] tabular-nums leading-none">
        {value}
      </p>
      <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">{caption}</p>
    </div>
  );
}
