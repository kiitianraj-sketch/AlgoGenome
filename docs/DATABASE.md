# Database

The development API uses embedded PostgreSQL (PGlite) in the ignored .prereq/database folder when DATABASE_URL is absent. One local API process owns the folder. Tests use isolated in-memory databases. Embedded mode applies migration 0001_prereq once and upserts the concept graph in a transaction.

For Neon, create separate main, dev and ci branches. Set DATABASE_URL to a pooled TLS connection for a role with table privileges and DATABASE_URL_UNPOOLED to the direct migration-owner connection. Run npm run db:migrate then npm run db:seed. Never paste credentials into chat or source control. Production requires a configured connection. Neon uses the Prisma Neon adapter. Conventional PostgreSQL uses postgres.js. The schema and migration are in packages/db/prisma.

GET /api/health/db returns the persisted concept count. Foreign keys cascade learner-owned records on deletion. The demonstration reports are computed independently of learner accounts. Hosted branches and deployment are operator-provisioned.
