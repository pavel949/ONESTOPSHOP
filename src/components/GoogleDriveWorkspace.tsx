import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  History,
  Image as ImageIcon,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { askConfirm } from './ConfirmDialog';
import { useLanguage } from '../i18n';
import {
  DRIVE_FOLDER_MIME,
  DriveActivitySummary,
  DriveAboutInfo,
  DriveFileItem,
  DriveSection,
  DriveUnauthorizedError,
  GOOGLE_DOC_MIME,
  GOOGLE_SHEET_MIME,
  GOOGLE_SLIDES_MIME,
  clearDriveAccessToken,
  createDriveFolder,
  deleteDriveFileForever,
  downloadDriveFileAsFile,
  getDriveAbout,
  googleDriveSignIn,
  initDriveAuth,
  listDriveActivity,
  listDriveFiles,
  overwriteDriveFile,
  renameDriveFile,
  safeDriveWebUrl,
  setDriveFileTrashed,
  uploadDriveFile,
} from '../services/googleDrive';

function formatBytes(raw?: string): string {
  const bytes = Number(raw);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value >= 10 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}

function formatTimestamp(iso?: string, locale = 'en'): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(ts));
}

function FileTypeIcon({ mimeType }: { mimeType: string }) {
  if (mimeType === DRIVE_FOLDER_MIME) {
    return <Folder className="w-5 h-5 text-brand shrink-0" strokeWidth={1.75} />;
  }
  if (
    mimeType === GOOGLE_SHEET_MIME ||
    mimeType.includes('spreadsheet') ||
    mimeType.includes('csv')
  ) {
    return (
      <FileSpreadsheet
        className="w-5 h-5 text-confirmed shrink-0"
        strokeWidth={1.75}
      />
    );
  }
  if (mimeType.startsWith('image/')) {
    return (
      <ImageIcon className="w-5 h-5 text-ochre shrink-0" strokeWidth={1.75} />
    );
  }
  return <FileText className="w-5 h-5 text-muted shrink-0" strokeWidth={1.75} />;
}

export function GoogleSignInButton({
  onClick,
  disabled,
  label,
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center justify-center gap-3 min-h-11 px-5 py-2.5 rounded-full bg-white text-ink border border-field-line hover:bg-mist active:bg-wash font-medium text-sm shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
    >
      <span className="w-5 h-5 shrink-0 flex items-center justify-center">
        <svg
          version="1.1"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 48 48"
          className="block w-5 h-5"
          aria-hidden="true"
        >
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
          <path fill="none" d="M0 0h48v48H0z" />
        </svg>
      </span>
      <span>{label || 'Sign in with Google'}</span>
      <span className="sr-only">Sign in with Google</span>
    </button>
  );
}

function DriveConnectLanding({
  onSignIn,
  isSigningIn,
  notice,
  compact = false,
}: {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
  compact?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <section
      className={`rounded-card border border-line bg-white ${
        compact ? 'p-5' : 'p-6 sm:p-10'
      } space-y-5 text-ink`}
    >
      <div className="inline-flex items-center gap-2.5 text-brand font-semibold text-sm">
        <HardDrive className="w-5 h-5" strokeWidth={1.75} />
        <span>Google Drive</span>
      </div>
      <div className="space-y-2 max-w-2xl">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink">
          {t(
            'Подключите Google Диск для работы с документами и таблицами',
            'Connect Google Drive for your documents and spreadsheets',
          )}
        </h1>
        <p className="text-sm sm:text-base text-muted leading-relaxed">
          {t(
            'Храните ваучеры бронирований, договоры аренды и покупки, документы для визы, а также загружайте прайс-листы и каталоги объектов напрямую из вашего Google Диска с вашего разрешения.',
            'Browse and organize booking vouchers, lease and purchase agreements, visa paperwork, and import inventory spreadsheets or catalogues directly from your Google Drive with your permission.',
          )}
        </p>
      </div>

      {!compact && (
        <div className="grid gap-3 sm:grid-cols-3 pt-1">
          <div className="rounded-card border border-line bg-mist/50 p-4 space-y-1">
            <div className="font-semibold text-sm text-ink">
              {t('Папки и поиск', 'Folders & search')}
            </div>
            <p className="text-xs text-muted">
              {t(
                'Открывайте личные и общие папки, фото и недавние файлы без переключения вкладок.',
                'Navigate My Drive, shared folders, photos, and recent files in one place.',
              )}
            </p>
          </div>
          <div className="rounded-card border border-line bg-mist/50 p-4 space-y-1">
            <div className="font-semibold text-sm text-ink">
              {t('Загрузка и порядок', 'Upload & organize')}
            </div>
            <p className="text-xs text-muted">
              {t(
                'Создавайте папки под поездки или сделки, загружайте файлы и проверяйте историю изменений.',
                'Create folders for trips or deals, upload files, and review Drive activity.',
              )}
            </p>
          </div>
          <div className="rounded-card border border-line bg-mist/50 p-4 space-y-1">
            <div className="font-semibold text-sm text-ink">
              {t('Импорт прайс-листов', 'Direct sheet import')}
            </div>
            <p className="text-xs text-muted">
              {t(
                'Импортируйте закрытые Google Таблицы, Excel, CSV и PDF в каталог без публичных ссылок.',
                'Import private Google Sheets, Excel, CSV, and PDF files into inventory tools.',
              )}
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="alert"
          className="rounded-card border border-ochre/30 bg-ochre-50 px-4 py-3 text-sm text-ochre"
        >
          {notice}
        </div>
      )}

      <div className="pt-1 flex flex-wrap items-center gap-4">
        <GoogleSignInButton
          onClick={onSignIn}
          disabled={isSigningIn}
          label={
            isSigningIn
              ? t('Подключаем Google Диск…', 'Connecting Google Drive…')
              : t('Войти через Google', 'Sign in with Google')
          }
        />
        <span className="text-xs text-muted">
          {t(
            'Токен доступа хранится только в оперативной памяти текущей вкладки.',
            'Your access token is held only in memory for this browser session.',
          )}
        </span>
      </div>
    </section>
  );
}

function DriveLoadingSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2.5 py-2" aria-busy="true">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-14 rounded-card border border-line bg-mist/60 animate-pulse"
        />
      ))}
    </div>
  );
}

interface BreadcrumbEntry {
  id: string;
  name: string;
}

export default function GoogleDriveWorkspace() {
  const { t, locale } = useLanguage();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [about, setAbout] = useState<DriveAboutInfo | null>(null);
  const [section, setSection] = useState<DriveSection>('my-drive');
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbEntry[]>([
    { id: 'root', name: 'My Drive' },
  ]);
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');

  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(
    undefined,
  );
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyAction, setBusyAction] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [showActivity, setShowActivity] = useState(false);
  const [activities, setActivities] = useState<DriveActivitySummary[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceTarget, setReplaceTarget] = useState<DriveFileItem | null>(null);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1] ?? {
    id: 'root',
    name: 'My Drive',
  };

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, []);

  const handleUnauthorized = useCallback(() => {
    clearDriveAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice(
      t(
        'Сессия Google Диска истекла. Войдите снова, чтобы продолжить работу с файлами.',
        'Your Google Drive session expired. Please sign in again to continue.',
      ),
    );
  }, [t]);

  const loadFiles = useCallback(
    async (
      activeToken: string,
      opts?: { appendPageToken?: string },
    ) => {
      const appending = Boolean(opts?.appendPageToken);
      if (appending) setLoadingMore(true);
      else {
        setLoadingFiles(true);
        setApiError(null);
      }
      try {
        const res = await listDriveFiles(activeToken, {
          section,
          folderId: currentFolder.id,
          search: activeSearch,
          pageToken: opts?.appendPageToken,
          pageSize: 40,
        });
        setFiles((prev) => (appending ? [...prev, ...res.files] : res.files));
        setNextPageToken(res.nextPageToken);
        if (!appending) setSelectedIds([]);
      } catch (err) {
        if (err instanceof DriveUnauthorizedError) {
          handleUnauthorized();
          return;
        }
        setApiError(
          err instanceof Error && err.message
            ? err.message
            : t(
                'Не удалось загрузить список файлов Google Диска.',
                'Could not load files from Google Drive.',
              ),
        );
      } finally {
        setLoadingFiles(false);
        setLoadingMore(false);
      }
    },
    [section, currentFolder.id, activeSearch, handleUnauthorized, t],
  );

  useEffect(() => {
    if (!token || needsAuth) return;
    void loadFiles(token);
  }, [token, needsAuth, loadFiles]);

  useEffect(() => {
    if (!token || needsAuth) return;
    let cancelled = false;
    getDriveAbout(token)
      .then((info) => {
        if (!cancelled) setAbout(info);
      })
      .catch((err) => {
        if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      });
    return () => {
      cancelled = true;
    };
  }, [token, needsAuth, handleUnauthorized]);

  useEffect(() => {
    if (!showActivity || !token || needsAuth) return;
    let cancelled = false;
    setLoadingActivity(true);
    listDriveActivity(
      token,
      section === 'my-drive' ? currentFolder.id : undefined,
    )
      .then((items) => {
        if (!cancelled) setActivities(items);
      })
      .catch((err) => {
        if (err instanceof DriveUnauthorizedError) handleUnauthorized();
        else if (!cancelled) setActivities([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingActivity(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showActivity, token, needsAuth, section, currentFolder.id, handleUnauthorized]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleDriveSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setAuthNotice(
          t(
            'Окно входа было закрыто. Нажмите «Войти через Google», когда будете готовы.',
            'Sign-in window was closed. Click "Sign in with Google" when ready.',
          ),
        );
      } else {
        setAuthNotice(
          t(
            'Не удалось подключить Google Диск. Разрешите всплывающие окна в браузере и попробуйте снова.',
            'Sign-in was blocked or failed. Please allow pop-ups and try again.',
          ),
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const switchSection = (next: DriveSection) => {
    setSection(next);
    setActiveSearch('');
    setSearchInput('');
    if (next === 'my-drive') {
      setBreadcrumbs([{ id: 'root', name: t('Мой диск', 'My Drive') }]);
    }
  };

  const enterFolder = (folder: DriveFileItem) => {
    setSection('my-drive');
    setActiveSearch('');
    setSearchInput('');
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  };

  const jumpBreadcrumb = (index: number) => {
    setSection('my-drive');
    setActiveSearch('');
    setSearchInput('');
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newFolderName.trim() || busyAction) return;
    setBusyAction(true);
    setApiError(null);
    setStatusBanner(null);
    try {
      const parentId = section === 'my-drive' ? currentFolder.id : 'root';
      const created = await createDriveFolder(token, newFolderName, parentId);
      setNewFolderName('');
      setNewFolderOpen(false);
      setStatusBanner(
        t(
          `Папка «${created.name}» создана на Google Диске.`,
          `Created folder "${created.name}" in Google Drive.`,
        ),
      );
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      else
        setApiError(
          err instanceof Error
            ? err.message
            : t('Не удалось создать папку.', 'Could not create folder.'),
        );
    } finally {
      setBusyAction(false);
    }
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!token || !fileList?.length || busyAction) return;
    const picked = Array.from(fileList);
    const parentId = section === 'my-drive' ? currentFolder.id : 'root';

    // Check if any selected file matches an existing file name in this folder
    const existingByName = new Map<string, DriveFileItem>(
      files
        .filter((f) => f.mimeType !== DRIVE_FOLDER_MIME && !f.trashed)
        .map((f): [string, DriveFileItem] => [f.name.toLowerCase(), f]),
    );

    setBusyAction(true);
    setApiError(null);
    setStatusBanner(null);
    try {
      let uploadedCount = 0;
      for (const file of picked) {
        const collision =
          section === 'my-drive'
            ? existingByName.get(file.name.toLowerCase())
            : undefined;
        if (collision) {
          const confirmedOverwrite = await askConfirm(
            t(
              `Файл «${collision.name}» уже есть в этой папке Google Диска. Заменить его содержимое новым файлом?`,
              `"${collision.name}" already exists in this Google Drive folder. Overwrite its contents with the new file?`,
            ),
          );
          if (confirmedOverwrite) {
            await overwriteDriveFile(token, collision.id, file);
            uploadedCount += 1;
            continue;
          }
          continue;
        }
        await uploadDriveFile(token, file, parentId);
        uploadedCount += 1;
      }
      if (uploadedCount > 0) {
        setStatusBanner(
          t(
            `Загружено файлов на Google Диск: ${uploadedCount}.`,
            `Uploaded ${uploadedCount} file(s) to Google Drive.`,
          ),
        );
        await loadFiles(token);
      }
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      else
        setApiError(
          err instanceof Error
            ? err.message
            : t('Не удалось загрузить файл.', 'Could not upload file.'),
        );
    } finally {
      setBusyAction(false);
    }
  };

  const handleReplaceExistingFile = async (file: File | undefined) => {
    const target = replaceTarget;
    setReplaceTarget(null);
    if (!token || !target || !file || busyAction) return;
    const confirmed = await askConfirm(
      t(
        `Обновить и перезаписать содержимое файла «${target.name}» на Google Диске файлом «${file.name}»?`,
        `Update and overwrite the contents of "${target.name}" in Google Drive with "${file.name}"?`,
      ),
    );
    if (!confirmed) return;

    setBusyAction(true);
    setApiError(null);
    setStatusBanner(null);
    try {
      await overwriteDriveFile(token, target.id, file);
      setStatusBanner(
        t(
          `Содержимое файла «${target.name}» обновлено.`,
          `Updated contents of "${target.name}".`,
        ),
      );
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      else
        setApiError(
          err instanceof Error
            ? err.message
            : t('Не удалось обновить файл.', 'Could not update file.'),
        );
    } finally {
      setBusyAction(false);
    }
  };

  const handleRenameSubmit = async (item: DriveFileItem) => {
    if (!token || busyAction) return;
    const nextName = renameDraft.trim();
    if (!nextName || nextName === item.name) {
      setRenamingId(null);
      return;
    }
    const confirmed = await askConfirm(
      t(
        `Переименовать «${item.name}» в «${nextName}» на Google Диске?`,
        `Rename "${item.name}" to "${nextName}" in Google Drive?`,
      ),
    );
    if (!confirmed) return;

    setBusyAction(true);
    setApiError(null);
    setStatusBanner(null);
    try {
      await renameDriveFile(token, item.id, nextName);
      setRenamingId(null);
      setStatusBanner(
        t(
          `Переименовано в «${nextName}».`,
          `Renamed to "${nextName}".`,
        ),
      );
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      else
        setApiError(
          err instanceof Error
            ? err.message
            : t('Не удалось переименовать.', 'Could not rename item.'),
        );
    } finally {
      setBusyAction(false);
    }
  };

  const handleTrashToggle = async (items: DriveFileItem[], trash: boolean) => {
    if (!token || !items.length || busyAction) return;
    const names = items.slice(0, 4).map((f) => `• ${f.name}`).join('\n');
    const more = items.length > 4 ? `\n… +${items.length - 4}` : '';
    const promptText = trash
      ? items.length === 1
        ? t(
            `Переместить «${items[0].name}» в корзину Google Диска?`,
            `Move "${items[0].name}" to Google Drive trash?`,
          )
        : t(
            `Переместить выбранные объекты (${items.length}) в корзину Google Диска?\n${names}${more}`,
            `Move ${items.length} selected items to Google Drive trash?\n${names}${more}`,
          )
      : items.length === 1
        ? t(
            `Восстановить «${items[0].name}» из корзины Google Диска?`,
            `Restore "${items[0].name}" from Google Drive trash?`,
          )
        : t(
            `Восстановить выбранные объекты (${items.length}) из корзины Google Диска?\n${names}${more}`,
            `Restore ${items.length} selected items from Google Drive trash?\n${names}${more}`,
          );

    if (!(await askConfirm(promptText))) return;

    setBusyAction(true);
    setApiError(null);
    setStatusBanner(null);
    try {
      for (const item of items) {
        await setDriveFileTrashed(token, item.id, trash);
      }
      setStatusBanner(
        trash
          ? t(
              `Перемещено в корзину: ${items.length}.`,
              `Moved ${items.length} item(s) to trash.`,
            )
          : t(
              `Восстановлено из корзины: ${items.length}.`,
              `Restored ${items.length} item(s) from trash.`,
            ),
      );
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      else
        setApiError(
          err instanceof Error
            ? err.message
            : t('Операция не выполнена.', 'Operation failed.'),
        );
    } finally {
      setBusyAction(false);
    }
  };

  const handlePermanentDelete = async (items: DriveFileItem[]) => {
    if (!token || !items.length || busyAction) return;
    const names = items.slice(0, 4).map((f) => `• ${f.name}`).join('\n');
    const more = items.length > 4 ? `\n… +${items.length - 4}` : '';
    const confirmed = await askConfirm(
      items.length === 1
        ? t(
            `Удалить «${items[0].name}» из Google Диска навсегда? Это действие нельзя отменить.`,
            `Permanently delete "${items[0].name}" from Google Drive? This action cannot be undone.`,
          )
        : t(
            `Удалить выбранные объекты (${items.length}) из Google Диска навсегда? Это действие нельзя отменить.\n${names}${more}`,
            `Permanently delete ${items.length} items from Google Drive? This action cannot be undone.\n${names}${more}`,
          ),
    );
    if (!confirmed) return;

    setBusyAction(true);
    setApiError(null);
    setStatusBanner(null);
    try {
      for (const item of items) {
        await deleteDriveFileForever(token, item.id);
      }
      setStatusBanner(
        t(
          `Удалено навсегда: ${items.length}.`,
          `Permanently deleted ${items.length} item(s).`,
        ),
      );
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      else
        setApiError(
          err instanceof Error
            ? err.message
            : t('Не удалось удалить файл.', 'Could not delete item.'),
        );
    } finally {
      setBusyAction(false);
    }
  };

  const handleDownload = async (item: DriveFileItem) => {
    if (!token || busyAction) return;
    setBusyAction(true);
    setApiError(null);
    try {
      const downloaded = await downloadDriveFileAsFile(token, item, 'default');
      const objectUrl = URL.createObjectURL(downloaded);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = downloaded.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      else
        setApiError(
          err instanceof Error
            ? err.message
            : t('Не удалось скачать файл.', 'Could not download file.'),
        );
    } finally {
      setBusyAction(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="max-w-5xl mx-auto py-8 space-y-4">
        <DriveLoadingSkeleton rows={4} />
      </div>
    );
  }

  if (needsAuth || !token) {
    return (
      <div className="max-w-4xl mx-auto py-6">
        <DriveConnectLanding
          onSignIn={handleLogin}
          isSigningIn={isLoggingIn}
          notice={authNotice}
        />
      </div>
    );
  }

  const selectedItems = files.filter((f) => selectedIds.includes(f.id));
  const quotaUsage = about?.storageQuota?.usage;
  const quotaLimit = about?.storageQuota?.limit;

  return (
    <div className="max-w-6xl mx-auto py-4 space-y-5 text-ink">
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleUploadFiles(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          void handleReplaceExistingFile(f);
        }}
      />

      {/* Workspace Header */}
      <header className="rounded-card border border-line bg-white p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-2 text-brand font-semibold text-xs">
            <HardDrive className="w-4 h-4" strokeWidth={1.75} />
            <span>Google Drive</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-ink">
            {t('Документы и файлы Google Диска', 'Google Drive Files & Documents')}
          </h1>
          <p className="text-xs text-muted truncate">
            {about?.user?.emailAddress || user?.email || ''}
            {quotaUsage
              ? ` · ${t('Занято', 'Used')} ${formatBytes(quotaUsage)}${
                  quotaLimit ? ` / ${formatBytes(quotaLimit)}` : ''
                }`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction}
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-2 min-h-11 px-4 rounded-ctl bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Upload className="w-4 h-4" strokeWidth={1.75} />
            <span>{t('Загрузить файл', 'Upload file')}</span>
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => setNewFolderOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 min-h-11 px-3.5 rounded-ctl border border-line bg-white hover:bg-mist text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 text-brand" strokeWidth={1.75} />
            <span>{t('Новая папка', 'New folder')}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowActivity((prev) => !prev)}
            aria-pressed={showActivity}
            className={`inline-flex items-center gap-2 min-h-11 px-3.5 rounded-ctl border text-sm font-medium transition-colors cursor-pointer ${
              showActivity
                ? 'border-brand bg-brand/[0.08] text-brand'
                : 'border-line bg-white hover:bg-mist text-ink'
            }`}
          >
            <History className="w-4 h-4" strokeWidth={1.75} />
            <span>{t('Активность', 'Activity')}</span>
          </button>
          <button
            type="button"
            disabled={loadingFiles || busyAction}
            onClick={() => void loadFiles(token)}
            aria-label={t('Обновить список', 'Refresh files')}
            className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-ctl border border-line bg-white hover:bg-mist text-ink transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${loadingFiles ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
            />
          </button>
          <button
            type="button"
            onClick={() => {
              clearDriveAccessToken();
              setToken(null);
              setNeedsAuth(true);
            }}
            className="inline-flex items-center min-h-11 px-3 rounded-ctl border border-line text-xs font-medium text-muted hover:text-ink hover:bg-mist transition-colors cursor-pointer"
          >
            {t('Сменить аккаунт', 'Switch account')}
          </button>
        </div>
      </header>

      {newFolderOpen && (
        <form
          onSubmit={handleCreateFolder}
          className="rounded-card border border-line bg-white p-4 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
        >
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            maxLength={180}
            placeholder={t(
              'Название папки (например, Договоры Пхукет 2027)',
              'Folder name (e.g., Phuket Trip & Contracts)',
            )}
            className="flex-1 min-h-11 rounded-ctl border border-line px-3.5 text-sm"
            autoFocus
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busyAction || !newFolderName.trim()}
              className="min-h-11 px-4 rounded-ctl bg-brand text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {t('Создать', 'Create')}
            </button>
            <button
              type="button"
              onClick={() => {
                setNewFolderOpen(false);
                setNewFolderName('');
              }}
              className="min-h-11 px-3.5 rounded-ctl border border-line text-sm font-medium cursor-pointer"
            >
              {t('Отмена', 'Cancel')}
            </button>
          </div>
        </form>
      )}

      {statusBanner && (
        <div
          role="status"
          className="rounded-card border border-confirmed/30 bg-confirmed-50 px-4 py-3 text-sm text-confirmed flex items-center justify-between gap-3"
        >
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label={t('Закрыть уведомление', 'Dismiss')}
            className="p-1 text-confirmed hover:text-confirmed cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {apiError && (
        <div
          role="alert"
          className="rounded-card border border-danger/30 bg-danger-50 px-4 py-3 text-sm text-danger flex flex-wrap items-center justify-between gap-3"
        >
          <span>{apiError}</span>
          <button
            type="button"
            onClick={() => void loadFiles(token)}
            className="min-h-9 px-3 rounded-ctl border border-danger/30 bg-white text-xs font-semibold text-danger cursor-pointer"
          >
            {t('Повторить', 'Retry')}
          </button>
        </div>
      )}

      {/* Navigation & Search Controls */}
      <div className="rounded-card border border-line bg-white p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <nav
            aria-label={t('Разделы Google Диска', 'Google Drive sections')}
            className="flex flex-wrap gap-1.5"
          >
            {(
              [
                ['my-drive', HardDrive, t('Мой диск', 'My Drive')],
                ['shared', Share2, t('Доступные мне', 'Shared with me')],
                ['recent', Clock, t('Недавние', 'Recent')],
                ['photos', ImageIcon, t('Фото', 'Photos')],
                ['trash', Trash2, t('Корзина', 'Trash')],
              ] as const
            ).map(([key, Icon, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => switchSection(key)}
                aria-current={section === key ? 'page' : undefined}
                className={`inline-flex items-center gap-2 min-h-10 px-3.5 rounded-ctl text-sm font-medium transition-colors cursor-pointer ${
                  section === key
                    ? 'bg-brand text-white'
                    : 'bg-mist/60 text-ink hover:bg-mist'
                }`}
              >
                <Icon className="w-4 h-4" strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActiveSearch(searchInput.trim());
            }}
            className="flex items-center gap-2 w-full lg:w-80"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (!e.target.value.trim() && activeSearch) {
                    setActiveSearch('');
                  }
                }}
                placeholder={t('Поиск по названию файла…', 'Search file names…')}
                className="w-full min-h-10 pl-9 pr-3 rounded-ctl border border-line text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-10 px-3.5 rounded-ctl border border-line bg-mist/60 hover:bg-mist text-sm font-semibold cursor-pointer"
            >
              {t('Найти', 'Find')}
            </button>
          </form>
        </div>

        {/* Folder Breadcrumbs */}
        {section === 'my-drive' && !activeSearch && (
          <div className="flex flex-wrap items-center gap-1 text-xs text-muted border-t border-line pt-3">
            {breadcrumbs.map((crumb, index) => (
              <React.Fragment key={crumb.id}>
                {index > 0 && <span className="px-1">/</span>}
                <button
                  type="button"
                  onClick={() => jumpBreadcrumb(index)}
                  className={`px-2 py-1 rounded-ctl hover:bg-mist cursor-pointer ${
                    index === breadcrumbs.length - 1
                      ? 'font-semibold text-ink'
                      : 'text-muted'
                  }`}
                >
                  {index === 0 ? t('Мой диск', 'My Drive') : crumb.name}
                </button>
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Bulk Action Bar */}
        {selectedItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-ctl bg-mist px-3.5 py-2.5 text-sm">
            <span className="font-semibold">
              {t(
                `Выбрано: ${selectedItems.length}`,
                `Selected: ${selectedItems.length}`,
              )}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {section === 'trash' ? (
                <>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleTrashToggle(selectedItems, false)}
                    className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-ctl border border-line bg-white text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t('Восстановить', 'Restore')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handlePermanentDelete(selectedItems)}
                    className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-ctl bg-danger text-white text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('Удалить навсегда', 'Delete forever')}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleTrashToggle(selectedItems, true)}
                  className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-ctl border border-danger/30 bg-white text-danger text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('В корзину', 'Move to trash')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="min-h-9 px-2.5 text-xs text-muted hover:text-ink cursor-pointer"
              >
                {t('Снять выделение', 'Clear')}
              </button>
            </div>
          </div>
        )}

        {/* File List */}
        {loadingFiles ? (
          <DriveLoadingSkeleton rows={6} />
        ) : files.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Folder className="w-10 h-10 text-muted/60 mx-auto" strokeWidth={1.4} />
            <p className="font-semibold text-sm text-ink">
              {activeSearch
                ? t(
                    'По вашему запросу файлы не найдены.',
                    'No matching files found in Google Drive.',
                  )
                : section === 'trash'
                  ? t('Корзина пуста.', 'Trash is empty.')
                  : t('В этой папке пока нет файлов.', 'This folder is empty.')}
            </p>
            <p className="text-xs text-muted">
              {t(
                'Загрузите документ или создайте новую папку с помощью кнопок выше.',
                'Upload a document or create a folder using the buttons above.',
              )}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {files.map((item) => {
              const isFolder = item.mimeType === DRIVE_FOLDER_MIME;
              const isSelected = selectedIds.includes(item.id);
              const safeUrl = safeDriveWebUrl(item.webViewLink);
              const canDownload =
                !isFolder &&
                (!item.mimeType.startsWith('application/vnd.google-apps.') ||
                  item.mimeType === GOOGLE_SHEET_MIME ||
                  item.mimeType === GOOGLE_DOC_MIME ||
                  item.mimeType === GOOGLE_SLIDES_MIME);
              const canOverwriteBinary =
                !isFolder &&
                !item.trashed &&
                !item.mimeType.startsWith('application/vnd.google-apps.');

              return (
                <div
                  key={item.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      aria-label={item.name}
                      onChange={(e) => {
                        setSelectedIds((prev) =>
                          e.target.checked
                            ? [...prev, item.id]
                            : prev.filter((id) => id !== item.id),
                        );
                      }}
                      className="w-4 h-4 rounded border-line shrink-0"
                    />
                    <FileTypeIcon mimeType={item.mimeType} />

                    {renamingId === item.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSubmit(item);
                        }}
                        className="flex flex-wrap items-center gap-2 flex-1 min-w-0"
                      >
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          maxLength={220}
                          className="flex-1 min-w-44 min-h-9 rounded-ctl border border-line px-2.5 text-sm"
                          autoFocus
                        />
                        <button
                          type="submit"
                          disabled={busyAction}
                          className="min-h-9 px-3 rounded-ctl bg-brand text-white text-xs font-semibold cursor-pointer"
                        >
                          {t('Сохранить', 'Save')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          className="min-h-9 px-2.5 rounded-ctl border border-line text-xs cursor-pointer"
                        >
                          {t('Отмена', 'Cancel')}
                        </button>
                      </form>
                    ) : (
                      <div className="min-w-0 flex-1">
                        {isFolder && section !== 'trash' ? (
                          <button
                            type="button"
                            onClick={() => enterFolder(item)}
                            className="font-semibold text-sm text-left text-ink hover:text-brand truncate block max-w-full cursor-pointer"
                          >
                            {item.name}
                          </button>
                        ) : (
                          <div className="font-medium text-sm text-ink truncate">
                            {item.name}
                          </div>
                        )}
                        <div className="text-xs text-muted flex flex-wrap items-center gap-x-2">
                          <span>{formatTimestamp(item.modifiedTime, locale)}</span>
                          {!isFolder && <span>· {formatBytes(item.size)}</span>}
                          {item.owners?.[0]?.displayName && (
                            <span>· {item.owners[0].displayName}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 pl-7 sm:pl-0 shrink-0">
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 min-h-9 px-2.5 rounded-ctl border border-line hover:bg-mist text-xs font-medium text-ink"
                      >
                        <span>{t('Открыть', 'Open')}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {canDownload && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleDownload(item)}
                        title={t('Скачать или экспортировать', 'Download / export')}
                        className="inline-flex items-center gap-1 min-h-9 px-2.5 rounded-ctl border border-line hover:bg-mist text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">
                          {t('Скачать', 'Download')}
                        </span>
                      </button>
                    )}
                    {canOverwriteBinary && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => {
                          setReplaceTarget(item);
                          replaceInputRef.current?.click();
                        }}
                        title={t('Заменить содержимое файла', 'Replace file content')}
                        className="inline-flex items-center gap-1 min-h-9 px-2.5 rounded-ctl border border-line hover:bg-mist text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span className="hidden xl:inline">
                          {t('Обновить', 'Update')}
                        </span>
                      </button>
                    )}
                    {section !== 'trash' && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => {
                          setRenamingId(item.id);
                          setRenameDraft(item.name);
                        }}
                        aria-label={t('Переименовать', 'Rename')}
                        className="inline-flex items-center justify-center min-h-9 min-w-9 rounded-ctl border border-line hover:bg-mist text-ink cursor-pointer disabled:opacity-50"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {section === 'trash' ? (
                      <>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleTrashToggle([item], false)}
                          className="inline-flex items-center gap-1 min-h-9 px-2.5 rounded-ctl border border-line hover:bg-mist text-xs font-medium cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{t('Восстановить', 'Restore')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handlePermanentDelete([item])}
                          className="inline-flex items-center gap-1 min-h-9 px-2.5 rounded-ctl border border-danger/30 text-danger hover:bg-danger-50 text-xs font-medium cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t('Удалить', 'Delete')}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleTrashToggle([item], true)}
                        aria-label={t('В корзину', 'Move to trash')}
                        className="inline-flex items-center justify-center min-h-9 min-w-9 rounded-ctl border border-line hover:bg-danger-50 text-muted hover:text-danger cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {nextPageToken && !loadingFiles && (
          <div className="pt-2 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadFiles(token, { appendPageToken: nextPageToken })}
              className="min-h-10 px-4 rounded-ctl border border-line bg-white hover:bg-mist text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {loadingMore
                ? t('Загружаем ещё…', 'Loading more…')
                : t('Показать ещё', 'Load more')}
            </button>
          </div>
        )}
      </div>

      {/* Recent Drive Activity Panel */}
      {showActivity && (
        <section className="rounded-card border border-line bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base text-ink">
              {t('Недавняя активность на Google Диске', 'Recent Google Drive Activity')}
            </h2>
            <button
              type="button"
              onClick={() => setShowActivity(false)}
              className="text-xs text-muted hover:text-ink cursor-pointer"
            >
              {t('Скрыть', 'Hide')}
            </button>
          </div>
          {loadingActivity ? (
            <DriveLoadingSkeleton rows={3} />
          ) : activities.length === 0 ? (
            <p className="text-sm text-muted">
              {t(
                'Нет записей о недавних действиях для этой области.',
                'No recent activity recorded for this scope.',
              )}
            </p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {activities.map((act) => (
                <li
                  key={act.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-ink">{act.targetTitle}</span>
                    <span className="text-muted">
                      {' · '}
                      {act.action} ({act.actorName === 'me' ? t('вы', 'you') : t('участник', 'collaborator')})
                    </span>
                  </div>
                  <span className="text-xs text-muted">
                    {formatTimestamp(act.timestamp, locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

/**
 * Modal file picker so operators and suppliers can import spreadsheets, Google Sheets,
 * Google Docs, CSVs, or PDFs directly from their authenticated Google Drive.
 */
export function DriveFilePickerModal({
  open,
  onClose,
  onPickFile,
  filter = 'spreadsheets',
  exportMode = 'spreadsheet',
}: {
  open: boolean;
  onClose: () => void;
  onPickFile: (file: File, driveItem: DriveFileItem) => Promise<void> | void;
  filter?: 'spreadsheets' | 'catalog';
  exportMode?: 'default' | 'spreadsheet' | 'catalog-text';
}) {
  const { t, locale } = useLanguage();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbEntry[]>([
    { id: 'root', name: 'My Drive' },
  ]);
  const [queryText, setQueryText] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1] ?? {
    id: 'root',
    name: 'My Drive',
  };

  useEffect(() => {
    if (!open) return;
    const unsubscribe = initDriveAuth(
      (_user, accessToken) => {
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, [open]);

  const fetchItems = useCallback(
    async (activeToken: string) => {
      setLoading(true);
      setNotice(null);
      try {
        const res = await listDriveFiles(activeToken, {
          section: 'my-drive',
          folderId: currentFolder.id,
          search: appliedQuery,
          mimeFilter: filter,
          pageSize: 35,
        });
        setFiles(res.files);
      } catch (err) {
        if (err instanceof DriveUnauthorizedError) {
          clearDriveAccessToken();
          setToken(null);
          setNeedsAuth(true);
          setNotice(
            t(
              'Сессия Google Диска истекла. Подключите аккаунт повторно.',
              'Google Drive session expired. Please sign in again.',
            ),
          );
        } else {
          setNotice(
            err instanceof Error
              ? err.message
              : t('Не удалось загрузить файлы.', 'Could not load Drive files.'),
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [currentFolder.id, appliedQuery, filter, t],
  );

  useEffect(() => {
    if (!open || !token || needsAuth) return;
    void fetchItems(token);
  }, [open, token, needsAuth, fetchItems]);

  if (!open) return null;

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setNotice(null);
    try {
      const res = await googleDriveSignIn();
      if (res) {
        setToken(res.accessToken);
        setNeedsAuth(false);
      }
    } catch {
      setNotice(
        t(
          'Вход отменён или заблокирован браузером.',
          'Sign-in was cancelled or blocked by the browser.',
        ),
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSelect = async (item: DriveFileItem) => {
    if (!token || downloadingId) return;
    if (item.mimeType === DRIVE_FOLDER_MIME) {
      setAppliedQuery('');
      setQueryText('');
      setBreadcrumbs((prev) => [...prev, { id: item.id, name: item.name }]);
      return;
    }
    setDownloadingId(item.id);
    setNotice(null);
    try {
      const file = await downloadDriveFileAsFile(token, item, exportMode);
      await onPickFile(file, item);
      onClose();
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        clearDriveAccessToken();
        setToken(null);
        setNeedsAuth(true);
      } else {
        setNotice(
          err instanceof Error
            ? err.message
            : t('Не удалось импортировать выбранный файл.', 'Could not import selected file.'),
        );
      }
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[350] flex items-end sm:items-center justify-center bg-ink/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Google Drive"
        className="w-full max-w-2xl max-h-[85dvh] flex flex-col rounded-card bg-white shadow-2xl border border-line overflow-hidden text-ink"
      >
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 font-semibold text-base">
            <HardDrive className="w-5 h-5 text-brand" strokeWidth={1.75} />
            <span>
              {t('Выбрать файл из Google Диска', 'Select file from Google Drive')}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Закрыть', 'Close')}
            className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-ctl hover:bg-mist cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {isCheckingAuth ? (
            <DriveLoadingSkeleton rows={4} />
          ) : needsAuth || !token ? (
            <DriveConnectLanding
              compact
              onSignIn={handleSignIn}
              isSigningIn={isLoggingIn}
              notice={notice}
            />
          ) : (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedQuery(queryText.trim());
                }}
                className="flex gap-2"
              >
                <input
                  type="search"
                  value={queryText}
                  onChange={(e) => {
                    setQueryText(e.target.value);
                    if (!e.target.value.trim() && appliedQuery) {
                      setAppliedQuery('');
                    }
                  }}
                  placeholder={t('Поиск таблиц и документов…', 'Search sheets and files…')}
                  className="flex-1 min-h-10 rounded-ctl border border-line px-3.5 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-10 px-4 rounded-ctl bg-mist hover:bg-line/50 text-sm font-semibold cursor-pointer"
                >
                  {t('Найти', 'Find')}
                </button>
              </form>

              {!appliedQuery && (
                <div className="flex flex-wrap items-center gap-1 text-xs text-muted">
                  {breadcrumbs.map((crumb, idx) => (
                    <React.Fragment key={crumb.id}>
                      {idx > 0 && <span>/</span>}
                      <button
                        type="button"
                        onClick={() =>
                          setBreadcrumbs((prev) => prev.slice(0, idx + 1))
                        }
                        className={`px-2 py-1 rounded-ctl hover:bg-mist cursor-pointer ${
                          idx === breadcrumbs.length - 1
                            ? 'font-semibold text-ink'
                            : ''
                        }`}
                      >
                        {idx === 0 ? t('Мой диск', 'My Drive') : crumb.name}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              )}

              {notice && (
                <div
                  role="alert"
                  className="rounded-ctl border border-danger/30 bg-danger-50 px-3.5 py-2.5 text-xs text-danger"
                >
                  {notice}
                </div>
              )}

              {loading ? (
                <DriveLoadingSkeleton rows={5} />
              ) : files.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">
                  {t(
                    'Подходящие файлы в этой папке не найдены.',
                    'No matching files found in this folder.',
                  )}
                </p>
              ) : (
                <div className="divide-y divide-line border-t border-line">
                  {files.map((item) => {
                    const isFolder = item.mimeType === DRIVE_FOLDER_MIME;
                    const isPicking = downloadingId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={Boolean(downloadingId)}
                        onClick={() => void handleSelect(item)}
                        className="w-full py-3 px-2 flex items-center justify-between gap-3 text-left hover:bg-mist/60 rounded-ctl transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FileTypeIcon mimeType={item.mimeType} />
                          <div className="min-w-0">
                            <div className="font-medium text-sm text-ink truncate">
                              {item.name}
                            </div>
                            <div className="text-xs text-muted">
                              {formatTimestamp(item.modifiedTime, locale)}
                              {!isFolder && item.size
                                ? ` · ${formatBytes(item.size)}`
                                : ''}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-brand shrink-0">
                          {isPicking
                            ? t('Импорт…', 'Importing…')
                            : isFolder
                              ? t('Открыть →', 'Open →')
                              : t('Выбрать', 'Select')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
