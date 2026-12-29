import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  collection,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { PdfDocumentRecord, PdfFolder } from '../types/pdf';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  if (rawMessage.toLowerCase().includes('permission')) {
    throw new Error('Cloud sync permission denied. Your files remain safely saved on this device.');
  }
  throw new Error(rawMessage || 'Cloud sync failed.');
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function isInsideIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function signInWithGoogleAccount(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    if (user && user.emailVerified) {
      syncUserProfile(user, document.documentElement.classList.contains('dark') ? 'dark' : 'light').catch((e) => {
        console.warn('Profile sync skipped after sign-in:', e);
      });
    }
    return user;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    const popupBlocked =
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      msg.includes('popup-blocked');
    // On standalone mobile/desktop tabs where popups are blocked, redirect works smoothly.
    if (popupBlocked && !isInsideIframe()) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function completeGoogleRedirectSignIn(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    const user = result?.user ?? null;
    if (user && user.emailVerified) {
      syncUserProfile(user, document.documentElement.classList.contains('dark') ? 'dark' : 'light').catch((e) => {
        console.warn('Profile sync skipped after redirect sign-in:', e);
      });
    }
    return user;
  } catch (err) {
    console.warn('Redirect sign-in check failed:', err);
    return null;
  }
}

export async function signInWithEmailAccount(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  const user = result.user;
  if (user && user.emailVerified) {
    syncUserProfile(user, document.documentElement.classList.contains('dark') ? 'dark' : 'light').catch((e) => {
      console.warn('Profile sync skipped after email sign-in:', e);
    });
  }
  return user;
}

export async function createEmailAccount(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const user = result.user;
  if (displayName && displayName.trim()) {
    await updateProfile(user, { displayName: displayName.trim().slice(0, 120) });
  }
  await sendEmailVerification(user).catch(() => {});
  return user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function syncUserProfile(user: User, theme: 'light' | 'dark'): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDocFromServer(ref);
    const safeName = (user.displayName || 'PDFLY User').trim().slice(0, 120) || 'PDFLY User';
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName: safeName,
        theme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.photoURL && user.photoURL.length <= 500) {
        payload.photoUrl = user.photoURL;
      }
      await setDoc(ref, payload);
    } else {
      const patch: Record<string, unknown> = {
        displayName: safeName,
        theme,
        updatedAt: serverTimestamp(),
      };
      if (user.photoURL && user.photoURL.length <= 500) {
        patch.photoUrl = user.photoURL;
      }
      await updateDoc(ref, patch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushFolderToCloud(user: User, folder: PdfFolder): Promise<void> {
  const fid = sanitizeFirestoreId(folder.id);
  const path = `users/${user.uid}/folders/${fid}`;
  try {
    const ref = doc(db, 'users', user.uid, 'folders', fid);
    const snap = await getDocFromServer(ref);
    const safeName = folder.name.trim().slice(0, 120) || 'Untitled Folder';
    const safeParent = folder.parentId ? sanitizeFirestoreId(folder.parentId) : null;
    const safeColor = (folder.color || '#DC2626').slice(0, 32);

    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        name: safeName,
        parentId: safeParent,
        color: safeColor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: safeName,
        parentId: safeParent,
        color: safeColor,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFolderFromCloud(user: User, folderId: string): Promise<void> {
  const fid = sanitizeFirestoreId(folderId);
  const path = `users/${user.uid}/folders/${fid}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'folders', fid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pushDocumentMetaToCloud(user: User, docRec: PdfDocumentRecord): Promise<void> {
  const did = sanitizeFirestoreId(docRec.id);
  const path = `users/${user.uid}/documents/${did}`;
  try {
    const ref = doc(db, 'users', user.uid, 'documents', did);
    const snap = await getDocFromServer(ref);
    const bookmarks = Array.isArray(docRec.bookmarks)
      ? docRec.bookmarks.filter((n) => Number.isInteger(n) && n >= 1 && n <= 50000).slice(0, 200)
      : [];
    const lastPage = Math.max(1, Math.min(50000, Math.round(docRec.lastPage || 1)));
    const pageCount = Math.max(0, Math.min(50000, Math.round(docRec.pageCount || 0)));
    const sizeBytes = Math.max(0, Math.min(524288000, Math.round(docRec.sizeBytes || 0)));
    const common = {
      title: (docRec.title || docRec.fileName || 'Untitled PDF').trim().slice(0, 200),
      fileName: (docRec.fileName || 'document.pdf').trim().slice(0, 220),
      folderId: docRec.folderId ? sanitizeFirestoreId(docRec.folderId) : null,
      sizeBytes,
      pageCount,
      starred: Boolean(docRec.starred),
      trashed: Boolean(docRec.trashed),
      lastPage,
      bookmarks,
      lastOpenedAt: docRec.lastOpenedAt ? Timestamp.fromMillis(docRec.lastOpenedAt) : null,
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        ...common,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, common);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDocumentMetaFromCloud(user: User, docId: string): Promise<void> {
  const did = sanitizeFirestoreId(docId);
  const path = `users/${user.uid}/documents/${did}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'documents', did));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pullCloudWorkspace(user: User): Promise<{
  folders: PdfFolder[];
  documents: Partial<PdfDocumentRecord>[];
}> {
  const foldersPath = `users/${user.uid}/folders`;
  const docsPath = `users/${user.uid}/documents`;
  const folders: PdfFolder[] = [];
  const documents: Partial<PdfDocumentRecord>[] = [];

  try {
    const fq = query(
      collection(db, foldersPath),
      where('ownerId', '==', user.uid),
      limit(100)
    );
    const fSnap = await getDocs(fq);
    fSnap.forEach((d) => {
      const data = d.data();
      folders.push({
        id: d.id,
        name: String(data.name || 'Folder'),
        parentId: data.parentId ? String(data.parentId) : null,
        color: String(data.color || '#DC2626'),
        createdAt: data.createdAt?.toMillis?.() ?? Date.now(),
        updatedAt: data.updatedAt?.toMillis?.() ?? Date.now(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, foldersPath);
  }

  try {
    const dq = query(
      collection(db, docsPath),
      where('ownerId', '==', user.uid),
      limit(200)
    );
    const dSnap = await getDocs(dq);
    dSnap.forEach((d) => {
      const data = d.data();
      documents.push({
        id: d.id,
        title: String(data.title || data.fileName || 'Untitled PDF'),
        fileName: String(data.fileName || 'document.pdf'),
        folderId: data.folderId ? String(data.folderId) : null,
        sizeBytes: Number(data.sizeBytes || 0),
        pageCount: Number(data.pageCount || 0),
        starred: Boolean(data.starred),
        trashed: Boolean(data.trashed),
        lastPage: Number(data.lastPage || 1),
        bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks : [],
        lastOpenedAt: data.lastOpenedAt?.toMillis?.() ?? null,
        createdAt: data.createdAt?.toMillis?.() ?? Date.now(),
        updatedAt: data.updatedAt?.toMillis?.() ?? Date.now(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, docsPath);
  }

  return { folders, documents };
}
