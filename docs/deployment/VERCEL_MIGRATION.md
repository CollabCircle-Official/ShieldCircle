# Vercel migration

Local builds use the repository's root npm lockfile and Node.js 22.12 or newer. Confirm the branch passes `npm run check` and `npm run test:e2e:web` before opening a Vercel Preview.

For a deployment from the monorepo branch, set these values in the Vercel project's Build and Deployment settings.

| Setting | Value |
| --- | --- |
| Root Directory | `apps/web` |
| Include source files outside of the Root Directory | Enabled, for `packages/*` and the root workspace |
| Framework Preset | Next.js |
| Node.js Version | 22.x, with a runtime meeting the repository minimum of 22.12 |
| Install Command | Leave the dashboard override off. `apps/web/vercel.json` runs `cd ../.. && npm ci --include=dev` from the app directory. |
| Build Command and Output Directory | Leave dashboard overrides off to use the Next.js defaults. |

The repository uses one root `package-lock.json`. From the repository root, `npm run build:web` is the local equivalent. Inside `apps/web`, the workspace build script is `npm run build`.

If a build log shows `shieldcircle-monorepo@0.2.0 vercel-build` followed by `Couldn't find any pages or app directory`, Vercel is building from the workspace root. Set Root Directory to `apps/web`, clear any stale build and output overrides, save, and start a fresh **Preview** deployment of the monorepo branch. The Next.js routes and the function config are both under `apps/web`. Keep the prior production deployment available until Preview verification passes.

If the log starts the build as `@shieldcircle/web` and reports missing TypeScript packages after compilation, check the installation step. The project should use the root lockfile with development dependencies included. These packages are needed for Next.js to type-check the production build.

Set Preview-scoped `SITE_URL`, `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Keep the production domain and existing scoped values. Verify the 15-second route configuration from `apps/web/vercel.json`. Preview must return ready from `/api/health`, return a real report on an authorized production-mode scan, and preserve response headers, policy routes, sitemap and robots behavior. Check invalid input returns a controlled error and confirm that the configured distributed rate limiter returns its expected quota headers.

Stop promotion on failed dependency resolution, unhealthy Redis readiness, scanner transport errors, broken routes or unexpected security-header changes. Restore the previous deployment and its project Root Directory. The pre-monorepo reference is `Backup/PreMonoRepo` at `710df34`. Confirm health and an authorized scan after rollback.

[Vercel monorepo documentation](https://vercel.com/docs/monorepos)
