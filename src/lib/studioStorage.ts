import type { StudioProject } from '../types/studio';
import type { NavSection, ToolId } from '../types/pdf';

const DB_NAME = 'pdfly_studio_db_v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';

export const APP_RESUME_STATE_KEY = 'pdfly_resume_state_v1';

export interface AppResumeState {
  section: NavSection;
  activeToolId: ToolId | null;
  studioOpen: boolean;
  studioProjectId: string | null;
  readerDocId: string | null;
  updatedAt: number;
}

export function loadAppResumeState(): AppResumeState | null {
  try {
    const raw = localStorage.getItem(APP_RESUME_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppResumeState>;
    const validSections: NavSection[] = ['home', 'tools', 'scan', 'ai', 'files'];
    const section = validSections.includes(parsed.section as NavSection)
      ? (parsed.section as NavSection)
      : 'home';
    return {
      section,
      activeToolId: typeof parsed.activeToolId === 'string' ? (parsed.activeToolId as ToolId) : null,
      studioOpen: Boolean(parsed.studioOpen),
      studioProjectId: typeof parsed.studioProjectId === 'string' ? parsed.studioProjectId : null,
      readerDocId: typeof parsed.readerDocId === 'string' ? parsed.readerDocId : null,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveAppResumeState(partial: Partial<AppResumeState>): void {
  try {
    const current = loadAppResumeState() || {
      section: 'home' as NavSection,
      activeToolId: null,
      studioOpen: false,
      studioProjectId: null,
      readerDocId: null,
      updatedAt: Date.now(),
    };
    const next: AppResumeState = {
      ...current,
      ...partial,
      updatedAt: Date.now(),
    };
    localStorage.setItem(APP_RESUME_STATE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function openStudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open studio storage.'));
  });
}

export async function saveStudioProject(project: StudioProject): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).put({ ...project, updatedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save design project.'));
  });
}

export async function getStudioProject(id: string): Promise<StudioProject | null> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).get(id);
    req.onsuccess = () => resolve((req.result as StudioProject) || null);
    req.onerror = () => reject(req.error || new Error('Failed to load design project.'));
  });
}

export async function listStudioProjects(): Promise<StudioProject[]> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).getAll();
    req.onsuccess = () => {
      const list = ((req.result as StudioProject[]) || []).sort(
        (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
      );
      resolve(list);
    };
    req.onerror = () => reject(req.error || new Error('Failed to list design projects.'));
  });
}

export async function deleteStudioProject(id: string): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete design project.'));
  });
}

export function clearAppResumeState(): void {
  try {
    localStorage.removeItem(APP_RESUME_STATE_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function clearAllStudioProjects(): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to clear design projects.'));
  });
}
