import { fromB64, randomBytes, toB64 } from './bytes';

/**
 * Face ID / fingerprint as an app lock: a platform passkey on this device with user verification.
 * It gates the UI only; the data key stays sealed in this device's store either way.
 */
export async function passkeySupported(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Creates a passkey for this device; returns its credential id (base64). */
export async function createPasskey(): Promise<string> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: 'Poppy the Cat', id: location.hostname },
      user: { id: randomBytes(16), name: 'Poppy the Cat', displayName: 'Poppy the Cat' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 }
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60_000
    }
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('passkey-cancelled');
  return toB64(new Uint8Array(cred.rawId));
}

/** True when the person verified with the passkey. */
export async function checkPasskey(credId: string): Promise<boolean> {
  const a = await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      rpId: location.hostname,
      allowCredentials: [{ type: 'public-key', id: fromB64(credId) }],
      userVerification: 'required',
      timeout: 60_000
    }
  });
  return !!a;
}
