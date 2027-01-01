import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Bold, Italic, List, Loader2, Paperclip, Quote, Trash2, X } from 'lucide-react';
import { compressImageForStorage } from '../../lib/imageUtils';
import { getLocalTimeHHMM } from '../../types/medications';
import {
  DIARY_WRITING_PROMPTS,
  type DiaryAttachmentDecrypted,
  type DiaryAttachmentPayload,
  type DiaryEntryDecrypted,
  type DiaryEntryPayload,
} from '../../types/diary';

interface DiaryEditorProps {
  todayKey: string;
  timeZone?: string;
  editingEntry: DiaryEntryDecrypted | null;
  existingAttachments: DiaryAttachmentDecrypted[];
  onSave: (
    dateKey: string,
    payload: DiaryEntryPayload,
    newAttachments: DiaryAttachmentPayload[]
  ) => Promise<void>;
  onDeleteExistingAttachment?: (attachmentId: string) => Promise<void>;
  onCancel: () => void;
  onError: (msg: string) => void;
}

/**
 * Renders lightweight Markdown formatting (**bold**, *italic*, - bullets, > quotes)
 * into safe React elements — never uses dangerouslySetInnerHTML.
 */
export function renderFormattedDiaryText(text: string): ReactNode {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 text-[15px] leading-relaxed text-[var(--ink-primary)]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-2" />;
        const isQuote = trimmed.startsWith('> ');
        const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('• ');
        const content = isQuote ? trimmed.slice(2) : isBullet ? trimmed.slice(2) : line;

        const parts = content.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((seg, j) => {
          if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
            return <strong key={j}>{seg.slice(2, -2)}</strong>;
          }
          if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
            return <em key={j}>{seg.slice(1, -1)}</em>;
          }
          return <span key={j}>{seg}</span>;
        });

        if (isQuote) {
          return (
            <blockquote
              key={i}
              className="pl-3.5 border-l-2 border-[var(--accent-coffee)] italic text-[var(--ink-secondary)]"
            >
              {parts}
            </blockquote>
          );
        }
        if (isBullet) {
          return (
            <div key={i} className="flex items-start gap-2 pl-2">
              <span className="text-[var(--accent-coffee)] mt-1">•</span>
              <span>{parts}</span>
            </div>
          );
        }
        return <p key={i}>{parts}</p>;
      })}
    </div>
  );
}

export function DiaryEditor({
  todayKey,
  timeZone,
  editingEntry,
  existingAttachments,
  onSave,
  onDeleteExistingAttachment,
  onCancel,
  onError,
}: DiaryEditorProps) {
  const [dateKey, setDateKey] = useState(editingEntry?.dateKey || todayKey);
  const [title, setTitle] = useState(editingEntry?.payload.title || '');
  const [body, setBody] = useState(editingEntry?.payload.plainText || '');
  const [promptUsed, setPromptUsed] = useState(editingEntry?.payload.promptUsed || '');
  const [newAttachments, setNewAttachments] = useState<DiaryAttachmentPayload[]>([]);
  const [saving, setSaving] = useState(false);

  const totalAttachments = existingAttachments.length + newAttachments.length;

  const insertFormatting = (prefix: string, suffix = '') => {
    setBody((prev) => `${prev}${prev.endsWith('\n') || !prev ? '' : ' '}${prefix}${suffix}`);
  };

  const handleAttachmentSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (totalAttachments >= 6) {
      onError('You can attach up to 6 encrypted photographs per diary entry.');
      return;
    }
    try {
      const compressed = await compressImageForStorage(file, 960);
      setNewAttachments((prev) => [
        ...prev,
        { mimeType: compressed.mimeType, dataUrl: compressed.dataUrl, caption: '' },
      ]);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to prepare photograph.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) {
      onError('Write a few words or a title before saving.');
      return;
    }
    setSaving(true);
    try {
      await onSave(
        dateKey,
        {
          title: title.trim() || 'Untitled page',
          bodyHtml: '', // Formatting uses safe plain-text Markdown tokens — never raw HTML
          plainText: body,
          promptUsed,
          timeHHMM: editingEntry?.payload.timeHHMM || getLocalTimeHHMM(new Date(), timeZone),
        },
        newAttachments
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to encrypt and save entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5 border border-[var(--border-beige)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-3">
          <input
            type="date"
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs font-mono-data text-[var(--ink-primary)]"
          />
          <span className="text-xs text-[var(--ink-muted)]">
            Encrypted locally before saving
          </span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1.5 rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
          aria-label="Close editor"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Optional writing prompts */}
      <div className="space-y-1.5">
        <p className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          Optional writing prompts
        </p>
        <div className="flex flex-wrap gap-1.5">
          {DIARY_WRITING_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setPromptUsed(p);
                if (!body.trim()) setBody(`${p}\n\n`);
              }}
              className={`px-2.5 py-1 rounded-md text-xs border cursor-pointer transition-colors ${
                promptUsed === p
                  ? 'bg-[var(--accent-coffee-soft)] border-[var(--accent-coffee)] text-[var(--ink-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <input
        type="text"
        maxLength={160}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Page title (optional)…"
        className="w-full bg-transparent border-b border-[var(--border-subtle)] pb-2 font-serif-display text-2xl text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/60 focus:outline-none focus:border-[var(--accent-coffee)]"
      />

      {/* Lightweight formatting bar */}
      <div className="flex flex-wrap items-center gap-1 pb-1">
        <button
          type="button"
          title="Bold"
          onClick={() => insertFormatting('**bold**')}
          className="p-1.5 rounded hover:bg-[var(--bg-paper-subtle)] text-[var(--ink-secondary)] cursor-pointer"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Italic"
          onClick={() => insertFormatting('*italic*')}
          className="p-1.5 rounded hover:bg-[var(--bg-paper-subtle)] text-[var(--ink-secondary)] cursor-pointer"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Bullet point"
          onClick={() => insertFormatting('\n- ')}
          className="p-1.5 rounded hover:bg-[var(--bg-paper-subtle)] text-[var(--ink-secondary)] cursor-pointer"
        >
          <List className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Quote"
          onClick={() => insertFormatting('\n> ')}
          className="p-1.5 rounded hover:bg-[var(--bg-paper-subtle)] text-[var(--ink-secondary)] cursor-pointer"
        >
          <Quote className="w-3.5 h-3.5" />
        </button>
        <span className="h-4 w-px bg-[var(--border-subtle)] mx-1" />
        <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer">
          <Paperclip className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
          Attach encrypted photo ({totalAttachments}/6)
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => void handleAttachmentSelect(e)}
          />
        </label>
      </div>

      <textarea
        rows={10}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Begin writing quietly here…"
        className="w-full p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper-elevated)] text-[15px] leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/60"
      />

      {/* Attached photos preview */}
      {(existingAttachments.length > 0 || newAttachments.length > 0) && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {existingAttachments.map((att) => (
            <div key={att.id} className="relative rounded-lg overflow-hidden border border-[var(--border-beige)]">
              <img src={att.payload.dataUrl} alt="Encrypted attachment" className="w-full h-32 object-cover" />
              {onDeleteExistingAttachment && (
                <button
                  type="button"
                  onClick={() => void onDeleteExistingAttachment(att.id)}
                  className="absolute top-1 right-1 p-1 rounded-full bg-black/65 text-white hover:bg-black/85 cursor-pointer"
                  aria-label="Remove attachment"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
          {newAttachments.map((att, idx) => (
            <div key={`new_${idx}`} className="relative rounded-lg overflow-hidden border border-[var(--accent-olive)]">
              <img src={att.dataUrl} alt="New attachment to encrypt" className="w-full h-32 object-cover" />
              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white">
                Pending encrypt
              </span>
              <button
                type="button"
                onClick={() => setNewAttachments((prev) => prev.filter((_, i) => i !== idx))}
                className="absolute top-1 right-1 p-1 rounded-full bg-black/65 text-white hover:bg-black/85 cursor-pointer"
                aria-label="Remove pending attachment"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-lg border border-[var(--border-beige)] text-xs text-[var(--ink-secondary)] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 cursor-pointer"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {saving ? 'Encrypting & saving…' : editingEntry ? 'Save encrypted changes' : 'Seal & save page'}
        </button>
      </div>
    </form>
  );
}
