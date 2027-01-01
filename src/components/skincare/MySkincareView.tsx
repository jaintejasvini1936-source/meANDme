import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { X } from 'lucide-react';
import { db, getFriendlyErrorMessage } from '../../lib/firebase';
import { saveSkincareRoutineLog } from '../../services/skincareService';
import {
  getRoutineLogId,
  type SkincareIntroduction,
  type SkincareJournalEntry,
  type SkincareProduct,
  type SkincareProgressPhoto,
  type SkincareRoutine,
  type SkincareRoutineLog,
  type SkincareRoutineStep,
  type SkincareRoutineType,
  type SkincareStepResult,
  type SkincareStepStatus,
  type SkincareUsageLog,
} from '../../types/skincare';
import { SkincareAssistantTab } from './SkincareAssistantTab';
import { SkincareInventoryTab } from './SkincareInventoryTab';
import { SkincareJournalTab } from './SkincareJournalTab';
import { SkincareOverviewTab } from './SkincareOverviewTab';
import { SkincarePhotosTab } from './SkincarePhotosTab';
import { SkincareRoutinesTab } from './SkincareRoutinesTab';
import { SkincareUsageTab } from './SkincareUsageTab';

type SkincareTabId =
  | 'overview'
  | 'inventory'
  | 'routines'
  | 'assistant'
  | 'usage'
  | 'journal'
  | 'photos';

interface MySkincareViewProps {
  uid: string;
  todayKey: string;
  timeZone?: string;
  routines: Partial<Record<SkincareRoutineType, SkincareRoutine>>;
  routineLogs: SkincareRoutineLog[];
}

const TABS: readonly { id: SkincareTabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'routines', label: 'Routines' },
  { id: 'assistant', label: 'Ingredients' },
  { id: 'usage', label: 'Usage' },
  { id: 'journal', label: 'Journal' },
  { id: 'photos', label: 'Photos' },
];

export function MySkincareView({
  uid,
  todayKey,
  timeZone,
  routines,
  routineLogs,
}: MySkincareViewProps) {
  const [activeTab, setActiveTab] = useState<SkincareTabId>('overview');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [products, setProducts] = useState<SkincareProduct[]>([]);
  const [usageLogs, setUsageLogs] = useState<SkincareUsageLog[]>([]);
  const [journalEntries, setJournalEntries] = useState<SkincareJournalEntry[]>([]);
  const [introductions, setIntroductions] = useState<SkincareIntroduction[]>([]);
  const [progressPhotos, setProgressPhotos] = useState<SkincareProgressPhoto[]>([]);

  useEffect(() => {
    const onErr = (err: unknown) => setErrorMsg(getFriendlyErrorMessage(err));

    const unsubProducts = onSnapshot(
      query(collection(db, 'users', uid, 'skincareProducts'), where('ownerId', '==', uid), limit(120)),
      (snap) => {
        setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SkincareProduct, 'id'>) })));
      },
      onErr
    );

    const unsubUsage = onSnapshot(
      query(collection(db, 'users', uid, 'skincareUsageLogs'), where('ownerId', '==', uid), limit(250)),
      (snap) => {
        setUsageLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SkincareUsageLog, 'id'>) })));
      },
      onErr
    );

    const unsubJournal = onSnapshot(
      query(collection(db, 'users', uid, 'skincareJournal'), where('ownerId', '==', uid), limit(120)),
      (snap) => {
        setJournalEntries(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SkincareJournalEntry, 'id'>) }))
        );
      },
      onErr
    );

    const unsubIntros = onSnapshot(
      query(collection(db, 'users', uid, 'skincareIntroductions'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        setIntroductions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SkincareIntroduction, 'id'>) }))
        );
      },
      onErr
    );

    const unsubPhotos = onSnapshot(
      query(collection(db, 'users', uid, 'skincareProgressPhotos'), where('ownerId', '==', uid), limit(60)),
      (snap) => {
        setProgressPhotos(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SkincareProgressPhoto, 'id'>) }))
        );
      },
      onErr
    );

    return () => {
      unsubProducts();
      unsubUsage();
      unsubJournal();
      unsubIntros();
      unsubPhotos();
    };
  }, [uid]);

  const handleQuickStepStatus = async (
    routineType: SkincareRoutineType,
    step: SkincareRoutineStep,
    status: SkincareStepStatus
  ) => {
    setErrorMsg(null);
    const log = routineLogs.find((l) => l.id === getRoutineLogId(routineType, todayKey));
    const existing = log?.stepResults ?? [];
    const idx = existing.findIndex((r) => r.stepId === step.id);
    const base: SkincareStepResult =
      idx >= 0
        ? existing[idx]
        : {
            stepId: step.id,
            productId: step.productId,
            productName: step.productName,
            status: 'pending',
            usedProduct: false,
            notes: '',
          };
    const nextItem: SkincareStepResult = { ...base, status };
    const nextList =
      idx >= 0
        ? existing.map((r, i) => (i === idx ? nextItem : r))
        : [...existing, nextItem];
    try {
      await saveSkincareRoutineLog(
        uid,
        routineType,
        todayKey,
        nextList,
        log?.washDay ?? false,
        log?.observations ?? ''
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update routine step.');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
          rituals &amp; shelf notes
        </p>
        <h1 className="font-serif-display text-3xl sm:text-4xl font-medium tracking-tight text-[var(--ink-primary)]">
          My Skincare
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          A calm personal notebook for the skincare and haircare products you already own, your routines, and your observations.
        </p>
      </div>

      {/* Notebook sub-tabs */}
      <div className="overflow-x-auto pb-1">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)] min-w-max"
          role="tablist"
          aria-label="My Skincare sections"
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
            className="p-0.5 cursor-pointer shrink-0"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'overview' && (
        <SkincareOverviewTab
          todayKey={todayKey}
          products={products}
          routines={routines}
          routineLogs={routineLogs}
          usageLogs={usageLogs}
          journalEntries={journalEntries}
          introductions={introductions}
          onQuickStepStatus={handleQuickStepStatus}
          onNavigateTab={setActiveTab}
        />
      )}

      {activeTab === 'inventory' && (
        <SkincareInventoryTab
          uid={uid}
          todayKey={todayKey}
          products={products}
          onError={(m) => setErrorMsg(m)}
        />
      )}

      {activeTab === 'routines' && (
        <SkincareRoutinesTab
          uid={uid}
          todayKey={todayKey}
          timeZone={timeZone}
          products={products}
          routines={routines}
          routineLogs={routineLogs}
          onError={(m) => setErrorMsg(m)}
        />
      )}

      {activeTab === 'assistant' && (
        <SkincareAssistantTab products={products} onError={(m) => setErrorMsg(m)} />
      )}

      {activeTab === 'usage' && (
        <SkincareUsageTab
          uid={uid}
          todayKey={todayKey}
          products={products}
          usageLogs={usageLogs}
          onError={(m) => setErrorMsg(m)}
        />
      )}

      {activeTab === 'journal' && (
        <SkincareJournalTab
          uid={uid}
          todayKey={todayKey}
          products={products}
          journalEntries={journalEntries}
          introductions={introductions}
          progressPhotos={progressPhotos}
          onError={(m) => setErrorMsg(m)}
        />
      )}

      {activeTab === 'photos' && (
        <SkincarePhotosTab
          uid={uid}
          todayKey={todayKey}
          photos={progressPhotos}
          onError={(m) => setErrorMsg(m)}
        />
      )}
    </div>
  );
}
