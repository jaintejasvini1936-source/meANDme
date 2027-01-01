/**
 * Pure calculation engine for "My Month in Colours".
 *
 * Projects real records from existing meandme. modules into compact monthly
 * colour grids without duplicating data or inventing values for missing days.
 *
 * Strict privacy:
 * - Never reads or accepts diary entries or ciphertext.
 */

import type { EmotionCheckin } from '../types/emotions';
import {
  buildEffectiveChecklistEntries,
  dateKeyToDayOfWeek,
  type ExerciseLog,
  type ExercisePlan,
} from '../types/health';
import {
  buildScheduledDosesForDate,
  getLocalTimeHHMM,
  type Medication,
  type MedicationDose,
} from '../types/medications';
import {
  resolveMoodColor,
  STATUS_COLORS,
  type ExerciseDayCell,
  type ExerciseDayStatus,
  type MedicationDayCell,
  type MedicationDayStatus,
  type MedicationMonthRow,
  type MonthSummaryStats,
  type MoodColorMap,
  type MoodDayCell,
  type MoodDistributionItem,
  type SkincareDayCell,
  type SkincareDayStatus,
  type SkincareMonthRow,
  type StepsDayCell,
  type WaterDayCell,
} from '../types/monthInColours';
import type { DailyCheckin } from '../types/notebook';
import {
  getRoutineLogId,
  isStepDueOnDate,
  type SkincareRoutine,
  type SkincareRoutineLog,
  type SkincareRoutineType,
} from '../types/skincare';

export interface MonthColoursSources {
  uid: string;
  monthKey: string; // YYYY-MM
  todayKey: string; // YYYY-MM-DD in user's timezone
  nowHHMM?: string; // HH:mm in user's timezone (optional for pure unit tests)
  waterTargetGlasses: number;
  glassSizeMl: number;
  stepGoal: number;
  customMoodColors?: MoodColorMap;
  checkins: DailyCheckin[];
  emotionCheckins: EmotionCheckin[];
  exercisePlans: ExercisePlan[];
  exerciseLogs: ExerciseLog[];
  medications: Medication[];
  medicationDoses: MedicationDose[];
  skincareRoutines: Partial<Record<SkincareRoutineType, SkincareRoutine>>;
  skincareRoutineLogs: SkincareRoutineLog[];
}

export interface MonthColoursDataset {
  monthKey: string;
  year: number;
  monthIndex: number; // 0..11
  daysInMonth: number;
  dateKeys: string[];
  moodCells: MoodDayCell[];
  exerciseCells: ExerciseDayCell[];
  medicationRows: MedicationMonthRow[];
  skincareRows: SkincareMonthRow[];
  waterCells: WaterDayCell[];
  stepsCells: StepsDayCell[];
  summary: MonthSummaryStats;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function buildMonthDateKeys(monthKey: string): {
  year: number;
  monthIndex: number;
  daysInMonth: number;
  dateKeys: string[];
} {
  const [rawY, rawM] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  const year = Number.isFinite(rawY) && rawY >= 1970 && rawY <= 2100 ? rawY : 2027;
  const monthIndex = Number.isFinite(rawM) && rawM >= 1 && rawM <= 12 ? rawM - 1 : 0;
  const daysInMonth = getDaysInMonth(year, monthIndex);
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dateKeys: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    dateKeys.push(`${year}-${mm}-${String(d).padStart(2, '0')}`);
  }
  return { year, monthIndex, daysInMonth, dateKeys };
}

export function getWaterBlockColor(pct: number, isLogged: boolean): string {
  if (!isLogged || pct <= 0) return STATUS_COLORS.water.none;
  if (pct >= 100) return STATUS_COLORS.water.full;
  if (pct >= 70) return STATUS_COLORS.water.high;
  if (pct >= 40) return STATUS_COLORS.water.mid;
  return STATUS_COLORS.water.low;
}

export function getStepsBlockColor(steps: number, goal: number): string {
  if (steps <= 0) return STATUS_COLORS.steps.none;
  if (goal <= 0) return STATUS_COLORS.steps.loggedNoGoal;
  const pct = (steps / goal) * 100;
  if (pct >= 100) return STATUS_COLORS.steps.full;
  if (pct >= 70) return STATUS_COLORS.steps.high;
  if (pct >= 40) return STATUS_COLORS.steps.mid;
  return STATUS_COLORS.steps.low;
}

export function getExerciseStatusColor(status: ExerciseDayStatus): string {
  if (status === 'completed') return STATUS_COLORS.exercise.completed;
  if (status === 'partial') return STATUS_COLORS.exercise.partial;
  if (status === 'skipped') return STATUS_COLORS.exercise.skipped;
  if (status === 'rest') return STATUS_COLORS.exercise.rest;
  return STATUS_COLORS.exercise.unlogged;
}

export function getMedicationStatusColor(status: MedicationDayStatus): string {
  if (status === 'all-taken') return STATUS_COLORS.medication.allTaken;
  if (status === 'partial') return STATUS_COLORS.medication.partial;
  if (status === 'missed') return STATUS_COLORS.medication.missed;
  if (status === 'skipped') return STATUS_COLORS.medication.skipped;
  return STATUS_COLORS.medication.none;
}

export function getSkincareStatusColor(status: SkincareDayStatus): string {
  if (status === 'completed') return STATUS_COLORS.skincare.completed;
  if (status === 'partial') return STATUS_COLORS.skincare.partial;
  if (status === 'skipped') return STATUS_COLORS.skincare.skipped;
  return STATUS_COLORS.skincare.unlogged;
}

export function computeMonthColoursDataset(sources: MonthColoursSources): MonthColoursDataset {
  const { year, monthIndex, daysInMonth, dateKeys } = buildMonthDateKeys(sources.monthKey);
  const nowHHMM = sources.nowHHMM ?? getLocalTimeHHMM();

  const checkinByDate = new Map<string, DailyCheckin>();
  for (const c of sources.checkins) {
    checkinByDate.set(c.dateKey, c);
  }

  const emotionsByDate = new Map<string, { morning: EmotionCheckin | null; evening: EmotionCheckin | null }>();
  for (const ec of sources.emotionCheckins) {
    if (!ec.dateKey.startsWith(sources.monthKey)) continue;
    const slotMap = emotionsByDate.get(ec.dateKey) ?? { morning: null, evening: null };
    if (ec.slot === 'morning') slotMap.morning = ec;
    else if (ec.slot === 'evening') slotMap.evening = ec;
    emotionsByDate.set(ec.dateKey, slotMap);
  }

  const planByDay = new Map(sources.exercisePlans.map((p) => [p.dayOfWeek, p]));
  const exerciseLogByDate = new Map(sources.exerciseLogs.map((l) => [l.dateKey, l]));
  const skincareLogById = new Map(sources.skincareRoutineLogs.map((l) => [l.id, l]));

  const waterTargetMl = Math.max(1, sources.waterTargetGlasses) * Math.max(1, sources.glassSizeMl);
  const stepGoal = Math.max(0, Math.round(sources.stepGoal || 0));

  // ---------- 1. Mood Cells ----------
  const moodCells: MoodDayCell[] = dateKeys.map((dateKey, idx) => {
    const dayNumber = idx + 1;
    const isFuture = dateKey > sources.todayKey;
    const emo = emotionsByDate.get(dateKey);
    const morningEntry = emo?.morning ?? null;
    const eveningEntry = emo?.evening ?? null;
    const checkin = checkinByDate.get(dateKey);
    const legacyMood = (checkin?.mood ?? '').trim();

    if (morningEntry && eveningEntry) {
      return {
        dateKey,
        dayNumber,
        hasEntry: true,
        primaryMood: morningEntry.primaryMood,
        primaryColor: resolveMoodColor(morningEntry.primaryMood, sources.customMoodColors),
        secondaryMood: eveningEntry.primaryMood,
        secondaryColor: resolveMoodColor(eveningEntry.primaryMood, sources.customMoodColors),
        checkInCount: 2,
        morningEntry,
        eveningEntry,
        legacyMood,
        legacyMoodNote: checkin?.moodNote ?? '',
        legacyEnergy: checkin?.energyLevel ?? 0,
        isFuture,
      };
    }

    const single = morningEntry ?? eveningEntry;
    if (single) {
      return {
        dateKey,
        dayNumber,
        hasEntry: true,
        primaryMood: single.primaryMood,
        primaryColor: resolveMoodColor(single.primaryMood, sources.customMoodColors),
        secondaryMood: '',
        secondaryColor: '',
        checkInCount: 1,
        morningEntry,
        eveningEntry,
        legacyMood,
        legacyMoodNote: checkin?.moodNote ?? '',
        legacyEnergy: checkin?.energyLevel ?? 0,
        isFuture,
      };
    }

    if (legacyMood) {
      return {
        dateKey,
        dayNumber,
        hasEntry: true,
        primaryMood: legacyMood,
        primaryColor: resolveMoodColor(legacyMood, sources.customMoodColors),
        secondaryMood: '',
        secondaryColor: '',
        checkInCount: 1,
        morningEntry: null,
        eveningEntry: null,
        legacyMood,
        legacyMoodNote: checkin?.moodNote ?? '',
        legacyEnergy: checkin?.energyLevel ?? 0,
        isFuture,
      };
    }

    return {
      dateKey,
      dayNumber,
      hasEntry: false,
      primaryMood: '',
      primaryColor: 'transparent',
      secondaryMood: '',
      secondaryColor: '',
      checkInCount: 0,
      morningEntry: null,
      eveningEntry: null,
      legacyMood: '',
      legacyMoodNote: '',
      legacyEnergy: 0,
      isFuture,
    };
  });

  // ---------- 2. Exercise Cells ----------
  const exerciseCells: ExerciseDayCell[] = dateKeys.map((dateKey, idx) => {
    const dayNumber = idx + 1;
    const isFuture = dateKey > sources.todayKey;
    const log = exerciseLogByDate.get(dateKey);
    const plan = planByDay.get(dateKeyToDayOfWeek(dateKey));
    const entries = buildEffectiveChecklistEntries(plan, log);
    const isRestDay = log ? log.isRestDay : Boolean(plan?.isRestDay && !log);

    const completedCount = entries.filter((e) => e.status === 'completed').length;
    const partialCount = entries.filter((e) => e.status === 'partial').length;
    const skippedCount = entries.filter((e) => e.status === 'skipped').length;
    const loggedActionCount = completedCount + partialCount + skippedCount;

    let status: ExerciseDayStatus = 'unlogged';
    if (log && log.isRestDay) {
      status = 'rest';
    } else if (loggedActionCount > 0) {
      if (completedCount === entries.length && entries.length > 0) {
        status = 'completed';
      } else if (skippedCount === entries.length && entries.length > 0) {
        status = 'skipped';
      } else if (completedCount > 0 || partialCount > 0) {
        status = 'partial';
      } else {
        status = 'skipped';
      }
    } else if (!isFuture && isRestDay && log) {
      status = 'rest';
    }

    return {
      dateKey,
      dayNumber,
      status,
      color: getExerciseStatusColor(status),
      completedCount,
      partialCount,
      skippedCount,
      totalCount: entries.length,
      isRestDay: Boolean(log?.isRestDay || (!log && plan?.isRestDay)),
      entries,
      dayNotes: log?.dayNotes ?? '',
      isFuture,
    };
  });

  // ---------- 3. Medication Rows (one row per medication, multi-dose strict!) ----------
  const medMetaMap = new Map<string, { id: string; name: string; dosageLabel: string; timesCount: number }>();
  for (const med of sources.medications) {
    medMetaMap.set(med.id, {
      id: med.id,
      name: med.name,
      dosageLabel: `${med.dosage} ${med.dosageUnit}`.trim(),
      timesCount: med.scheduledTimes.length,
    });
  }
  for (const dose of sources.medicationDoses) {
    if (!dose.dateKey.startsWith(sources.monthKey)) continue;
    if (!medMetaMap.has(dose.medicationId)) {
      medMetaMap.set(dose.medicationId, {
        id: dose.medicationId,
        name: dose.medicationName,
        dosageLabel: dose.dosageLabel,
        timesCount: 0,
      });
    }
  }

  // Precompute scheduled doses per dateKey once for performance
  const dosesByDate = new Map<string, MedicationDose[]>();
  for (const dateKey of dateKeys) {
    dosesByDate.set(
      dateKey,
      buildScheduledDosesForDate(sources.uid, sources.medications, sources.medicationDoses, dateKey)
    );
  }

  const medicationRows: MedicationMonthRow[] = Array.from(medMetaMap.values())
    .map((meta) => {
      let rowTakenDoses = 0;
      let rowApplicableDoses = 0;

      const cells: MedicationDayCell[] = dateKeys.map((dateKey, idx) => {
        const dayNumber = idx + 1;
        const isFuture = dateKey > sources.todayKey;
        const isToday = dateKey === sources.todayKey;
        const doses = (dosesByDate.get(dateKey) ?? []).filter((d) => d.medicationId === meta.id);

        if (doses.length === 0) {
          return {
            dateKey,
            dayNumber,
            status: 'none',
            color: getMedicationStatusColor('none'),
            scheduledCount: 0,
            takenCount: 0,
            skippedCount: 0,
            missedCount: 0,
            pendingCount: 0,
            doses: [],
            isFuture,
          };
        }

        const takenCount = doses.filter((d) => d.status === 'taken').length;
        const skippedCount = doses.filter((d) => d.status === 'skipped').length;
        const missedCount = doses.filter((d) => {
          if (d.status !== 'pending' && d.status !== 'postponed') return false;
          if (isFuture) return false;
          if (dateKey < sources.todayKey) return true;
          const targetTime = d.reminderTime || d.scheduledTime;
          return Boolean(targetTime && targetTime < nowHHMM);
        }).length;
        const pendingCount = doses.filter(
          (d) => d.status === 'pending' || d.status === 'postponed'
        ).length;

        // Track adherence only on past/today doses where scheduled time has arrived or action was taken
        const actedOrDueCount = isFuture
          ? takenCount + skippedCount
          : isToday
          ? takenCount + skippedCount + missedCount
          : doses.length;

        rowTakenDoses += takenCount;
        rowApplicableDoses += actedOrDueCount;

        let status: MedicationDayStatus = 'none';
        if (takenCount === doses.length) {
          status = 'all-taken';
        } else if (takenCount > 0) {
          status = 'partial';
        } else if (skippedCount === doses.length) {
          status = 'skipped';
        } else if (missedCount > 0) {
          status = 'missed';
        } else if (skippedCount > 0 && pendingCount > 0) {
          status = 'skipped';
        } else {
          // Future or not-yet-due today with zero actions
          status = 'none';
        }

        return {
          dateKey,
          dayNumber,
          status,
          color: getMedicationStatusColor(status),
          scheduledCount: doses.length,
          takenCount,
          skippedCount,
          missedCount,
          pendingCount,
          doses,
          isFuture,
        };
      });

      return {
        medicationId: meta.id,
        medicationName: meta.name,
        dosageLabel: meta.dosageLabel,
        scheduledTimesCount: meta.timesCount,
        cells,
        takenDoses: rowTakenDoses,
        applicableDoses: rowApplicableDoses,
        adherencePct:
          rowApplicableDoses > 0 ? Math.round((rowTakenDoses / rowApplicableDoses) * 100) : null,
      };
    })
    .filter((row) => row.cells.some((c) => c.scheduledCount > 0) || sources.medications.some((m) => m.id === row.medicationId && m.status === 'active'))
    .sort((a, b) => a.medicationName.localeCompare(b.medicationName));

  // ---------- 4. Skincare Rows (AM, PM, Haircare if configured/logged) ----------
  const hasHaircareRoutine = (sources.skincareRoutines.haircare?.steps.length ?? 0) > 0;
  const hasHaircareLogsInMonth = sources.skincareRoutineLogs.some(
    (l) => l.routineType === 'haircare' && l.dateKey.startsWith(sources.monthKey)
  );
  const skincareTypes: { type: SkincareRoutineType; label: string }[] = [
    { type: 'am', label: 'Morning skincare' },
    { type: 'pm', label: 'Evening skincare' },
  ];
  if (hasHaircareRoutine || hasHaircareLogsInMonth) {
    skincareTypes.push({ type: 'haircare', label: 'Haircare' });
  }

  const skincareRows: SkincareMonthRow[] = skincareTypes.map(({ type, label }) => {
    const routine = sources.skincareRoutines[type];
    let completedDays = 0;
    let loggedDays = 0;

    const cells: SkincareDayCell[] = dateKeys.map((dateKey, idx) => {
      const dayNumber = idx + 1;
      const isFuture = dateKey > sources.todayKey;
      const log = skincareLogById.get(getRoutineLogId(type, dateKey));
      const dueSteps = (routine?.steps ?? []).filter((s) => isStepDueOnDate(s, dateKey));
      const stepResults = log?.stepResults ?? [];

      const completedCount = stepResults.filter((r) => r.status === 'completed').length;
      const skippedCount = stepResults.filter((r) => r.status === 'skipped').length;
      const dueCount = Math.max(dueSteps.length, stepResults.length);

      let status: SkincareDayStatus = 'unlogged';
      if (completedCount > 0 || skippedCount > 0) {
        loggedDays += 1;
        if (dueCount > 0 && completedCount >= dueCount) {
          status = 'completed';
          completedDays += 1;
        } else if (completedCount > 0) {
          status = 'partial';
        } else {
          status = 'skipped';
        }
      }

      return {
        dateKey,
        dayNumber,
        routineType: type,
        status,
        color: getSkincareStatusColor(status),
        completedCount,
        skippedCount,
        dueCount,
        washDay: Boolean(log?.washDay),
        observations: log?.observations ?? '',
        stepResults,
        isFuture,
      };
    });

    return {
      routineType: type,
      label,
      cells,
      completedDays,
      loggedDays,
      completionPct: loggedDays > 0 ? Math.round((completedDays / loggedDays) * 100) : null,
    };
  });

  // ---------- 5. Water Cells ----------
  const waterCells: WaterDayCell[] = dateKeys.map((dateKey, idx) => {
    const dayNumber = idx + 1;
    const isFuture = dateKey > sources.todayKey;
    const glasses = Math.max(0, checkinByDate.get(dateKey)?.waterGlasses ?? 0);
    const ml = glasses * Math.max(1, sources.glassSizeMl);
    const isLogged = glasses > 0;
    const pct = waterTargetMl > 0 ? Math.round((ml / waterTargetMl) * 100) : 0;

    return {
      dateKey,
      dayNumber,
      glasses,
      ml,
      targetMl: waterTargetMl,
      pct,
      color: getWaterBlockColor(pct, isLogged),
      isLogged,
      isFuture,
    };
  });

  // ---------- 6. Steps Cells (never assumes a step target!) ----------
  const stepsCells: StepsDayCell[] = dateKeys.map((dateKey, idx) => {
    const dayNumber = idx + 1;
    const isFuture = dateKey > sources.todayKey;
    const steps = Math.max(0, checkinByDate.get(dateKey)?.steps ?? 0);
    const isLogged = steps > 0;
    const pct = stepGoal > 0 ? Math.round((steps / stepGoal) * 100) : null;

    return {
      dateKey,
      dayNumber,
      steps,
      goal: stepGoal,
      pct,
      color: getStepsBlockColor(steps, stepGoal),
      isLogged,
      isFuture,
    };
  });

  // ---------- 7. Monthly Summary (missing days NEVER count as failed!) ----------
  const elapsedDays = dateKeys.filter((dk) => dk <= sources.todayKey).length;
  let daysWithAnyRecord = 0;

  for (let i = 0; i < daysInMonth; i++) {
    const dk = dateKeys[i];
    if (dk > sources.todayKey) continue;
    const hasMood = moodCells[i].hasEntry;
    const hasEx = exerciseCells[i].status !== 'unlogged';
    const hasWater = waterCells[i].isLogged;
    const hasSteps = stepsCells[i].isLogged;
    const hasSkin = skincareRows.some((r) => r.cells[i].status !== 'unlogged');
    const hasMed = medicationRows.some((r) => {
      const s = r.cells[i].status;
      return s === 'all-taken' || s === 'partial' || s === 'skipped';
    });
    if (hasMood || hasEx || hasWater || hasSteps || hasSkin || hasMed) {
      daysWithAnyRecord += 1;
    }
  }
  const daysWithNoRecords = Math.max(0, elapsedDays - daysWithAnyRecord);

  // Mood distribution across recorded primary moods (counting AM+PM individually if both exist)
  const moodCounts = new Map<string, number>();
  let moodTotalEntries = 0;
  let moodLoggedDays = 0;
  for (const mc of moodCells) {
    if (!mc.hasEntry) continue;
    moodLoggedDays += 1;
    if (mc.morningEntry) {
      moodCounts.set(mc.morningEntry.primaryMood, (moodCounts.get(mc.morningEntry.primaryMood) ?? 0) + 1);
      moodTotalEntries += 1;
    }
    if (mc.eveningEntry) {
      moodCounts.set(mc.eveningEntry.primaryMood, (moodCounts.get(mc.eveningEntry.primaryMood) ?? 0) + 1);
      moodTotalEntries += 1;
    }
    if (!mc.morningEntry && !mc.eveningEntry && mc.legacyMood) {
      moodCounts.set(mc.legacyMood, (moodCounts.get(mc.legacyMood) ?? 0) + 1);
      moodTotalEntries += 1;
    }
  }
  const moodDistribution: MoodDistributionItem[] = Array.from(moodCounts.entries())
    .map(([mood, count]) => ({
      mood,
      color: resolveMoodColor(mood, sources.customMoodColors),
      count,
      pct: moodTotalEntries > 0 ? Math.round((count / moodTotalEntries) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count || a.mood.localeCompare(b.mood));

  // Exercise stats over logged active (non-rest, non-unlogged) days
  const exerciseLoggedCells = exerciseCells.filter(
    (c) => c.status === 'completed' || c.status === 'partial' || c.status === 'skipped'
  );
  const exerciseCompletedDays = exerciseLoggedCells.filter((c) => c.status === 'completed').length;
  const exerciseLoggedDays = exerciseLoggedCells.length;
  const exerciseRatePct =
    exerciseLoggedDays > 0 ? Math.round((exerciseCompletedDays / exerciseLoggedDays) * 100) : null;

  // Medication adherence across all rows
  const medicationTakenDoses = medicationRows.reduce((sum, r) => sum + r.takenDoses, 0);
  const medicationApplicableDoses = medicationRows.reduce((sum, r) => sum + r.applicableDoses, 0);
  const medicationAdherencePct =
    medicationApplicableDoses > 0
      ? Math.round((medicationTakenDoses / medicationApplicableDoses) * 100)
      : null;

  // Skincare rate across configured routine rows on logged days
  const skincareCompletedRows = skincareRows.reduce((sum, r) => sum + r.completedDays, 0);
  const skincareLoggedRows = skincareRows.reduce((sum, r) => sum + r.loggedDays, 0);
  const skincareRatePct =
    skincareLoggedRows > 0 ? Math.round((skincareCompletedRows / skincareLoggedRows) * 100) : null;

  // Water stats on logged days
  const waterLoggedCells = waterCells.filter((c) => c.isLogged);
  const waterTargetDays = waterLoggedCells.filter((c) => c.pct >= 100).length;
  const waterLoggedDays = waterLoggedCells.length;
  const waterRatePct =
    waterLoggedDays > 0 ? Math.round((waterTargetDays / waterLoggedDays) * 100) : null;
  const waterAvgMl =
    waterLoggedDays > 0
      ? Math.round(waterLoggedCells.reduce((sum, c) => sum + c.ml, 0) / waterLoggedDays)
      : null;

  // Steps stats on logged days (only compute goal % if user configured stepGoal > 0)
  const stepsLoggedCells = stepsCells.filter((c) => c.isLogged);
  const stepsLoggedDays = stepsLoggedCells.length;
  const hasStepGoal = stepGoal > 0;
  const stepsGoalDays = hasStepGoal
    ? stepsLoggedCells.filter((c) => (c.pct ?? 0) >= 100).length
    : 0;
  const stepsGoalRatePct =
    hasStepGoal && stepsLoggedDays > 0
      ? Math.round((stepsGoalDays / stepsLoggedDays) * 100)
      : null;
  const stepsAvg =
    stepsLoggedDays > 0
      ? Math.round(stepsLoggedCells.reduce((sum, c) => sum + c.steps, 0) / stepsLoggedDays)
      : null;

  return {
    monthKey: sources.monthKey,
    year,
    monthIndex,
    daysInMonth,
    dateKeys,
    moodCells,
    exerciseCells,
    medicationRows,
    skincareRows,
    waterCells,
    stepsCells,
    summary: {
      daysInMonth,
      elapsedDays,
      daysWithAnyRecord,
      daysWithNoRecords,
      moodDistribution,
      moodLoggedDays,
      exerciseCompletedDays,
      exerciseLoggedDays,
      exerciseRatePct,
      medicationTakenDoses,
      medicationApplicableDoses,
      medicationAdherencePct,
      skincareCompletedRows,
      skincareLoggedRows,
      skincareRatePct,
      waterTargetDays,
      waterLoggedDays,
      waterRatePct,
      waterAvgMl,
      stepsGoalDays,
      stepsLoggedDays,
      stepsGoalRatePct,
      stepsAvg,
      hasStepGoal,
    },
  };
}
