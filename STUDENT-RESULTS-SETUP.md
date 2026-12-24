# Student Result Management System

This repository integration adds an isolated Supabase-backed student result and administrator module to the existing Madrasha portfolio site. Existing sections, admission form, gallery, notices, and site styles are left in place.

## Files added
- `assets/student-results.css` — isolated responsive styling using the site's existing green/gold design tokens.
- `assets/student-results.js` — Supabase Auth, public roll lookup, result CRUD, and Main/Regular Admin controls.
- `supabase/student-results.sql` — database schema, RLS, validation trigger, and permission-checked RPCs.

## 1. Create Supabase project
1. Create a project at https://supabase.com/.
2. Open **Project Settings → API** and copy the Project URL and anon/public key.
3. Never use the `service_role` key in browser code or GitHub.

## 2. Configure the frontend
Edit `assets/student-results.js`:
- Replace `PASTE_SUPABASE_PROJECT_URL` with the Project URL.
- Replace `PASTE_SUPABASE_ANON_PUBLIC_KEY` with the anon/public key.

The anon key is intended for browser use; database security is enforced by RLS and database functions.

## 3. Set up database
1. Open Supabase **SQL Editor**.
2. Run all of `supabase/student-results.sql`.
3. In **Authentication → URL Configuration**, set the Site URL to `https://jabergojo-afk.github.io`.
4. Add Redirect URLs:
   - `https://jabergojo-afk.github.io/madrasha-portfolio/`
   - `https://jabergojo-afk.github.io/madrasha-portfolio/**`
5. Enable email confirmation in **Authentication → Providers → Email**.

## 4. Create the Main Admin securely
1. In Supabase **Authentication → Users**, create the Main Admin user with the intended Gmail address and a strong password.
2. Confirm the email (or complete the confirmation flow).
3. In SQL Editor, run the final bootstrap INSERT in the SQL file after replacing the example Gmail and username.
4. Sign in on the website with that Gmail and password.

Do not create a Main Admin through public signup. The SQL bootstrap is a one-time owner-controlled operation.

## 5. Add Regular Admins
1. Each prospective admin creates an account through **Admin Login → First time: create account**.
2. They must verify their Gmail address.
3. Main Admin signs in and adds that verified Gmail address and username from Admin Management.
4. Database function checks the caller's Main role and enforces a maximum of five Regular Admins. Regular Admins cannot add or remove other admins.

## 6. Result management
- Admins can add, edit, and delete results.
- Subject marks are entered one per line as `Subject: 85`.
- Database trigger validates marks (0–100) and calculates total.
- Only rows with **Publish** enabled appear in public roll search.
- Public users can call only the restricted `get_published_results` RPC; direct table access is denied.

## 7. Deploy with GitHub Pages
The website is static and uses ES modules. Commit the added files and updated `index.html` to the Pages source branch. GitHub Pages will publish the changes automatically. Wait for the Pages deployment workflow to finish, then hard-refresh the site.

## 8. Test checklist
- [ ] Public visitor can search a published roll and see its marksheet.
- [ ] Unknown roll displays a no-result message.
- [ ] Public/anonymous client cannot select, insert, update, or delete `results`.
- [ ] Unapproved signed-in user cannot access the admin dashboard or mutate results.
- [ ] Main Admin can create, edit, publish/unpublish, and delete results.
- [ ] Main Admin can add a verified Regular Admin.
- [ ] Sixth total admin (one Main + five Regular) is rejected.
- [ ] Regular Admin can manage results but cannot add/remove admins.
- [ ] Regular Admin can leave the team.
- [ ] Email confirmation is required for new accounts.

## Security notes
The result lookup is public by roll number because that is the requested user experience. Roll numbers should not be highly predictable if results are sensitive. For stronger anti-enumeration protection, add CAPTCHA and rate limiting through a Supabase Edge Function before public production use. This integration never exposes the service-role key.
