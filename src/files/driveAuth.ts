import { getRedirectResult, GoogleAuthProvider, reauthenticateWithPopup, reauthenticateWithRedirect } from 'firebase/auth';
import { auth, isStandalone } from '../firebase/init';
import { isNative } from '../native/platform';

/**
 * Google Drive access (scope drive.appdata, the hidden app folder only), asked for when files need
 * to move. Google gives a 1-hour token; it is kept in memory only, never stored.
 */
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const PENDING = 'roseatsix.drivePending';
const LIFE = 55 * 60_000;

let held: { token: string; until: number } | null = null;

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

export function driveToken(): string | null {
  return held && held.until > Date.now() ? held.token : null;
}
export function dropDriveToken() {
  held = null;
}
const keep = (token: string) => {
  held = { token, until: Date.now() + LIFE };
  return token;
};

/**
 * Ask Google. Call straight from a tap (popups need it). The installed iPhone app leaves for
 * Google and comes back; the token then arrives through pendingDriveToken.
 */
export async function requestDriveToken(): Promise<string | 'redirecting'> {
  const user = auth.currentUser;
  if (!user) throw new Error('signed-out');
  if (isNative) {
    const { nativeGoogleLogin } = await import('../native/google');
    const { accessToken } = await nativeGoogleLogin([SCOPE]);
    if (!accessToken) throw new Error('drive-no-token');
    return keep(accessToken);
  }
  const provider = new GoogleAuthProvider();
  provider.addScope(SCOPE);
  provider.setCustomParameters({ login_hint: user.email ?? '' });
  if (isStandalone() && isIOS()) {
    sessionStorage.setItem(PENDING, '1');
    await reauthenticateWithRedirect(user, provider);
    return 'redirecting';
  }
  const res = await reauthenticateWithPopup(user, provider);
  const token = GoogleAuthProvider.credentialFromResult(res)?.accessToken;
  if (!token) throw new Error('drive-no-token');
  return keep(token);
}

/** After the iPhone redirect: the token from the result, once. */
export async function pendingDriveToken(): Promise<string | null> {
  if (!sessionStorage.getItem(PENDING)) return null;
  sessionStorage.removeItem(PENDING);
  const res = await getRedirectResult(auth);
  const token = (res && GoogleAuthProvider.credentialFromResult(res)?.accessToken) || null;
  return token ? keep(token) : null;
}
