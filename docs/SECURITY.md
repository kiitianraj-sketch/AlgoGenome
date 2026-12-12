# Security boundaries

Account passwords are derived with Node's Argon2id, unique 16-byte salts, 19 MiB of memory and two passes. Node 24.7 or later is required. The API stores the SHA-256 digest of a random 32-byte session token. Cookies are HttpOnly, SameSite=Strict and Secure in production. Sessions expire in seven days. Logout removes the session row.

Mutations require the exact APP_ORIGIN and the X-Prereq-Request header. Rate limits apply before password hashing and imports. Each private query uses the authenticated user ID. File imports validate row types and sizes and commit atomically. Text notes render as plain text. Catalogue links are matched against canonical HTTPS Codeforces patterns and looked up locally.

Codeforces ownership challenges expire in ten minutes and are consumed atomically. Compilation-error proof is limited to a named finished problem, a five-minute submission window and a single-member practice submission. The client only contacts the fixed public API origin and rejects redirects. No source code is requested.

Generate database credentials outside the repository. Rotate exposed database roles and update the server environment. Use HTTPS and a correctly configured APP_ORIGIN for deployment. Rate counters are process-local and need shared storage before deploying multiple API replicas.
