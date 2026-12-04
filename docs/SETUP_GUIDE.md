# Setup guide

## Local Supabase

Install the Supabase CLI and a Docker-compatible runtime. Start and initialize the disposable project from the repository root.

```sh
supabase start
supabase db reset
supabase status
```

Copy `.env.example` to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` to the URL shown by `supabase status`, then set `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SERVICE_ROLE_KEY` from the same local project. Use the legacy local `anon` key if the CLI lists it in place of a publishable key. Set `APP_ORIGIN` to the exact origin you will open in your browser. Leave `NLBS_DEMO` unset or set it to 0. Run `npm ci` and `npm run dev`.

To use the repository's local Auth redirect allow list without changing it, set `APP_ORIGIN=http://localhost:3000` and open that address. For a different origin, add its exact `/auth/callback` URL to Supabase Auth.
[Supabase local development](https://supabase.com/docs/guides/local-development)

## Hosted Supabase

With an approved staging or school project, run `supabase link --project-ref YOUR_PROJECT_REF`, then `supabase db push`. Review the target and migration list before you apply changes. Choose the publishable key for the frontend variable and the service-role JWT for the server variable. Disable public sign-ups in the Supabase Auth settings and verify that the two book buckets are private.

Set Supabase Auth Site URL to the school application origin and allow that origin's exact `/auth/callback` path. Configure school-controlled SMTP before sending invitations. Use the following token-hash URL pattern in the Supabase Auth templates. Set `type=invite` in the invitation email, `type=recovery` in the recovery email, and `type=email` in the confirmation email when enabled.

```html
<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&amp;type=invite">Accept invitation</a>
```

Test these templates with a staff-controlled mailbox first. The repository includes invite and recovery templates for the local stack.
[Supabase Auth email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

## Provision the first administrator

1. In **Supabase Authentication → Users**, create the staff account with a unique strong password and verify its email using your institution's approved process. The migration creates its student profile automatically.
2. Copy the account's Auth UUID. Run the following SQL in the project SQL editor using that exact UUID. Confirm the returned profile ID before proceeding.

```sql
update public.profiles
set role = 'admin'
where id = 'REPLACE_WITH_THE_CONFIRMED_AUTH_USER_UUID'
  and role = 'student'
returning id, role;
```

3. Sign in at `/login` using that account. Open **Administration → People** when staff roles need updating. Confirm the new account's email and identity before granting a privileged role. Existing administrators can grant or revoke another user's role.

## Optional connected fixtures

Run `node --env-file=.env.local scripts/seed-connected.mjs` against an empty disposable local Supabase stack after migrating. It creates a documented sample book and fictional users with fresh passwords. Use the printed credentials only for that instance and reset the disposable stack afterward.
