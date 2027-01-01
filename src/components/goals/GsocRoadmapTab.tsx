import { useRef, useState } from 'react';
import { FileUp, Plus, Trash2 } from 'lucide-react';
import { extractRoadmapFromPdf } from '../../lib/gsocApi';
import { deleteGsocRoadmap, saveConfirmedRoadmap } from '../../services/gsocService';
import {
  GSOC_PREP_END,
  GSOC_PREP_START,
  type GsocRoadmap,
  type GsocRoadmapDraft,
} from '../../types/gsoc';
import type { TaskPriority } from '../../types/notebook';

interface GsocRoadmapTabProps {
  uid: string;
  roadmaps: GsocRoadmap[];
  geminiConfigured: boolean | null;
  onSaved: () => void;
}

const MAX_FILE_BYTES = 8 * 1024 * 1024;

export function GsocRoadmapTab({ uid, roadmaps, geminiConfigured, onSaved }: GsocRoadmapTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [prepStart, setPrepStart] = useState(GSOC_PREP_START);
  const [prepEnd, setPrepEnd] = useState(GSOC_PREP_END);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<GsocRoadmapDraft | null>(null);
  const [importTasks, setImportTasks] = useState(true);
  const [syncToMyDay, setSyncToMyDay] = useState(false);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setNotice(null);

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a PDF document (.pdf).');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('PDF must be 8 MB or smaller.');
      return;
    }

    setExtracting(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read the selected PDF file.'));
        reader.readAsDataURL(file);
      });

      const result = await extractRoadmapFromPdf({
        fileName: file.name,
        pdfBase64: base64,
        prepStart,
        prepEnd,
      });
      setDraft(result);
      setNotice('Extraction ready for review. Edit any item before saving to your notebook.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF extraction failed.');
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const updateTaskInDraft = (
    weekIdx: number,
    taskIdx: number,
    patch: Partial<{ title: string; topic: string; priority: TaskPriority; dueDate: string; estimatedMinutes: number }>
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextWeeks = prev.originalWeeks.map((w, wi) => {
        if (wi !== weekIdx) return w;
        return {
          ...w,
          tasks: w.tasks.map((t, ti) => (ti === taskIdx ? { ...t, ...patch } : t)),
        };
      });
      return { ...prev, originalWeeks: nextWeeks };
    });
  };

  const removeTaskInDraft = (weekIdx: number, taskIdx: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextWeeks = prev.originalWeeks.map((w, wi) => {
        if (wi !== weekIdx) return w;
        return { ...w, tasks: w.tasks.filter((_, ti) => ti !== taskIdx) };
      });
      return { ...prev, originalWeeks: nextWeeks };
    });
  };

  const addTaskInDraft = (weekIdx: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextWeeks = prev.originalWeeks.map((w, wi) => {
        if (wi !== weekIdx) return w;
        return {
          ...w,
          tasks: [
            ...w.tasks,
            { title: 'New study task', topic: '', notes: '', priority: 'medium' as TaskPriority, dueDate: w.startDate || '', estimatedMinutes: 60 },
          ],
        };
      });
      return { ...prev, originalWeeks: nextWeeks };
    });
  };

  const handleConfirmSave = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const { tasksCreated } = await saveConfirmedRoadmap(uid, draft, importTasks, syncToMyDay);
      setDraft(null);
      setNotice(
        `Original PDF roadmap saved${tasksCreated > 0 ? ` and ${tasksCreated} tasks imported into Planner` : ''}.`
      );
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save roadmap.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Panel */}
      <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5">
        <div>
          <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
            source document
          </p>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            GSoC PDF Roadmap Upload
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] mt-1 leading-relaxed max-w-2xl">
            Upload your preparation guide PDF. Gemini extracts only content present in your document into <strong>Original Roadmap</strong> and keeps optional advice separately under <strong>AI Suggestions</strong>.
          </p>
        </div>

        {geminiConfigured === false && (
          <div className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] text-sm text-[var(--accent-rust)]">
            PDF extraction requires <code className="font-mono-data text-xs">GEMINI_API_KEY</code> configured in Settings &gt; Secrets on the server.
          </div>
        )}

        {error && (
          <div role="alert" className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] text-sm text-[var(--accent-rust)]">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="p-3.5 rounded-lg bg-[var(--accent-olive-soft)] text-sm text-[var(--accent-olive)]">
            {notice}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md">
          <div>
            <label htmlFor="prep-start" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Prep start date
            </label>
            <input
              id="prep-start"
              type="date"
              value={prepStart}
              onChange={(e) => setPrepStart(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>
          <div>
            <label htmlFor="prep-end" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Prep end date
            </label>
            <input
              id="prep-end"
              type="date"
              value={prepEnd}
              onChange={(e) => setPrepEnd(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>
        </div>

        <div className="p-6 rounded-xl border border-dashed border-[var(--border-beige)] bg-[var(--bg-paper-elevated)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <FileUp className="w-5 h-5 text-[var(--accent-coffee)] mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                Choose your GSoC preparation PDF
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Max 8 MB · Processed securely via server-side Gemini API · Not saved until you review and confirm
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => void handleFileChange(e.target.files?.[0])}
          />
          <button
            type="button"
            disabled={extracting}
            onClick={() => fileInputRef.current?.click()}
            className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {extracting ? 'Reading PDF…' : 'Upload PDF'}
          </button>
        </div>
      </section>

      {/* Review, Edit & Confirm Staging Area */}
      {draft && (
        <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
            <div>
              <p className="font-mono-data text-xs text-[var(--ink-muted)]">Review before saving</p>
              <h3 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
                {draft.fileName}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--accent-rust)] cursor-pointer self-start sm:self-center"
            >
              Discard draft
            </button>
          </div>

          <div>
            <label htmlFor="draft-summary" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Document summary
            </label>
            <textarea
              id="draft-summary"
              rows={2}
              value={draft.documentSummary}
              onChange={(e) => setDraft({ ...draft, documentSummary: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>

          {draft.warnings.length > 0 && (
            <div className="p-4 rounded-xl bg-[var(--bg-paper-subtle)] text-xs text-[var(--ink-secondary)] space-y-1">
              <p className="font-medium text-[var(--ink-primary)]">Extraction notes &amp; missing dates</p>
              {draft.warnings.map((w, i) => (
                <p key={i}>— {w}</p>
              ))}
            </div>
          )}

          {/* Original Extracted Weeks (strictly separated from AI suggestions) */}
          <div className="space-y-4">
            <h4 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
              Original extracted roadmap ({draft.originalWeeks.length} weeks)
            </h4>

            {draft.originalWeeks.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">
                No structured weekly phases were found in this PDF. You can still save the summary or add tasks manually in Planner.
              </p>
            ) : (
              draft.originalWeeks.map((week, wi) => (
                <div key={wi} className="p-5 rounded-xl bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="font-mono-data text-xs text-[var(--accent-coffee)] shrink-0">
                        Week {week.weekNumber}
                      </span>
                      <input
                        type="text"
                        value={week.title}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  originalWeeks: prev.originalWeeks.map((item, idx) =>
                                    idx === wi ? { ...item, title: e.target.value } : item
                                  ),
                                }
                              : prev
                          )
                        }
                        className="font-medium text-sm bg-transparent border-b border-transparent focus:border-[var(--accent-coffee)] text-[var(--ink-primary)] flex-1 min-w-0"
                      />
                    </div>
                    <span className="font-mono-data text-xs text-[var(--ink-muted)] tabular-nums shrink-0">
                      {week.startDate || 'No start date'} — {week.endDate || 'No end date'}
                    </span>
                  </div>

                  {week.topics.length > 0 && (
                    <p className="text-xs text-[var(--ink-secondary)]">
                      <strong className="text-[var(--ink-primary)]">Topics:</strong> {week.topics.join(' · ')}
                    </p>
                  )}
                  {week.deliverables.length > 0 && (
                    <p className="text-xs text-[var(--ink-secondary)]">
                      <strong className="text-[var(--ink-primary)]">Deliverables:</strong> {week.deliverables.join(' · ')}
                    </p>
                  )}

                  <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                    {week.tasks.map((task, ti) => (
                      <div key={ti} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={task.title}
                          onChange={(e) => updateTaskInDraft(wi, ti, { title: e.target.value })}
                          className="md:col-span-5 px-2.5 py-1.5 rounded-md text-xs bg-[var(--bg-paper)] border border-[var(--border-subtle)] text-[var(--ink-primary)]"
                        />
                        <input
                          type="date"
                          value={task.dueDate}
                          onChange={(e) => updateTaskInDraft(wi, ti, { dueDate: e.target.value })}
                          className="md:col-span-3 px-2 py-1.5 rounded-md text-xs font-mono-data bg-[var(--bg-paper)] border border-[var(--border-subtle)] text-[var(--ink-primary)]"
                        />
                        <input
                          type="number"
                          min={0}
                          max={720}
                          value={task.estimatedMinutes}
                          onChange={(e) =>
                            updateTaskInDraft(wi, ti, {
                              estimatedMinutes: Number.parseInt(e.target.value, 10) || 0,
                            })
                          }
                          aria-label="Estimated minutes"
                          className="md:col-span-2 px-2 py-1.5 rounded-md text-xs font-mono-data tabular-nums bg-[var(--bg-paper)] border border-[var(--border-subtle)] text-[var(--ink-primary)]"
                        />
                        <select
                          value={task.priority}
                          onChange={(e) =>
                            updateTaskInDraft(wi, ti, { priority: e.target.value as TaskPriority })
                          }
                          className="md:col-span-1 px-1.5 py-1.5 rounded-md text-xs bg-[var(--bg-paper)] border border-[var(--border-subtle)] text-[var(--ink-primary)]"
                        >
                          <option value="high">H</option>
                          <option value="medium">M</option>
                          <option value="low">L</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => removeTaskInDraft(wi, ti)}
                          aria-label="Remove extracted task"
                          className="md:col-span-1 p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--accent-rust)] cursor-pointer justify-self-end"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addTaskInDraft(wi)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer pt-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add task to Week {week.weekNumber}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Separate AI Suggestions */}
          {draft.aiSuggestions.length > 0 && (
            <div className="p-5 rounded-xl bg-[var(--accent-coffee-soft)]/50 border border-[var(--accent-coffee)]/25 space-y-2.5">
              <h4 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
                Optional AI Suggestions (not from your PDF)
              </h4>
              {draft.aiSuggestions.map((s, i) => (
                <div key={i} className="text-xs text-[var(--ink-secondary)]">
                  <span className="font-mono-data text-[var(--accent-coffee)]">Week {s.weekNumber}:</span>{' '}
                  <span className="text-[var(--ink-primary)] font-medium">{s.suggestion}</span>
                  {s.rationale && <span className="block text-[var(--ink-muted)] mt-0.5">{s.rationale}</span>}
                </div>
              ))}
            </div>
          )}

          {/* Save options */}
          <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 text-xs text-[var(--ink-secondary)]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={importTasks}
                  onChange={(e) => setImportTasks(e.target.checked)}
                />
                Import extracted tasks into Weekly &amp; Daily Planner
              </label>
              {importTasks && (
                <label className="flex items-center gap-2 cursor-pointer pl-5">
                  <input
                    type="checkbox"
                    checked={syncToMyDay}
                    onChange={(e) => setSyncToMyDay(e.target.checked)}
                  />
                  Also sync dated tasks to My Day dashboard
                </label>
              )}
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleConfirmSave()}
              className="px-6 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {saving ? 'Saving roadmap…' : 'Confirm & save roadmap'}
            </button>
          </div>
        </section>
      )}

      {/* Saved Roadmaps Archive */}
      <section className="space-y-4">
        <h3 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
          Saved original roadmaps ({roadmaps.length})
        </h3>
        {roadmaps.length === 0 ? (
          <div className="notebook-card rounded-xl p-6 text-sm text-[var(--ink-muted)]">
            No PDF roadmaps archived yet. Upload your guide above to preserve a structured original copy.
          </div>
        ) : (
          roadmaps.map((rm) => (
            <div key={rm.id} className="notebook-card rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h4 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                    {rm.fileName}
                  </h4>
                  <p className="font-mono-data text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
                    {rm.prepStart} to {rm.prepEnd} · {rm.originalWeeks.length} weeks preserved
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteGsocRoadmap(uid, rm.id)}
                  aria-label={`Delete roadmap ${rm.fileName}`}
                  className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--accent-rust)] hover:bg-[var(--accent-rust-soft)] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {rm.documentSummary && (
                <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">{rm.documentSummary}</p>
              )}
              {rm.aiSuggestions.length > 0 && (
                <details className="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--ink-secondary)]">
                  <summary className="cursor-pointer font-medium text-[var(--accent-coffee)]">
                    View {rm.aiSuggestions.length} separate AI suggestions
                  </summary>
                  <ul className="mt-2 space-y-1.5">
                    {rm.aiSuggestions.map((s, idx) => (
                      <li key={idx}>
                        <span className="font-mono-data">W{s.weekNumber}:</span> {s.suggestion}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
