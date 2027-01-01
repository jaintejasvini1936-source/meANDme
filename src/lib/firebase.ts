import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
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
  const safeMessage = error instanceof Error ? error.message : String(error);
  // Redact user UID segment from logged path so no user identifier or email leaks to browser console logs
  const safeCollectionPath = path
    ? path.replace(/users\/[^/]+\//, 'users/<redacted>/')
    : null;
  console.error('Firestore Error:', {
    operationType,
    path: safeCollectionPath,
    message: safeMessage,
  });
  const errInfo: FirestoreErrorInfo = {
    error: safeMessage,
    authInfo: {
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
    },
    operationType,
    path: safeCollectionPath,
  };
  throw new Error(JSON.stringify(errInfo));
}

export function getFriendlyErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return 'Daily database quota has been reached. Quota resets at midnight Pacific time.';
  }
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'Unable to save or load data due to permission rules. Please verify you are signed in with a verified Google account.';
  }
  if (raw.includes('offline') || raw.includes('unavailable')) {
    return 'You appear to be offline. Please check your connection and try again.';
  }
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed.error) {
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return 'Permission denied while accessing your notebook. Please sign out and back in.';
      }
      return parsed.error;
    }
  } catch {
    // Plain error string
  }
  return raw || 'Something went wrong while communicating with your notebook.';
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
    // Expected permission-denied on /test/connection confirms server connectivity
  }
}
