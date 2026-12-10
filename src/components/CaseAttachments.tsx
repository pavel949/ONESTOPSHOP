import React, { useRef, useState } from 'react';
import { Paperclip, FileText } from 'lucide-react';
import { useLanguage } from '../i18n';
import { uploadFile, validateUpload } from '../services/uploads';

export type CaseAttachment = { name: string; url: string };

/** Renders the files attached to one case message. */
export function MessageAttachments({ items }: { items?: CaseAttachment[] }) {
  if (!items?.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((a) => (
        <a
          key={a.url}
          href={a.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-[#14171A]/[0.1] text-[11px] font-medium text-[#0F4C4C] hover:border-[#0F4C4C]/40 max-w-[220px]"
        >
          <FileText className="w-3 h-3 shrink-0" />
          <span className="truncate">{a.name}</span>
        </a>
      ))}
    </div>
  );
}

/** Paperclip: uploads a document or photo and sends it into the case as a message. */
export function AttachToCaseButton({
  enquiryId,
  onSend,
}: {
  enquiryId: string;
  onSend: (text: string, attachments: CaseAttachment[]) => Promise<void>;
}) {
  const { t, lang } = useLanguage();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file?: File) => {
    if (!file) return;
    const problem = validateUpload('attachment', file, lang === 'ru');
    setError(problem);
    if (problem) return;
    setBusy(0);
    try {
      const done = await uploadFile('attachment', enquiryId, file, setBusy);
      await onSend(`📎 ${done.name}`, [{ name: done.name, url: done.downloadUrl }]);
    } catch {
      setError(t('Не удалось отправить файл.', 'Could not send the file.'));
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <span className="inline-flex flex-col">
      <input
        ref={input}
        type="file"
        accept=".pdf,image/jpeg,image/png,image/webp,image/heic"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={busy !== null}
        onClick={() => input.current?.click()}
        title={t('Прикрепить файл', 'Attach a file')}
        aria-label={t('Прикрепить файл', 'Attach a file')}
        className="px-2.5 py-1.5 bg-white border border-[#14171A]/[0.14] hover:border-[#0F4C4C]/40 rounded-lg text-[#14171A] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 text-xs"
      >
        <Paperclip className="w-3.5 h-3.5" />
        {busy !== null && <span className="tabular-nums">{busy}%</span>}
      </button>
      {error && <span className="text-[11px] text-[#B4442C] mt-1">{error}</span>}
    </span>
  );
}
