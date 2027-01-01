import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import {
  estimateRestoreDuplicates,
  executeSafeRestore,
  exportDecryptedDiaryJson,
  exportFullBackupJson,
  exportModuleCsv,
  fetchModuleSummaryCounts,
  validateBackupFile,
} from '../../services/backupService';
import {
  BACKUP_MODULES,
  type BackupModuleKey,
  type BackupValidationResult,
  type CsvExportKind,
  type RestoreExecutionResult,
  type RestoreMode,
} from '../../types/backup';
import type { UserProfile } from '../../types/notebook';

interface BackupDataTabProps {
  uid: string;
  profile: UserProfile | null;
}

const CSV_EXPORTS: readonly { kind: CsvExportKind; label: string }[] = [
  { kind: 'tasks', label: 'Tasks CSV' },
  { kind: 'dailyCheckins', label: 'Health check-ins CSV' },
  { kind: 'emotionCheckins', label: 'Emotion check-ins CSV' },
  { kind: 'medications', label: 'Medications CSV' },
  { kind: 'learningLogs', label: 'Learning logs CSV' },
  { kind: 'calendarEvents', label: 'Calendar events CSV' },
];

export function BackupDataTab({ uid, profile }: BackupDataTabProps) {
  const [counts, setCounts] = useState<Record<
    BackupModuleKey,
    { records: number; attachments: number }
  > | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [includeEncryptedDiary, setIncludeEncryptedDiary] = useState(true);
  const [exportBusy, setExportBusy] = useState(false);
  const [csvBusy, setCsvBusy] = useState<CsvExportKind | null>(null);

  // Explicit PIN-gated decrypted diary export
  const [showDecryptedPanel, setShowDecryptedPanel] = useState(false);
  const [diaryAckWarning, setDiaryAckWarning] = useState(false);
  const [diaryPin, setDiaryPin] = useState('');
  const [diaryIncludePhotos, setDiaryIncludePhotos] = useState(false);
  const [diaryExportBusy, setDiaryExportBusy] = useState(false);

  // Restore state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [validation, setValidation] = useState<BackupValidationResult | null>(null);
  const [restoreSelected, setRestoreSelected] = useState<Set<BackupModuleKey>>(() => new Set());
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreResult, setRestoreResult] = useState<RestoreExecutionResult | null>(null);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCounts = useCallback(async () => {
    setCountsLoading(true);
    try {
      const data = await fetchModuleSummaryCounts(uid);
      setCounts(data);
    } finally {
      setCountsLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  const handleFullBackup = async () => {
    setExportBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await exportFullBackupJson(uid, { includeEncryptedDiary });
      setStatusMsg(
        `Exported ${res.filename} (${res.totalRecords} records, ${res.totalAttachments} photos/attachments).${
          includeEncryptedDiary ? ' Diary records remain AES-256-GCM encrypted.' : ''
        }`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create backup.');
    } finally {
      setExportBusy(false);
    }
  };

  const handleCsvExport = async (kind: CsvExportKind, label: string) => {
    setCsvBusy(kind);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const n = await exportModuleCsv(uid, kind);
      setStatusMsg(`Exported ${n} rows to ${label}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Unable to export ${label}.`);
    } finally {
      setCsvBusy(null);
    }
  };

  const handleDecryptedDiaryExport = async () => {
    if (!diaryAckWarning || !diaryPin.trim()) return;
    setDiaryExportBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await exportDecryptedDiaryJson(uid, diaryPin, diaryIncludePhotos);
      setDiaryPin('');
      setDiaryAckWarning(false);
      setShowDecryptedPanel(false);
      setStatusMsg(
        `Downloaded decrypted diary copy (${res.entryCount} entries, ${res.attachmentCount} photos). Keep that file strictly offline and private.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to unlock and export diary.');
    } finally {
      setDiaryExportBusy(false);
    }
  };

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setRestoreResult(null);
    setConfirmReplace(false);
    setRestoreMode('merge');
    try {
      const text = await file.text();
      const baseValidation = validateBackupFile(text, uid);
      if (!baseValidation.valid) {
        setValidation(baseValidation);
        return;
      }
      const enriched = await estimateRestoreDuplicates(uid, baseValidation);
      setValidation(enriched);
      setRestoreSelected(
        new Set(
          enriched.moduleCounts
            .filter((m) => m.present && (m.recordCount > 0 || m.attachmentCount > 0))
            .map((m) => m.key)
        )
      );
    } catch {
      setErrorMsg('Could not read the selected backup file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleRestoreModule = (key: BackupModuleKey) => {
    setRestoreSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleExecuteRestore = async () => {
    if (!validation?.valid || !validation.envelope || restoreSelected.size === 0) return;
    if (restoreMode === 'replace' && !confirmReplace) return;
    setRestoreBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await executeSafeRestore(
        uid,
        validation.envelope,
        restoreMode,
        Array.from(restoreSelected),
        { confirmReplace, currentProfile: profile }
      );
      setRestoreResult(res);
      setStatusMsg(
        `Restore finished (${res.mode} mode): ${res.restoredCount} restored, ${res.skippedDuplicates} duplicates skipped${
          res.deletedCount > 0 ? `, ${res.deletedCount} replaced` : ''
        }.`
      );
      setValidation(null);
      setConfirmReplace(false);
      await loadCounts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed before completing.');
    } finally {
      setRestoreBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div
          role="status"
          className="p-3.5 rounded-lg bg-[var(--accent-olive-soft)] border border-[var(--accent-olive)]/25 text-sm text-[var(--accent-olive)] flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 text-sm text-[var(--accent-rust)] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1. Full Versioned JSON Backup */}
      <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              Full notebook backup (JSON)
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-1">
              Creates a versioned snapshot (schema v1) strictly for your signed-in account. Diary entries remain encrypted by default.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadCounts()}
            disabled={countsLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${countsLoading ? 'animate-spin' : ''}`} />
            Refresh counts
          </button>
        </div>

        {/* Live module preview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {BACKUP_MODULES.map((mod) => {
            const c = counts?.[mod.key];
            const excluded = mod.key === 'diaryEncrypted' && !includeEncryptedDiary;
            return (
              <div
                key={mod.key}
                className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                  excluded
                    ? 'border-[var(--border-subtle)] bg-[var(--bg-paper-subtle)]/50 opacity-60'
                    : 'border-[var(--border-beige)] bg-[var(--bg-paper-elevated)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--ink-primary)] flex items-center gap-1.5">
                    {mod.sensitive && <Lock className="w-3 h-3 text-[var(--accent-coffee)] shrink-0" />}
                    <span className="truncate">{mod.label}</span>
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">{mod.description}</p>
                </div>
                <span className="font-mono-data text-[11px] text-[var(--ink-secondary)] tabular-nums shrink-0 text-right">
                  {countsLoading
                    ? '…'
                    : c
                    ? `${c.records}${c.attachments > 0 ? ` + ${c.attachments} img` : ''}`
                    : '0'}
                </span>
              </div>
            );
          })}
        </div>

        <label className="flex items-start gap-2.5 text-xs text-[var(--ink-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={includeEncryptedDiary}
            onChange={(e) => setIncludeEncryptedDiary(e.target.checked)}
            className="mt-0.5 accent-[var(--accent-coffee)]"
          />
          <span>
            Include private diary as <strong>encrypted AES-256-GCM ciphertext</strong> (recommended so you can restore your locked vault safely; unreadable without your PIN or Recovery Key).
          </span>
        </label>

        <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            disabled={exportBusy}
            onClick={() => void handleFullBackup()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exportBusy ? 'Preparing backup…' : 'Download full JSON backup'}
          </button>
        </div>
      </section>

      {/* 2. CSV Exports */}
      <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-4">
        <div>
          <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
            Spreadsheet exports (CSV)
          </h2>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Formula-safe CSV files for spreadsheets. Private diary entries are never included in CSV exports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {CSV_EXPORTS.map((item) => (
            <button
              key={item.kind}
              type="button"
              disabled={csvBusy !== null}
              onClick={() => void handleCsvExport(item.kind, item.label)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
              {csvBusy === item.kind ? 'Exporting…' : item.label}
            </button>
          ))}
        </div>
      </section>

      {/* 3. Explicit PIN-Gated Decrypted Diary Export */}
      <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-4 border border-[var(--accent-rust)]/30">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)] flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[var(--accent-rust)]" />
              Decrypted diary export (optional)
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-1">
              Regular backups keep your diary locked. Only use this if you specifically want an unencrypted personal archive on your own device.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowDecryptedPanel((s) => !s);
              setDiaryPin('');
              setDiaryAckWarning(false);
            }}
            className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--accent-rust)]/40 text-[var(--accent-rust)] hover:bg-[var(--accent-rust-soft)] cursor-pointer"
          >
            {showDecryptedPanel ? 'Hide' : 'Unlock decrypted export'}
          </button>
        </div>

        {showDecryptedPanel && (
          <div className="p-4 rounded-xl bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 space-y-4">
            <p className="text-xs text-[var(--accent-rust)] leading-relaxed">
              <strong>Security warning:</strong> This downloads a <strong>plain-text JSON file</strong> containing your unlocked diary entries directly inside your browser. Anyone who opens that file can read it. Nothing is sent to Gemini or saved unencrypted on the server.
            </p>

            <label className="flex items-start gap-2.5 text-xs text-[var(--ink-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={diaryAckWarning}
                onChange={(e) => setDiaryAckWarning(e.target.checked)}
                className="mt-0.5 accent-[var(--accent-rust)]"
              />
              <span>I understand the exported file will be unencrypted and I will store it securely.</span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-[var(--ink-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={diaryIncludePhotos}
                onChange={(e) => setDiaryIncludePhotos(e.target.checked)}
                className="mt-0.5 accent-[var(--accent-coffee)]"
              />
              <span>Also decrypt and embed diary photo attachments (creates a larger file).</span>
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Enter diary PIN"
                value={diaryPin}
                onChange={(e) => setDiaryPin(e.target.value)}
                className="w-48 px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
              <button
                type="button"
                disabled={!diaryAckWarning || !diaryPin.trim() || diaryExportBusy}
                onClick={() => void handleDecryptedDiaryExport()}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-rust)] text-[#FFFDF8] disabled:opacity-45 cursor-pointer"
              >
                {diaryExportBusy ? 'Decrypting…' : 'Download decrypted JSON'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 4. Safe Restore & Import */}
      <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5">
        <div>
          <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
            Restore from backup
          </h2>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Upload a previously exported <strong>meandme.</strong> JSON backup. Files are validated and previewed before any record is changed.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(e) => void handleFilePick(e.target.files?.[0])}
          className="hidden"
          aria-label="Choose backup JSON file"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[var(--accent-coffee)]" />
            Choose backup JSON file
          </button>
          {restoreResult && (
            <span className="text-xs text-[var(--accent-olive)]">
              Last restore: {restoreResult.restoredCount} restored ({restoreResult.mode})
            </span>
          )}
        </div>

        {validation && !validation.valid && (
          <div role="alert" className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] text-sm text-[var(--accent-rust)]">
            <strong>Invalid backup file:</strong> {validation.error}
          </div>
        )}

        {validation?.valid && validation.envelope && (
          <div className="p-5 rounded-xl border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
              <div>
                <p className="text-sm font-medium text-[var(--ink-primary)]">
                  Backup preview — schema v{validation.envelope.schemaVersion}
                </p>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  Exported {new Date(validation.envelope.exportedAt).toLocaleString()} · {validation.totalRecords} records, {validation.totalAttachments} photos/attachments
                </p>
              </div>
              <button
                type="button"
                onClick={() => setValidation(null)}
                className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] underline cursor-pointer"
              >
                Cancel
              </button>
            </div>

            {validation.warnings.map((w, idx) => (
              <p
                key={idx}
                className="text-xs p-2.5 rounded-lg bg-[var(--accent-coffee-soft)] text-[var(--ink-primary)]"
              >
                {w}
              </p>
            ))}

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--ink-secondary)]">Select modules to restore:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {validation.moduleCounts
                  .filter((m) => m.present && (m.recordCount > 0 || m.attachmentCount > 0))
                  .map((m) => (
                    <label
                      key={m.key}
                      className="flex items-start gap-2.5 p-2.5 rounded-lg border border-[var(--border-subtle)] text-xs cursor-pointer hover:bg-[var(--bg-paper-subtle)]/60"
                    >
                      <input
                        type="checkbox"
                        checked={restoreSelected.has(m.key)}
                        onChange={() => toggleRestoreModule(m.key)}
                        className="mt-0.5 accent-[var(--accent-coffee)]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium text-[var(--ink-primary)] block truncate">{m.label}</span>
                        <span className="text-[11px] text-[var(--ink-muted)] font-mono-data tabular-nums">
                          {m.recordCount} rec{m.attachmentCount > 0 ? ` + ${m.attachmentCount} img` : ''} · {m.newCount} new, {m.duplicateCount} existing
                        </span>
                      </span>
                    </label>
                  ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
              <p className="text-xs font-medium text-[var(--ink-secondary)]">Restore mode:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  className={`p-3 rounded-lg border text-xs cursor-pointer flex items-start gap-2 ${
                    restoreMode === 'merge'
                      ? 'border-[var(--accent-coffee)] bg-[var(--accent-coffee-soft)]/60'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="restore-mode"
                    checked={restoreMode === 'merge'}
                    onChange={() => {
                      setRestoreMode('merge');
                      setConfirmReplace(false);
                    }}
                    className="mt-0.5 accent-[var(--accent-coffee)]"
                  />
                  <span>
                    <strong className="text-[var(--ink-primary)] block">Merge (safe default)</strong>
                    <span className="text-[var(--ink-secondary)]">
                      Adds missing records and skips existing IDs without deleting anything.
                    </span>
                  </span>
                </label>

                <label
                  className={`p-3 rounded-lg border text-xs cursor-pointer flex items-start gap-2 ${
                    restoreMode === 'replace'
                      ? 'border-[var(--accent-rust)] bg-[var(--accent-rust-soft)]/70'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="restore-mode"
                    checked={restoreMode === 'replace'}
                    onChange={() => setRestoreMode('replace')}
                    className="mt-0.5 accent-[var(--accent-rust)]"
                  />
                  <span>
                    <strong className="text-[var(--ink-primary)] block">Replace selected modules</strong>
                    <span className="text-[var(--ink-secondary)]">
                      Overwrites matching records and removes extra records not in this backup.
                    </span>
                  </span>
                </label>
              </div>

              {restoreMode === 'replace' && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[var(--accent-rust-soft)] text-xs text-[var(--accent-rust)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmReplace}
                    onChange={(e) => setConfirmReplace(e.target.checked)}
                    className="mt-0.5 accent-[var(--accent-rust)]"
                  />
                  <span>
                    I understand <strong>Replace</strong> will overwrite existing records and remove items missing from the backup in the selected modules.
                  </span>
                </label>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={
                  restoreBusy ||
                  restoreSelected.size === 0 ||
                  (restoreMode === 'replace' && !confirmReplace)
                }
                onClick={() => void handleExecuteRestore()}
                className={`px-5 py-2.5 rounded-lg text-sm font-medium text-[#FFFDF8] disabled:opacity-45 transition-colors cursor-pointer ${
                  restoreMode === 'replace'
                    ? 'bg-[var(--accent-rust)]'
                    : 'bg-[var(--accent-coffee)] hover:bg-[var(--accent-coffee-hover)]'
                }`}
              >
                {restoreBusy
                  ? 'Restoring…'
                  : restoreMode === 'replace'
                  ? 'Confirm & replace selected modules'
                  : 'Merge selected modules'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
