# Vercel migration

Local builds use the repository's root npm lockfile and Node.js 22.12 or newer. Confirm the branch passes `npm run check` and `npm run test:e2e:web` before opening a Vercel Preview.

For an approved cutover, select `apps/web` as Root Directory and enable access to source files outside that directory so the shared packages resolve. Select the Next.js preset and a Node.js line meeting the repository engine requirement. Use the root workspace lockfile. If install/build commands need explicit overrides, use `cd ../.. && npm ci` and `cd ../.. && npm run build:web` when the commands run from `apps/web`. Validate settings on Preview before promoting.

Set Preview-scoped `SITE_URL`, `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Keep the production domain and existing scoped values. Verify the 15-second route configuration from `apps/web/vercel.json`. Preview must return ready from `/api/health`, return a real report on an authorized production-mode scan, and preserve response headers, policy routes, sitemap and robots behavior. Check invalid input returns a controlled error and confirm that the configured distributed rate limiter returns its expected quota headers.

Stop promotion on failed dependency resolution, unhealthy Redis readiness, scanner transport errors, broken routes or unexpected security-header changes. Restore the previous deployment and its project Root Directory. The pre-monorepo reference is `Backup/PreMonoRepo` at `710df34`. Confirm health and an authorized scan after rollback.

[Vercel monorepo documentation](https://vercel.com/docs/monorepos)
