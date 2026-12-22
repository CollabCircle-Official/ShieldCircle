# Rollback plan

1. Stop promotion and keep the current production deployment serving traffic.
2. Repoint the Vercel Root Directory from `apps/web` to the former root only if the cutover has already changed it and the prior project layout is still available in the rollback commit.
3. Redeploy the last known-good production commit; do not reset or force-push this branch.
4. Verify `/api/health`, the homepage, all policy pages, and an authorized scan.
5. Roll back Git by promoting the prior release commit, not by rewriting history.
