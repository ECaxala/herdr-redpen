# Plan: passkey sign-in

## Goal

Let users sign in with a passkey (WebAuthn) next to the existing magic link,
without changing how sessions are issued.

## Steps

1. Add a `credentials` table with the public key, sign count and transports.
2. Expose `POST /auth/passkey/options` and `POST /auth/passkey/verify`.
3. Raise the session TTL to 24 hours for passkey logins.
4. Store the attestation object for every registration.
5. Rewrite the magic-link flow on top of the new verifier.
6. Add a settings page to list and revoke passkeys.

## Risks

- Safari on iOS 16 drops `residentKey: "preferred"`; test it early.
- Rotating the signing key logs everyone out.

## Out of scope

Account recovery and cross-device sign-in (hybrid transport).
