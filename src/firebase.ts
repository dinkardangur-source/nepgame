import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type FirestoreSettings,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

type ExtendedFirestoreSettings = FirestoreSettings & {
  useFetchStreams?: boolean;
};

function createFirestoreDb(firebaseApp: FirebaseApp) {
  const baseBrowserTransport: ExtendedFirestoreSettings =
    typeof window !== 'undefined'
      ? {
          experimentalForceLongPolling: true,
          useFetchStreams: false,
          ignoreUndefinedProperties: true,
        }
      : {
          ignoreUndefinedProperties: true,
        };

  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        firebaseApp,
        {
          ...baseBrowserTransport,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        } as FirestoreSettings,
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      // Fallback to memory cache if IndexedDB persistence is blocked in private/sandboxed mode
    }
  }

  try {
    return initializeFirestore(
      firebaseApp,
      {
        ...baseBrowserTransport,
        localCache: memoryLocalCache(),
      } as FirestoreSettings,
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreDb(app);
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

function unwrapFirestoreErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown };
      if (typeof parsed?.error === 'string' && parsed.error.trim()) {
        return parsed.error;
      }
    } catch {
      // Ignore malformed JSON
    }
  }
  return raw;
}

export function isTransientFirestoreUnavailableError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  if (
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'firestore/deadline-exceeded'
  ) {
    return true;
  }
  const msg = unwrapFirestoreErrorMessage(error).toLowerCase();
  if (msg.includes('permission-denied') || msg.includes('insufficient permissions')) {
    return false;
  }
  return (
    msg.includes('code=unavailable') ||
    msg.includes('the client is offline') ||
    msg.includes('could not reach cloud firestore backend') ||
    msg.includes("backend didn't respond") ||
    msg.includes('the operation could not be completed') ||
    msg.includes('unavailable')
  );
}

export function extractReadableFirestoreError(
  error: unknown,
  fallback = 'Unable to reach cloud archives right now.'
): string {
  if (isTransientFirestoreUnavailableError(error)) {
    return 'Cloud archives temporarily unreachable. Progress is saved locally and will auto-retry.';
  }
  const unwrapped = unwrapFirestoreErrorMessage(error).trim();
  if (!unwrapped) return fallback;
  if (unwrapped.toLowerCase().includes('insufficient permissions') || unwrapped.toLowerCase().includes('permission-denied')) {
    return 'Missing or insufficient permissions to update this record.';
  }
  return unwrapped;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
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
  if (isTransientFirestoreUnavailableError(error)) {
    console.warn('Firestore Offline/Unavailable:', path || '(unknown)', errInfo.error);
  } else {
    console.error('Firestore Error:', JSON.stringify(errInfo));
  }
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
let onlineRetryRegistered = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    if (!onlineRetryRegistered && typeof window !== 'undefined') {
      onlineRetryRegistered = true;
      window.addEventListener(
        'online',
        () => {
          void testConnection();
        },
        { once: true }
      );
    }
    return;
  }
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error ?? '').toLowerCase();
    const hasConfig = Boolean(firebaseConfig?.projectId && firebaseConfig?.firestoreDatabaseId);
    if (!hasConfig || code === 'not-found' || (msg.includes('database') && msg.includes('does not exist'))) {
      console.error('Please check your Firebase configuration.');
      return;
    }
    if (isTransientFirestoreUnavailableError(error)) {
      console.warn('Cloud Firestore temporarily unreachable; continuing with local offline persistence.');
      if (!onlineRetryRegistered && typeof window !== 'undefined') {
        onlineRetryRegistered = true;
        window.addEventListener(
          'online',
          () => {
            connectionTested = false;
            void testConnection();
          },
          { once: true }
        );
      }
      return;
    }
    if (msg.includes('permission-denied') || msg.includes('insufficient permissions')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

