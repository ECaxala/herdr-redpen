This plan follows `docs/plan.md`, with two deviations. Steps 3 (24-hour TTL for passkey logins) and 5 (rewriting the magic-link flow) contradict the plan's own goal of leaving session issuance alone, so I dropped both. I also made attestation storage (step 4) optional. Passkey verification calls the existing `issueSession` in `src/auth/session.ts` and sets the same `refresh` cookie as `src/routes/login.ts`.

## Changes

1. Add a migration under the db layer that creates the `credentials` table below, plus a `db.credentials` accessor next to `db.sessions` in `src/db`.
2. Create `src/auth/passkey.ts` with `registrationOptions`, `authenticationOptions` and `verifyAssertion`, built on a WebAuthn library such as `@simplewebauthn/server`. It checks origin, RP ID, challenge and signature, and updates the sign count.
3. Add short-lived, single-use challenge storage (a `db.challenges` table with a 5-minute expiry) that `src/auth/passkey.ts` reads and deletes on verify.
4. Create `src/routes/passkey.ts` with `POST /auth/passkey/options` and `POST /auth/passkey/verify`. On success, it calls `issueSession` and sets the `refresh` cookie exactly as `src/routes/login.ts` does.
5. Mount the new router wherever `login` is mounted in the app entry point. Add a registration endpoint that requires an existing session, so users can enrol a passkey after a magic-link login.
6. Add `src/routes/passkey.test.ts` and `src/auth/passkey.test.ts`. They cover challenge reuse, a stale sign count, an unknown credential and the happy path. A settings route to list and revoke passkeys is a follow-up.

## Schema

```sql
CREATE TABLE credentials (
  id            TEXT PRIMARY KEY,          -- base64url credential ID
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key    BYTEA NOT NULL,            -- COSE public key
  sign_count    BIGINT NOT NULL DEFAULT 0,
  transports    TEXT[] NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at  TIMESTAMPTZ,
  revoked_at    TIMESTAMPTZ
);

CREATE INDEX credentials_user_id_idx ON credentials (user_id);
```

## Risks

- **Safari on iOS 16:** it drops `residentKey: "preferred"`, so test discoverable-credential sign-in on a real device early.
- **Challenge handling:** a challenge that isn't single-use, expiring and bound to the request allows replay. `verify` must delete the challenge before it checks the signature.
- **Rotation gaps in `session.ts`:** passkey logins inherit the issues I found earlier, including the unimplemented family revocation and the unused `REFRESH_TTL`. Rotating the signing key also logs everyone out.

Do you want me to keep the 24-hour TTL for passkey logins (step 3 of `docs/plan.md`), or leave session lifetimes unchanged as I've proposed?
