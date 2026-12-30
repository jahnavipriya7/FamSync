import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  EmailAuthProvider,
  reauthenticateWithCredential,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
  type Firestore,
} from 'firebase/firestore';
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
  type FirebaseStorage,
} from 'firebase/storage';
import type { FamilyWorkspace, UserAccount } from '../types';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;

if (isFirebaseConfigured) {
  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    storage = getStorage(app);
  } catch (err) {
    console.warn('Firebase initialization skipped:', err);
  }
}

export async function firebaseSignUp(name: string, email: string, password: string): Promise<UserAccount> {
  if (!auth || !db) throw new Error('Firebase is not configured.');
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const account: UserAccount = {
    id: cred.user.uid,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    familyIds: [],
    provider: 'firebase',
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'users', account.id), account);
  return account;
}

export async function firebaseSignIn(email: string, password: string): Promise<UserAccount> {
  if (!auth || !db) throw new Error('Firebase is not configured.');
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const snap = await getDoc(doc(db, 'users', cred.user.uid));
  if (snap.exists()) return snap.data() as UserAccount;
  const fallback: UserAccount = {
    id: cred.user.uid,
    name: cred.user.displayName || email.split('@')[0],
    email: cred.user.email || email,
    familyIds: [],
    provider: 'firebase',
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'users', fallback.id), fallback);
  return fallback;
}

export async function firebaseReauthenticate(password: string): Promise<boolean> {
  if (!auth?.currentUser?.email) return false;
  const credential = EmailAuthProvider.credential(auth.currentUser.email, password);
  await reauthenticateWithCredential(auth.currentUser, credential);
  return true;
}

export async function firebaseSignOut(): Promise<void> {
  if (!auth) return;
  await fbSignOut(auth);
}

export async function saveUserToFirestore(user: UserAccount): Promise<void> {
  if (!db) return;
  const { passwordHash: _ph, passwordSalt: _ps, ...safeUser } = user;
  await setDoc(doc(db, 'users', user.id), safeUser, { merge: true });
}

export async function saveWorkspaceToFirestore(data: FamilyWorkspace): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'families', data.family.id), {
    ...data.family,
    inviteCodeUpper: data.family.inviteCode.toUpperCase(),
    workspace: data,
    updatedAt: new Date().toISOString(),
  });
}

export async function loadWorkspaceFromFirestore(familyId: string): Promise<FamilyWorkspace | null> {
  if (!db) return null;
  const snap = await getDoc(doc(db, 'families', familyId));
  if (!snap.exists()) return null;
  return (snap.data()?.workspace as FamilyWorkspace) || null;
}

export async function findFamilyByInviteFirestore(code: string): Promise<FamilyWorkspace | null> {
  if (!db) return null;
  const q = query(
    collection(db, 'families'),
    where('inviteCodeUpper', '==', code.trim().toUpperCase())
  );
  const snaps = await getDocs(q);
  if (snaps.empty) return null;
  return (snaps.docs[0].data()?.workspace as FamilyWorkspace) || null;
}

export async function uploadBlobToFirebase(
  familyId: string,
  refId: string,
  fileName: string,
  blob: Blob
): Promise<{ path: string; downloadUrl: string }> {
  if (!storage) throw new Error('Firebase Storage is not configured.');
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `families/${familyId}/${refId}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, blob, { contentType: blob.type || 'application/octet-stream' });
  const downloadUrl = await getDownloadURL(storageRef);
  return { path: storagePath, downloadUrl };
}

export async function deleteBlobFromFirebase(storagePath: string): Promise<void> {
  if (!storage) return;
  await deleteObject(ref(storage, storagePath));
}
