import { getStorage, ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { app, auth } from '../firebase';

/**
 * One upload path for the whole app. Files live under the uploader's uid
 * (storage.rules enforces this); others reach them only through the tokenized
 * download URL we store in Firestore next to the record that references them.
 */

export type UploadKind = 'kyc' | 'attachment' | 'listing';

const LIMITS: Record<UploadKind, { maxBytes: number; types: RegExp }> = {
  kyc: { maxBytes: 15 * 1024 * 1024, types: /^(application\/pdf|image\/(jpeg|png|webp|heic))$/ },
  attachment: { maxBytes: 15 * 1024 * 1024, types: /^(application\/pdf|image\/(jpeg|png|webp|heic))$/ },
  listing: { maxBytes: 10 * 1024 * 1024, types: /^image\/(jpeg|png|webp)$/ },
};

export interface UploadedFile {
  storagePath: string;
  downloadUrl: string;
  name: string;
  contentType: string;
  sizeLabel: string;
}

export class UploadRejectedError extends Error {}

export function formatSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

export function validateUpload(kind: UploadKind, file: File, isRu: boolean): string | null {
  const limit = LIMITS[kind];
  if (!limit.types.test(file.type)) {
    return kind === 'listing'
      ? isRu ? 'Нужно изображение JPG, PNG или WebP.' : 'Please choose a JPG, PNG or WebP image.'
      : isRu ? 'Поддерживаются PDF, JPG, PNG, WebP.' : 'Supported: PDF, JPG, PNG, WebP.';
  }
  if (file.size === 0) return isRu ? 'Файл пуст.' : 'The file is empty.';
  if (file.size >= limit.maxBytes) {
    const mb = Math.round(limit.maxBytes / 1024 / 1024);
    return isRu ? `Файл должен быть меньше ${mb} МБ.` : `File must be smaller than ${mb} MB.`;
  }
  return null;
}

function safeName(name: string): string {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot).toLowerCase().replace(/[^.a-z0-9]/g, '') : '';
  const stem = (dot > 0 ? name.slice(0, dot) : name).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'file';
  return `${Date.now()}_${stem}${ext}`;
}

/** `scope` groups files: a KYC doc id, an enquiry id or a listing id. */
export async function uploadFile(
  kind: UploadKind,
  scope: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<UploadedFile> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new UploadRejectedError('Sign-in required');
  const problem = validateUpload(kind, file, false);
  if (problem) throw new UploadRejectedError(problem);

  const folder = kind === 'listing' ? `listings/${uid}` : `users/${uid}/${kind === 'kyc' ? 'kyc' : 'attachments'}`;
  const cleanScope = scope.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'misc';
  const storagePath = `${folder}/${cleanScope}/${safeName(file.name)}`;
  const task = uploadBytesResumable(ref(getStorage(app), storagePath), file, { contentType: file.type });

  await new Promise<void>((resolve, reject) => {
    task.on(
      'state_changed',
      (s) => onProgress?.(Math.round((s.bytesTransferred / Math.max(1, s.totalBytes)) * 100)),
      reject,
      () => resolve()
    );
  });
  return {
    storagePath,
    downloadUrl: await getDownloadURL(task.snapshot.ref),
    name: file.name.slice(0, 160),
    contentType: file.type,
    sizeLabel: formatSize(file.size),
  };
}
