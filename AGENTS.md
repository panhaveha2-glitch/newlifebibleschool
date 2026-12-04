# NLBS Library development

- Use Node 22+, npm and the Next.js App Router. Run npm run lint, npm run typecheck, npm test and npm run build after relevant changes.
- Keep English and Khmer messages in sync. Verify responsive and keyboard behavior for user-facing changes.
- Keep storage credentials in server-only modules. Add authorization changes as migrations and verify anonymous and authenticated access separately.
- Keep private document bytes, personal information and credentials out of source control, public directories and service worker caches.
- Use fictional local fixtures. Get approval before public deployment, sending real invitations or publishing school materials.
