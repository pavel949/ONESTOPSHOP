import type { GoogleAuthProvider, User } from 'firebase/auth';
import { firebase, live, type Sdk } from '../firebaseLazy';

/**
 * Google Drive Workspace OAuth scopes configured for this applet.
 * Kept in sync with set_up_oauth provisioning.
 */
export const SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
] as const;

let driveProvider: GoogleAuthProvider | undefined;
function provider({ au }: Sdk): GoogleAuthProvider {
  if (driveProvider) return driveProvider;
  driveProvider = new au.GoogleAuthProvider();
  driveProvider.setCustomParameters({ prompt: 'select_account' });
  for (const scope of SCOPES) driveProvider.addScope(scope);
  return driveProvider;
}

// Access token is cached strictly in memory (never localStorage or sessionStorage).
let isSigningIn = false;
let cachedAccessToken: string | null = null;
const tokenListeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of tokenListeners) {
    listener();
  }
}

export class DriveUnauthorizedError extends Error {
  constructor(message = 'Google Drive authorization expired') {
    super(message);
    this.name = 'DriveUnauthorizedError';
  }
}

export function clearDriveAccessToken(): void {
  if (cachedAccessToken !== null) {
    cachedAccessToken = null;
    notifyListeners();
  }
}

export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
): () => void {
  const evaluate = (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  };

  let currentUser = (): User | null => null;
  const unsubscribeFirebase = live(({ au, auth }) => {
    currentUser = () => auth.currentUser;
    return au.onAuthStateChanged(auth, (user) => {
      evaluate(user);
    });
  });
  const onTokenChange = () => {
    evaluate(currentUser());
  };
  tokenListeners.add(onTokenChange);

  return () => {
    tokenListeners.delete(onTokenChange);
    unsubscribeFirebase();
  };
}

export async function googleDriveSignIn(): Promise<{
  user: User;
  accessToken: string;
} | null> {
  try {
    isSigningIn = true;
    const sdk = await firebase();
    const result = await sdk.au.signInWithPopup(sdk.auth, provider(sdk));
    const credential = sdk.au.GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to obtain Google Drive access token');
    }
    cachedAccessToken = credential.accessToken;
    notifyListeners();
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function getDriveAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
export const GOOGLE_SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
export const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
export const GOOGLE_SLIDES_MIME = 'application/vnd.google-apps.presentation';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  trashed?: boolean;
  shared?: boolean;
  owners?: { displayName?: string; emailAddress?: string }[];
}

export interface DriveAboutInfo {
  user?: {
    displayName?: string;
    emailAddress?: string;
  };
  storageQuota?: {
    limit?: string;
    usage?: string;
    usageInDrive?: string;
    usageInDriveTrash?: string;
  };
}

export interface DriveActivitySummary {
  id: string;
  timestamp: string;
  action: 'edit' | 'create' | 'rename' | 'move' | 'delete' | 'restore' | 'permission' | 'comment' | 'other';
  actorName: string;
  targetTitle: string;
}

export type DriveSection = 'my-drive' | 'shared' | 'recent' | 'photos' | 'trash';

export function safeDriveWebUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (
      parsed.hostname === 'drive.google.com' ||
      parsed.hostname === 'docs.google.com'
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function escapeDriveQueryLiteral(input: string): string {
  return input.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveFetch(
  token: string,
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(url, { ...init, headers });
  if (response.status === 401) {
    clearDriveAccessToken();
    throw new DriveUnauthorizedError();
  }
  if (!response.ok) {
    let detail = '';
    try {
      const errJson = (await response.json()) as {
        error?: { message?: string };
      };
      detail = errJson?.error?.message || '';
    } catch {
      detail = '';
    }
    throw new Error(detail || `Google Drive request failed (${response.status})`);
  }
  return response;
}

export async function getDriveAbout(token: string): Promise<DriveAboutInfo> {
  const res = await driveFetch(
    token,
    'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress),storageQuota(limit,usage,usageInDrive,usageInDriveTrash)',
  );
  return (await res.json()) as DriveAboutInfo;
}

export async function listDriveFiles(
  token: string,
  options: {
    section?: DriveSection;
    folderId?: string;
    search?: string;
    pageToken?: string;
    pageSize?: number;
    mimeFilter?: 'spreadsheets' | 'catalog';
  } = {},
): Promise<{ files: DriveFileItem[]; nextPageToken?: string }> {
  const section = options.section ?? 'my-drive';
  const clauses: string[] = [];
  let spaces = 'drive';
  let orderBy = 'folder,modifiedTime desc,name';

  if (section === 'trash') {
    clauses.push('trashed = true');
    orderBy = 'modifiedTime desc,name';
  } else {
    clauses.push('trashed = false');
    if (section === 'photos') {
      clauses.push("mimeType contains 'image/'");
      orderBy = 'modifiedTime desc';
    } else if (options.search?.trim()) {
      const safe = escapeDriveQueryLiteral(options.search.trim().slice(0, 120));
      clauses.push(`name contains '${safe}'`);
      orderBy = 'folder,modifiedTime desc';
    } else if (section === 'shared') {
      clauses.push('sharedWithMe = true');
      orderBy = 'modifiedTime desc';
    } else if (section === 'recent') {
      clauses.push(`mimeType != '${DRIVE_FOLDER_MIME}'`);
      orderBy = 'recency desc';
    } else {
      const parent = escapeDriveQueryLiteral(options.folderId || 'root');
      clauses.push(`'${parent}' in parents`);
    }
  }

  if (options.mimeFilter === 'spreadsheets') {
    clauses.push(
      `(mimeType = '${DRIVE_FOLDER_MIME}' or mimeType = '${GOOGLE_SHEET_MIME}' or mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType = 'text/csv' or mimeType = 'text/tab-separated-values' or mimeType = 'text/plain')`,
    );
  } else if (options.mimeFilter === 'catalog') {
    clauses.push(
      `(mimeType = '${DRIVE_FOLDER_MIME}' or mimeType = '${GOOGLE_SHEET_MIME}' or mimeType = '${GOOGLE_DOC_MIME}' or mimeType = 'application/pdf' or mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType = 'text/csv' or mimeType = 'text/tab-separated-values' or mimeType = 'text/plain')`,
    );
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    spaces,
    pageSize: String(options.pageSize ?? 40),
    orderBy,
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    fields:
      'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,trashed,shared,owners(displayName,emailAddress))',
  });
  if (options.pageToken) {
    params.set('pageToken', options.pageToken);
  }

  const res = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
  );
  const data = (await res.json()) as {
    files?: DriveFileItem[];
    nextPageToken?: string;
  };
  return {
    files: data.files ?? [],
    nextPageToken: data.nextPageToken,
  };
}

export async function listDriveActivity(
  token: string,
  folderId?: string,
): Promise<DriveActivitySummary[]> {
  const body: Record<string, unknown> = { pageSize: 12 };
  if (folderId && folderId !== 'root') {
    body.ancestorName = `items/${folderId}`;
  }
  const res = await driveFetch(
    token,
    'https://driveactivity.googleapis.com/v2/activity:query',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  const data = (await res.json()) as {
    activities?: Array<{
      timestamp?: string;
      timeRange?: { endTime?: string };
      primaryActionDetail?: Record<string, unknown>;
      actors?: Array<{
        user?: { knownUser?: { isCurrentUser?: boolean; personName?: string } };
      }>;
      targets?: Array<{
        driveItem?: { title?: string; name?: string };
      }>;
    }>;
  };

  return (data.activities ?? []).map((act, idx) => {
    const detail = act.primaryActionDetail ?? {};
    let action: DriveActivitySummary['action'] = 'other';
    if ('create' in detail) action = 'create';
    else if ('edit' in detail) action = 'edit';
    else if ('rename' in detail) action = 'rename';
    else if ('move' in detail) action = 'move';
    else if ('delete' in detail) action = 'delete';
    else if ('restore' in detail) action = 'restore';
    else if ('permissionChange' in detail) action = 'permission';
    else if ('comment' in detail) action = 'comment';

    const isMe = act.actors?.[0]?.user?.knownUser?.isCurrentUser;
    const actorName = isMe ? 'me' : 'collaborator';
    const targetTitle = act.targets?.[0]?.driveItem?.title || 'Drive item';
    const timestamp = act.timestamp || act.timeRange?.endTime || '';
    return {
      id: `${timestamp || 'act'}_${idx}`,
      timestamp,
      action,
      actorName,
      targetTitle,
    };
  });
}

export async function createDriveFolder(
  token: string,
  name: string,
  parentId = 'root',
): Promise<DriveFileItem> {
  const trimmed = name.trim().slice(0, 180);
  if (!trimmed) throw new Error('Folder name is required');
  const res = await driveFetch(
    token,
    'https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name,mimeType,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: trimmed,
        mimeType: DRIVE_FOLDER_MIME,
        parents: [parentId],
      }),
    },
  );
  return (await res.json()) as DriveFileItem;
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  file: File,
): { body: Blob; contentType: string } {
  const boundary = `oss_drive_${crypto.randomUUID().replace(/-/g, '')}`;
  const metaPart =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    `\r\n--${boundary}\r\n` +
    `Content-Type: ${file.type || 'application/octet-stream'}\r\n\r\n`;
  const closePart = `\r\n--${boundary}--`;
  const body = new Blob([metaPart, file, closePart], {
    type: `multipart/related; boundary=${boundary}`,
  });
  return {
    body,
    contentType: `multipart/related; boundary=${boundary}`,
  };
}

export async function uploadDriveFile(
  token: string,
  file: File,
  parentId = 'root',
): Promise<DriveFileItem> {
  const { body, contentType } = buildMultipartBody(
    {
      name: file.name.slice(0, 220),
      parents: [parentId],
    },
    file,
  );
  const res = await driveFetch(
    token,
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body,
    },
  );
  return (await res.json()) as DriveFileItem;
}

export async function overwriteDriveFile(
  token: string,
  fileId: string,
  file: File,
): Promise<DriveFileItem> {
  const { body, contentType } = buildMultipartBody(
    { name: file.name.slice(0, 220) },
    file,
  );
  const res = await driveFetch(
    token,
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': contentType },
      body,
    },
  );
  return (await res.json()) as DriveFileItem;
}

export async function renameDriveFile(
  token: string,
  fileId: string,
  newName: string,
): Promise<DriveFileItem> {
  const trimmed = newName.trim().slice(0, 220);
  if (!trimmed) throw new Error('File name is required');
  const res = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink,trashed`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: trimmed }),
    },
  );
  return (await res.json()) as DriveFileItem;
}

export async function setDriveFileTrashed(
  token: string,
  fileId: string,
  trashed: boolean,
): Promise<void> {
  await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed }),
    },
  );
}

export async function deleteDriveFileForever(
  token: string,
  fileId: string,
): Promise<void> {
  await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    {
      method: 'DELETE',
    },
  );
}

export async function downloadDriveFileAsFile(
  token: string,
  item: DriveFileItem,
  mode: 'default' | 'spreadsheet' | 'catalog-text' = 'default',
): Promise<File> {
  const safeBase = item.name.replace(/[\\/:*?"<>|]+/g, '_') || 'drive-file';

  if (item.mimeType === GOOGLE_SHEET_MIME) {
    const exportMime =
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const res = await driveFetch(
      token,
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.id)}/export?mimeType=${encodeURIComponent(exportMime)}`,
    );
    const blob = await res.blob();
    const fileName = /\.xlsx$/i.test(safeBase) ? safeBase : `${safeBase}.xlsx`;
    return new File([blob], fileName, { type: exportMime });
  }

  if (item.mimeType === GOOGLE_DOC_MIME) {
    const asText = mode === 'catalog-text';
    const exportMime = asText ? 'text/plain' : 'application/pdf';
    const ext = asText ? '.txt' : '.pdf';
    const res = await driveFetch(
      token,
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.id)}/export?mimeType=${encodeURIComponent(exportMime)}`,
    );
    const blob = await res.blob();
    const fileName = safeBase.toLowerCase().endsWith(ext)
      ? safeBase
      : `${safeBase}${ext}`;
    return new File([blob], fileName, { type: exportMime });
  }

  if (item.mimeType === GOOGLE_SLIDES_MIME) {
    const exportMime = 'application/pdf';
    const res = await driveFetch(
      token,
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.id)}/export?mimeType=${encodeURIComponent(exportMime)}`,
    );
    const blob = await res.blob();
    const fileName = /\.pdf$/i.test(safeBase) ? safeBase : `${safeBase}.pdf`;
    return new File([blob], fileName, { type: exportMime });
  }

  if (item.mimeType.startsWith('application/vnd.google-apps.')) {
    throw new Error('This Google Workspace item cannot be downloaded directly');
  }

  const res = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.id)}?alt=media&supportsAllDrives=true`,
  );
  const blob = await res.blob();
  return new File([blob], safeBase, {
    type: item.mimeType || blob.type || 'application/octet-stream',
  });
}
