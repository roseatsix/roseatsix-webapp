/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  readonly VITE_FB_API_KEY: string;
  readonly VITE_FB_PROJECT_ID: string;
  readonly VITE_FB_MESSAGING_SENDER_ID: string;
  readonly VITE_FB_APP_ID: string;
  /** Web Push certificate (Firebase console → Cloud Messaging); push is off without it. */
  readonly VITE_FB_VAPID_KEY?: string;
}

declare const __APP_VERSION__: string;
