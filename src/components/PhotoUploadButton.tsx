import React, { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { useLanguage } from '../i18n';
import { uploadFile, validateUpload } from '../services/uploads';

interface Props {
  /** Groups the files in Storage, e.g. the listing id. */
  scope: string;
  /** Called once per uploaded photo with its public URL. */
  onUploaded: (url: string) => void;
  remaining?: number;
  compact?: boolean;
}

/** Uploads one or more listing photos to Storage and hands back their URLs. */
export default function PhotoUploadButton({ scope, onUploaded, remaining = 10, compact }: Props) {
  const { t, lang } = useLanguage();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files).slice(0, Math.max(0, remaining));
    for (let i = 0; i < list.length; i++) {
      const problem = validateUpload('listing', list[i], lang === 'ru');
      if (problem) {
        setError(`${list[i].name}: ${problem}`);
        continue;
      }
      try {
        const done = await uploadFile('listing', scope, list[i], (pct) => setProgress(`${i + 1}/${list.length} · ${pct}%`));
        onUploaded(done.downloadUrl);
      } catch {
        setError(t('Не удалось загрузить фото. Попробуйте ещё раз.', 'Photo upload failed. Please try again.'));
      }
    }
    setProgress(null);
    if (input.current) input.current.value = '';
  };

  return (
    <div className="space-y-1">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
      <button
        type="button"
        disabled={progress !== null || remaining <= 0}
        onClick={() => input.current?.click()}
        className={`inline-flex items-center gap-1.5 ${compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-sm'} bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50`}
      >
        <ImagePlus className="w-4 h-4" strokeWidth={1.75} />
        {progress ? `${t('Загрузка', 'Uploading')} ${progress}` : t('Загрузить фото', 'Upload photos')}
      </button>
      {error && <p className="text-xs text-[#B4442C]">{error}</p>}
    </div>
  );
}
