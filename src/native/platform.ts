import { Capacitor } from '@capacitor/core';

/** True inside the Android APK (Capacitor), false in the browser and the installed PWA. */
export const isNative = Capacitor.isNativePlatform();
