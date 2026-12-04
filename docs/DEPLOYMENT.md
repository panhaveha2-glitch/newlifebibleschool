# Deployment and recovery

See the comprehensive production deployment guide at [DEPLOYMENT.md](../DEPLOYMENT.md) for the complete step-by-step runbook covering:

- Required accounts (GitHub, Supabase, Vercel, SMTP, optional custom domain)
- Environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_ORIGIN`)
- Supabase PostgreSQL migrations, RLS, private Storage buckets, Auth templates, and first administrator setup
- Migrating existing books from `.local-library` via `npm run migrate:books`
- GitHub + Vercel automatic deployment (`vercel.json` in Singapore `sin1`) and CI (`.github/workflows/ci.yml`)
- Custom domain & HTTPS configuration
- Post-deployment verification (`npm run verify:deploy`) and device testing matrix
- Database & Storage backup/recovery procedures, maintenance, and estimated monthly costs
