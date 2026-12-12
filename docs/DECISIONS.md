# Implementation decisions

- Use embedded PostgreSQL for credential-free development, while retaining the same PostgreSQL migration for hosted Neon and conventional PostgreSQL. This allowed integration testing when Docker and hosted credentials were unavailable.
- Seed the graph from the 88 entries in the brief. The compact offline catalogue records metadata from individual finished Codeforces archive pages with source links. The snapshot CLI retrieves the wider public catalogue when network access permits.
- Use Node 24.7+ for built-in Argon2id and cryptographic session generation. Use a compiled CLI entry point because tsx failed to resolve the sandbox user through uv_os_get_passwd.
- A four-topic policy experiment runs alongside the full 88-concept graph. Keep generated synthetic reports separate from real-learner conclusions. Report sparse intervention samples as insufficient.
- The local Next.js workspace is the deliverable requested by the build brief. Keep practice flows within the application and its same-origin NestJS API.
