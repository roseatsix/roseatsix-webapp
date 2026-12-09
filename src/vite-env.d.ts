/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  readonly VITE_FB_API_KEY: string;
  readonly VITE_FB_PROJECT_ID: string;
  readonly VITE_FB_MESSAGING_SENDER_ID: string;
  readonly VITE_FB_APP_ID: string;
  /** Web Push certificate (Firebase console → Cloud Messaging); push is off without it. */
  readonly VITE_FB_VAPID_KEY?: string;
  /** Google web OAuth client (Firebase's), for native sign-in in the APK. */
  readonly VITE_GOOGLE_WEB_CLIENT_ID?: string;
}

declare const __APP_VERSION__: string;
