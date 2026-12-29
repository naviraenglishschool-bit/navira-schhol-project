import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function getDefaultPortalLoginId(empNo: string): string {
  const clean = empNo.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!clean) return 'NES-00';
  if (/^\d+$/.test(clean)) {
    return `NES-${clean.padStart(2, '0')}`;
  }
  return clean.startsWith('NES-') ? clean : `NES-${clean}`;
}

export function resolvePortalAuthEmail(idOrEmail: string): string {
  const trimmed = idOrEmail.trim();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  const clean = trimmed.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (/^\d+$/.test(clean)) {
    return `nes-${clean.padStart(2, '0').toLowerCase()}@navira.school`;
  }
  const slug = clean.toLowerCase();
  return `${slug}@navira.school`;
}

export function generateReadablePassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
  return `Nes@${pick(digits)}${pick(digits)}${pick(digits)}${pick(digits)}${pick(upper)}${pick(lower)}`;
}

function getSecondaryApp(): FirebaseApp {
  const existing = getApps().find((a) => a.name === 'StaffProvisioner');
  if (existing) return existing;
  return initializeApp(firebaseConfig, 'StaffProvisioner');
}

export async function provisionStaffCredentialsInAuth(
  loginIdOrEmail: string,
  password: string,
  previousPassword?: string,
): Promise<{ uid: string; authEmail: string }> {
  const authEmail = resolvePortalAuthEmail(loginIdOrEmail);
  if (!authEmail || !authEmail.includes('@')) {
    throw new Error('Please enter a valid Login ID or Email address.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }

  const secondaryApp = getSecondaryApp();
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
    const uid = cred.user.uid;
    await firebaseSignOut(secondaryAuth);
    return { uid, authEmail };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'AUTH_EMAIL_PASSWORD_DISABLED: Enable Email/Password sign-in in Firebase Console -> Authentication -> Sign-in method -> Email/Password.',
      );
    }
    if (code === 'auth/email-already-in-use') {
      // Check if entered password already matches, or update via known previousPassword
      try {
        const signInCred = await signInWithEmailAndPassword(secondaryAuth, authEmail, password);
        const uid = signInCred.user.uid;
        await firebaseSignOut(secondaryAuth);
        return { uid, authEmail };
      } catch {
        if (previousPassword && previousPassword !== password) {
          try {
            const oldCred = await signInWithEmailAndPassword(
              secondaryAuth,
              authEmail,
              previousPassword,
            );
            await updatePassword(oldCred.user, password);
            const uid = oldCred.user.uid;
            await firebaseSignOut(secondaryAuth);
            return { uid, authEmail };
          } catch {
            // Fall through to helpful error below
          }
        }
        throw new Error(
          `Login ID "${loginIdOrEmail}" is already registered with another password. Use a new Login ID (e.g. ${loginIdOrEmail}-2) to issue a fresh password.`,
        );
      }
    }
    throw err;
  }
}

export async function changeOwnPortalPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('No active portal password session found.');
  }
  if (newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters long.');
  }
  try {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('Current password is incorrect.');
    }
    if (code === 'auth/requires-recent-login') {
      throw new Error('Please sign out and sign back in before changing your password.');
    }
    throw err;
  }
}

export function isPasswordProviderUser(): boolean {
  return !!auth.currentUser?.providerData?.some((p) => p.providerId === 'password');
}

export async function signInWithPortalId(idOrEmail: string, password: string) {
  const authEmail = resolvePortalAuthEmail(idOrEmail);
  if (!authEmail) {
    throw new Error('Enter your Employee ID (e.g. NES-01 or 01) or Email.');
  }
  if (!password) {
    throw new Error('Enter your password.');
  }
  try {
    return await signInWithEmailAndPassword(auth, authEmail, password);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'ID & Password sign-in is not yet enabled in Firebase Console (Authentication -> Sign-in method -> Email/Password). Use Google Sign-In or ask the Owner to enable Email/Password.',
      );
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      throw new Error(
        'Invalid Employee Login ID / Email or Password. Ask the School Owner for your issued ID & Password.',
      );
    }
    throw err;
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return firebaseSignOut(auth);
}

export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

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
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
export function isSecondaryAppReady(): boolean {
  return !!getApp();
}
