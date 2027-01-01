import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  BookOpen,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { decryptDiaryAttachment, decryptDiaryEntry } from '../../lib/diaryCrypto';
import { db, getFriendlyErrorMessage } from '../../lib/firebase';
import {
  addEncryptedDiaryAttachment,
  createEncryptedDiaryEntry,
  deleteEncryptedDiaryAttachment,
  deleteEncryptedDiaryEntry,
  fetchEncryptedAttachmentsForEntry,
  updateEncryptedDiaryEntry,
} from '../../services/diaryService';
import type {
  DiaryAttachmentDecrypted,
  DiaryAttachmentPayload,
  DiaryEntryDecrypted,
  DiaryEntryEncrypted,
  DiaryEntryPayload,
  DiaryVaultMeta,
} from '../../types/diary';
import { DiaryEditor, renderFormattedDiaryText } from './DiaryEditor';
import { DiarySettingsPanel } from './DiarySettingsPanel';
import { DiaryVaultScreen } from './DiaryVaultScreen';

interface MyDiaryViewProps {
  uid: string;
  todayKey: string;
  timeZone?: string;
}

export function MyDiaryView({ uid, todayKey, timeZone }: MyDiaryViewProps) {
  const [meta, setMeta] = useState<DiaryVaultMeta | null>(null);
  const [metaLoaded, setMetaLoaded] = useState(false);
  const [encryptedEntries, setEncryptedEntries] = useState<DiaryEntryEncrypted[]>([]);

  // Sensitive decrypted state — strictly held in memory ONLY while unlocked
  const [dekKey, setDekKey] = useState<CryptoKey | null>(null);
  const [entries, setEntries] = useState<DiaryEntryDecrypted[]>([]);
  const [decrypting, setDecrypting] = useState(false);
  const [attachmentsByEntry, setAttachmentsByEntry] = useState<
    Record<string, DiaryAttachmentDecrypted[]>
  >({});

  const [viewMode, setViewMode] = useState<'list' | 'editor' | 'read' | 'settings'>('list');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<DiaryEntryDecrypted | null>(null);
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const lockTimerRef = useRef<number | null>(null);

  // Immediately clears DEK reference and all decrypted content from memory
  const lockDiary = useCallback((reason?: string) => {
    setDekKey(null);
    setEntries([]);
    setAttachmentsByEntry({});
    setSelectedEntryId(null);
    setEditingEntry(null);
    setSearch('');
    setViewMode('list');
    setNoticeMsg(reason ?? null);
    if (lockTimerRef.current) {
      window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = null;
    }
  }, []);

  // Automatically lock & clear memory when user leaves My Diary tab
  useEffect(() => {
    return () => {
      setDekKey(null);
      setEntries([]);
      setAttachmentsByEntry({});
      if (lockTimerRef.current) {
        window.clearTimeout(lockTimerRef.current);
      }
    };
  }, []);

  // Listen to vault metadata & ciphertext entries
  useEffect(() => {
    const unsubMeta = onSnapshot(
      doc(db, 'users', uid, 'diaryMeta', 'vault'),
      (snap) => {
        setMeta(snap.exists() ? (snap.data() as DiaryVaultMeta) : null);
        setMetaLoaded(true);
      },
      (err) => {
        setMetaLoaded(true);
        setErrorMsg(getFriendlyErrorMessage(err));
      }
    );

    const unsubEntries = onSnapshot(
      query(collection(db, 'users', uid, 'diaryEntries'), where('ownerId', '==', uid), limit(250)),
      (snap) => {
        setEncryptedEntries(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DiaryEntryEncrypted, 'id'>) }))
        );
      },
      (err) => setErrorMsg(getFriendlyErrorMessage(err))
    );

    return () => {
      unsubMeta();
      unsubEntries();
    };
  }, [uid]);

  // Decrypt entries locally whenever unlocked or ciphertext changes
  useEffect(() => {
    if (!dekKey) {
      setEntries([]);
      return;
    }
    let cancelled = false;
    setDecrypting(true);
    (async () => {
      const decrypted: DiaryEntryDecrypted[] = [];
      for (const enc of encryptedEntries) {
        try {
          const payload = await decryptDiaryEntry(dekKey, enc.iv, enc.ciphertext);
          decrypted.push({
            id: enc.id,
            dateKey: enc.dateKey,
            attachmentCount: enc.attachmentCount,
            updatedAtMs: enc.updatedAt?.toMillis?.() ?? 0,
            payload,
          });
        } catch {
          // Skip unreadable record gracefully without crashing vault
        }
      }
      if (!cancelled) {
        decrypted.sort((a, b) => (b.dateKey + b.updatedAtMs).localeCompare(a.dateKey + a.updatedAtMs));
        setEntries(decrypted);
        setDecrypting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dekKey, encryptedEntries]);

  // Configurable inactivity auto-lock timer
  useEffect(() => {
    if (!dekKey || !meta) return;
    const timeoutMs = Math.max(1, meta.autoLockMinutes || 5) * 60 * 1000;

    const resetTimer = () => {
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = window.setTimeout(() => {
        lockDiary('Diary locked automatically after inactivity.');
      }, timeoutMs);
    };

    resetTimer();
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [dekKey, meta, lockDiary]);

  const loadAttachmentsFor = async (entryId: string) => {
    if (!dekKey) return;
    try {
      const encList = await fetchEncryptedAttachmentsForEntry(uid, entryId);
      const decList: DiaryAttachmentDecrypted[] = [];
      for (const enc of encList) {
        try {
          const payload = await decryptDiaryAttachment(dekKey, enc.iv, enc.ciphertext);
          decList.push({ id: enc.id, entryId: enc.entryId, payload });
        } catch {
          // Ignore corrupted attachment gracefully
        }
      }
      setAttachmentsByEntry((prev) => ({ ...prev, [entryId]: decList }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to decrypt photo attachments.');
    }
  };

  const handleOpenEntry = async (entry: DiaryEntryDecrypted) => {
    setSelectedEntryId(entry.id);
    setViewMode('read');
    if (entry.attachmentCount > 0 && !attachmentsByEntry[entry.id]) {
      await loadAttachmentsFor(entry.id);
    }
  };

  const handleEditEntry = async (entry: DiaryEntryDecrypted) => {
    setEditingEntry(entry);
    setViewMode('editor');
    if (entry.attachmentCount > 0 && !attachmentsByEntry[entry.id]) {
      await loadAttachmentsFor(entry.id);
    }
  };

  const handleSaveEntry = async (
    dateKey: string,
    payload: DiaryEntryPayload,
    newAttachments: DiaryAttachmentPayload[]
  ) => {
    if (!dekKey) return;
    setErrorMsg(null);
    if (editingEntry) {
      let count = (attachmentsByEntry[editingEntry.id] ?? []).length || editingEntry.attachmentCount;
      for (const att of newAttachments) {
        await addEncryptedDiaryAttachment(uid, dekKey, editingEntry.id, att, count);
        count += 1;
      }
      await updateEncryptedDiaryEntry(uid, dekKey, editingEntry.id, dateKey, payload, count);
      if (newAttachments.length > 0) await loadAttachmentsFor(editingEntry.id);
      setEditingEntry(null);
      setSelectedEntryId(editingEntry.id);
      setViewMode('read');
    } else {
      const id = await createEncryptedDiaryEntry(uid, dekKey, dateKey, payload, newAttachments);
      setSelectedEntryId(id);
      setViewMode('list');
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    setErrorMsg(null);
    try {
      await deleteEncryptedDiaryEntry(uid, entryId);
      setAttachmentsByEntry((prev) => {
        const next = { ...prev };
        delete next[entryId];
        return next;
      });
      if (selectedEntryId === entryId) {
        setSelectedEntryId(null);
        setViewMode('list');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete entry.');
    }
  };

  const handleDeleteAttachment = async (entryId: string, attachmentId: string) => {
    const current = attachmentsByEntry[entryId] ?? [];
    try {
      await deleteEncryptedDiaryAttachment(uid, entryId, attachmentId, current.length);
      setAttachmentsByEntry((prev) => ({
        ...prev,
        [entryId]: (prev[entryId] ?? []).filter((a) => a.id !== attachmentId),
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete attachment.');
    }
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.payload.title.toLowerCase().includes(q) ||
        e.payload.plainText.toLowerCase().includes(q) ||
        e.dateKey.includes(q)
    );
  }, [entries, search]);

  const selectedEntry = entries.find((e) => e.id === selectedEntryId) ?? null;

  if (!metaLoaded) {
    return (
      <div className="py-16 text-center text-sm text-[var(--ink-muted)] inline-flex items-center justify-center w-full gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Opening vault…
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
            private encrypted notebook
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-medium tracking-tight text-[var(--ink-primary)]">
            My Diary
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            End-to-end client-side encrypted. Never shared with Gemini, My Day, or mood analytics.
          </p>
        </div>

        {dekKey && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingEntry(null);
                setViewMode('editor');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New entry
            </button>
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'settings' ? 'list' : 'settings')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs text-[var(--ink-primary)] cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Vault settings
            </button>
            <button
              type="button"
              onClick={() => lockDiary('Diary locked.')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-subtle)] text-xs font-medium text-[var(--ink-primary)] cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
              Lock
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 text-sm text-[var(--accent-rust)] flex items-start justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="p-0.5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {noticeMsg && (
        <div className="p-3 rounded-lg bg-[var(--accent-olive-soft)] border border-[var(--accent-olive)]/25 text-xs text-[var(--ink-primary)] flex items-center justify-between gap-2">
          <span>{noticeMsg}</span>
          <button type="button" onClick={() => setNoticeMsg(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {!dekKey ? (
        <DiaryVaultScreen
          uid={uid}
          meta={meta}
          onUnlocked={(key) => {
            setErrorMsg(null);
            setNoticeMsg(null);
            setDekKey(key);
          }}
          onError={(m) => setErrorMsg(m)}
        />
      ) : viewMode === 'settings' && meta ? (
        <DiarySettingsPanel
          uid={uid}
          meta={meta}
          onSuccess={(m) => {
            setErrorMsg(null);
            setNoticeMsg(m);
          }}
          onError={(m) => setErrorMsg(m)}
        />
      ) : viewMode === 'editor' ? (
        <DiaryEditor
          todayKey={todayKey}
          timeZone={timeZone}
          editingEntry={editingEntry}
          existingAttachments={editingEntry ? attachmentsByEntry[editingEntry.id] ?? [] : []}
          onSave={handleSaveEntry}
          onDeleteExistingAttachment={
            editingEntry
              ? (attId) => handleDeleteAttachment(editingEntry.id, attId)
              : undefined
          }
          onCancel={() => {
            setEditingEntry(null);
            setViewMode(selectedEntry ? 'read' : 'list');
          }}
          onError={(m) => setErrorMsg(m)}
        />
      ) : viewMode === 'read' && selectedEntry ? (
        <article className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5 border border-[var(--border-beige)]">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
            <div>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="text-xs text-[var(--accent-coffee)] hover:underline mb-2 cursor-pointer"
              >
                ← All diary pages
              </button>
              <h2 className="font-serif-display text-2xl sm:text-3xl font-medium text-[var(--ink-primary)]">
                {selectedEntry.payload.title}
              </h2>
              <p className="text-xs font-mono-data text-[var(--ink-muted)] mt-1">
                {selectedEntry.dateKey}
                {selectedEntry.payload.timeHHMM ? ` · ${selectedEntry.payload.timeHHMM}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleEditEntry(selectedEntry)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-beige)] text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteEntry(selectedEntry.id)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--accent-rust)]/30 text-xs text-[var(--accent-rust)] hover:bg-[var(--accent-rust-soft)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>

          {renderFormattedDiaryText(selectedEntry.payload.plainText)}

          {(attachmentsByEntry[selectedEntry.id]?.length ?? 0) > 0 && (
            <div className="pt-4 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-3">
              {attachmentsByEntry[selectedEntry.id].map((att) => (
                <img
                  key={att.id}
                  src={att.payload.dataUrl}
                  alt="Decrypted diary attachment"
                  className="w-full max-h-80 object-contain rounded-xl border border-[var(--border-beige)] bg-[var(--bg-paper-subtle)]"
                />
              ))}
            </div>
          )}
        </article>
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search decrypted entries locally on your device…"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-sm text-[var(--ink-primary)]"
            />
          </div>

          {decrypting ? (
            <div className="py-12 text-center text-xs text-[var(--ink-muted)] inline-flex items-center justify-center w-full gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Decrypting your pages…
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="notebook-paper-sheet rounded-2xl p-12 text-center space-y-2 border border-[var(--border-beige)]">
              <BookOpen className="w-6 h-6 text-[var(--accent-coffee)] mx-auto" />
              <p className="font-serif-display text-xl text-[var(--ink-primary)]">
                {entries.length === 0 ? 'Your private notebook is quiet' : 'No matching pages'}
              </p>
              <p className="text-xs text-[var(--ink-muted)]">
                {entries.length === 0
                  ? 'Tap "New entry" to write your first encrypted page.'
                  : 'Try clearing your search.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEntries.map((entry) => (
                <article
                  key={entry.id}
                  className="notebook-paper-sheet rounded-xl p-5 flex items-start justify-between gap-3 border border-[var(--border-beige)] hover:bg-[var(--bg-paper-elevated)] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => void handleOpenEntry(entry)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <p className="text-xs font-mono-data text-[var(--ink-muted)]">
                      {entry.dateKey}
                      {entry.payload.timeHHMM ? ` · ${entry.payload.timeHHMM}` : ''}
                      {entry.attachmentCount > 0
                        ? ` · ${entry.attachmentCount} encrypted photo${entry.attachmentCount === 1 ? '' : 's'}`
                        : ''}
                    </p>
                    <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)] mt-0.5 truncate">
                      {entry.payload.title}
                    </h3>
                    <p className="text-xs text-[var(--ink-secondary)] line-clamp-2 mt-1">
                      {entry.payload.plainText}
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleEditEntry(entry)}
                      className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                      aria-label="Edit page"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteEntry(entry.id)}
                      className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--accent-rust-soft)] hover:text-[var(--accent-rust)] cursor-pointer"
                      aria-label="Delete page"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
