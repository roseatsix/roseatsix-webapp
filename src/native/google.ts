import { SocialLogin } from '@capgo/capacitor-social-login';

/**
 * Google sign-in in the APK. Google refuses its web sign-in inside an app's WebView, so the APK
 * uses Android's own account picker (Credential Manager) and hands the tokens to Firebase.
 */
let ready: Promise<void> | null = null;
const init = () =>
  (ready ??= SocialLogin.initialize({ google: { webClientId: import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID, mode: 'online' } }));

export interface NativeGoogle {
  idToken: string | null;
  accessToken: string | null;
}

/** Sign in, optionally asking for extra scopes (the Drive app folder). */
export async function nativeGoogleLogin(scopes?: string[]): Promise<NativeGoogle> {
  await init();
  const res = await SocialLogin.login({ provider: 'google', options: scopes ? { scopes } : {} });
  const r = res.result as { idToken?: string | null; accessToken?: { token?: string } | null };
  return { idToken: r.idToken ?? null, accessToken: r.accessToken?.token ?? null };
}

export async function nativeGoogleLogout() {
  await init();
  await SocialLogin.logout({ provider: 'google' }).catch(() => undefined);
}
