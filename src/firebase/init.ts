import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut
} from 'firebase/auth';
import { initializeFirestore, memoryLocalCache } from 'firebase/firestore';
import { isNative } from '../native/platform';

/**
 * In production the auth handler is served by Firebase Hosting on the app's own domain
 * (/__/auth/handler), so redirect sign-in works in an installed iPhone PWA despite storage partitioning.
 */
const host = typeof location !== 'undefined' ? location.host : '';
const sameOriginAuth = host.endsWith('.web.app') || host.endsWith('.firebaseapp.com');

export const app = initializeApp({
  apiKey: import.meta.env.VITE_FB_API_KEY,
  authDomain: sameOriginAuth ? host : `${import.meta.env.VITE_FB_PROJECT_ID}.firebaseapp.com`,
  projectId: import.meta.env.VITE_FB_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FB_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FB_APP_ID
});

export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver
});

// Dexie is the app's working copy; Firestore keeps nothing on the device.
export const firestore = initializeFirestore(app, { localCache: memoryLocalCache() });

export function isStandalone(): boolean {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    matchMedia('(display-mode: standalone)').matches
  );
}

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

export async function signInWithGoogle(): Promise<void> {
  if (isNative) {
    const { nativeGoogleLogin } = await import('../native/google');
    const { idToken, accessToken } = await nativeGoogleLogin();
    if (!idToken) throw new Error('google-no-token');
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken, accessToken));
    return;
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  // Popups are unreliable inside an installed iOS web app; redirect works with the same-origin handler.
  if (isStandalone() && isIOS()) return signInWithRedirect(auth, provider);
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/cancelled-popup-request')
      return signInWithRedirect(auth, provider);
    throw e;
  }
}

export async function signOut() {
  if (isNative) await import('../native/google').then((g) => g.nativeGoogleLogout());
  await fbSignOut(auth);
}
