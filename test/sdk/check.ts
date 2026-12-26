// Compile in a disposable package-review checkout with both candidate SDKs installed.
import { collectDeviceFingerprint } from "../../src/browser/device-fingerprint.js";
import { verifyStepUp, type CredentialStore, type StepUpScope } from "../../src/core/webauthn.js";
import {
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type WebAuthnCredential,
} from "@simplewebauthn/server";

export const collect = (allowed: boolean) =>
  collectDeviceFingerprint(allowed, async () => (await import("@fingerprintjs/fingerprintjs")).default);

export const authenticate = (response: AuthenticationResponseJSON, challengeId: string,
  scope: StepUpScope, store: CredentialStore<WebAuthnCredential>) =>
  verifyStepUp(response, challengeId, scope, store, options => verifyAuthenticationResponse(options));

// Type-only compatibility gate. No registration or browser collection is run.
import type { RegistrationResponseJSON, verifyRegistrationResponse } from "@simplewebauthn/server";
import type { RegistrationVerifier } from "../../src/core/webauthn-lifecycle.js";
type Compatible<T extends RegistrationVerifier<RegistrationResponseJSON>> = T;
export type RegistrationCompatibility = Compatible<typeof verifyRegistrationResponse>;
