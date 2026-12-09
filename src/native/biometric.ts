import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import i18n from '../i18n';

/** Fingerprint / face unlock in the APK (Android's biometric prompt); a UI gate, like the passkey. */
export async function nativeBioAvailable(): Promise<boolean> {
  try {
    return (await NativeBiometric.isAvailable()).isAvailable;
  } catch {
    return false;
  }
}

export async function nativeBioCheck(): Promise<boolean> {
  try {
    await NativeBiometric.verifyIdentity({ title: i18n.t('lock.unlock'), negativeButtonText: i18n.t('common.cancel') });
    return true;
  } catch {
    return false;
  }
}
