import type { ChatMessage, PdfDocumentRecord, PdfFolder } from '../types/pdf';

const DB_NAME = 'pdfly_workspace_v1';
const DB_VERSION = 1;

const STORE_DOCS = 'documents';
const STORE_BLOBS = 'blobs';
const STORE_FOLDERS = 'folders';
const STORE_CHATS = 'chats';
const STORE_META = 'meta';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error || new Error('Failed to open local IndexedDB storage.'));
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DOCS)) {
        db.createObjectStore(STORE_DOCS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        db.createObjectStore(STORE_FOLDERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CHATS)) {
        db.createObjectStore(STORE_CHATS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
  });
  return dbPromise;
}

function txPromise<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error(`IndexedDB error on ${storeName}`));
      })
  );
}

export async function getAllDocuments(): Promise<PdfDocumentRecord[]> {
  const rows = await txPromise<PdfDocumentRecord[]>(STORE_DOCS, 'readonly', (s) => s.getAll());
  return (rows || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function saveDocumentRecord(doc: PdfDocumentRecord): Promise<void> {
  await txPromise(STORE_DOCS, 'readwrite', (s) => s.put(doc));
}

export async function getDocumentBlob(id: string): Promise<Uint8Array | null> {
  const row = await txPromise<{ id: string; bytes: ArrayBuffer } | undefined>(
    STORE_BLOBS,
    'readonly',
    (s) => s.get(id)
  );
  if (!row || !row.bytes) return null;
  return new Uint8Array(row.bytes.slice(0));
}

export async function saveDocumentBlob(id: string, bytes: Uint8Array): Promise<void> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  await txPromise(STORE_BLOBS, 'readwrite', (s) => s.put({ id, bytes: copy.buffer }));
}

export async function deleteDocumentHard(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_DOCS, STORE_BLOBS, STORE_CHATS], 'readwrite');
    tx.objectStore(STORE_DOCS).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.objectStore(STORE_CHATS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllFolders(): Promise<PdfFolder[]> {
  const rows = await txPromise<PdfFolder[]>(STORE_FOLDERS, 'readonly', (s) => s.getAll());
  return (rows || []).sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveFolder(folder: PdfFolder): Promise<void> {
  await txPromise(STORE_FOLDERS, 'readwrite', (s) => s.put(folder));
}

export async function deleteFolder(id: string): Promise<void> {
  await txPromise(STORE_FOLDERS, 'readwrite', (s) => s.delete(id));
}

export async function getChatHistory(docId: string): Promise<ChatMessage[]> {
  const row = await txPromise<{ id: string; messages: ChatMessage[] } | undefined>(
    STORE_CHATS,
    'readonly',
    (s) => s.get(docId)
  );
  return row?.messages || [];
}

export async function saveChatHistory(docId: string, messages: ChatMessage[]): Promise<void> {
  await txPromise(STORE_CHATS, 'readwrite', (s) => s.put({ id: docId, messages }));
}

export async function getMetaFlag(key: string): Promise<string | null> {
  const row = await txPromise<{ key: string; value: string } | undefined>(
    STORE_META,
    'readonly',
    (s) => s.get(key)
  );
  return row?.value ?? null;
}

export async function setMetaFlag(key: string, value: string): Promise<void> {
  await txPromise(STORE_META, 'readwrite', (s) => s.put({ key, value }));
}

export async function getAllChatThreads(): Promise<Array<{ id: string; messages: ChatMessage[] }>> {
  const rows = await txPromise<Array<{ id: string; messages: ChatMessage[] }>>(
    STORE_CHATS,
    'readonly',
    (s) => s.getAll()
  );
  return rows || [];
}

export async function clearAllLocalWorkspaceData(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [STORE_DOCS, STORE_BLOBS, STORE_FOLDERS, STORE_CHATS, STORE_META],
      'readwrite'
    );
    tx.objectStore(STORE_DOCS).clear();
    tx.objectStore(STORE_BLOBS).clear();
    tx.objectStore(STORE_FOLDERS).clear();
    tx.objectStore(STORE_CHATS).clear();
    tx.objectStore(STORE_META).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to clear local workspace data.'));
  });
}

export async function estimateStorageUsage(docs: PdfDocumentRecord[]): Promise<{
  usedBytes: number;
  quotaBytes: number;
}> {
  const localSum = docs.reduce((acc, d) => acc + (d.hasBlob !== false ? d.sizeBytes || 0 : 0), 0);
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: Math.max(localSum, est.usage || 0),
        quotaBytes: est.quota || 500 * 1024 * 1024,
      };
    }
  } catch {
    // Fallback to document sum
  }
  return { usedBytes: localSum, quotaBytes: 500 * 1024 * 1024 };
}

export async function isStoragePersisted(): Promise<boolean> {
  try {
    if (navigator.storage && navigator.storage.persisted) {
      return await navigator.storage.persisted();
    }
  } catch {
    // ignore
  }
  return false;
}

export async function requestPersistentStorage(): Promise<{ granted: boolean; supported: boolean }> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      const granted = await navigator.storage.persist();
      return { granted, supported: true };
    }
  } catch {
    // ignore
  }
  return { granted: false, supported: false };
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatRelativeDate(ts: number | null): string {
  if (!ts) return '—';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(ts).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}
