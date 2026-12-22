# Vercel migration plan

Do not change production settings as part of this branch.

For an approved cutover, create or update the Vercel project Root Directory to `apps/web`. Keep the existing production URL and environment variables. Use the root `package-lock.json`; Vercel must install workspace dependencies from the repository root. Confirm `SITE_URL`, Upstash variables, and the existing 15-second scan function configuration. Validate `/api/health`, `/api/scan`, response security headers, rate limiting, and an authorized preview scan before promoting.
