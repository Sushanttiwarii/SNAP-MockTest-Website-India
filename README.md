# SNAP Mock Test

A starter online mock-exam portal built with React, TypeScript, Tailwind CSS and Supabase.

## Included
- Public student entry using name and email (no student login)
- 60-question test: 10 English, 20 Analytical & Logical Reasoning, 20 Quantitative/DI/DS, 10 Ethics/Morality/Values
- 60-minute countdown, question palette, answer selection and submission
- Server-side scoring: +1 correct, -0.25 incorrect, 0 unanswered
- Instant score and section-wise result
- Retake flow with fresh random questions; previously used questions are avoided until the unused pool is exhausted
- Admin email/password sign-in, attempts dashboard, CSV export and basic CSV question import

> This is a functional starter, not a production-hardened proctoring system. It does not prevent tab switching, screenshots or sharing of questions. The 60-minute timer is client-side in this starter; add server-enforced expiry before using for high-stakes exams.

## 1. Requirements
- Node.js 20+
- A Supabase project
- A Vercel account (for deployment)

## 2. Configure Supabase
1. Open your Supabase project.
2. Go to **SQL Editor → New query**.
3. Open `supabase/schema.sql` from this project, copy all SQL and run it.
4. Go to **Project Settings → API** (or API Keys).
5. Copy the Project URL and the publishable key (or legacy anon key). Never use `service_role` or a secret key in the browser.

## 3. Create your admin account
1. In Supabase, open **Authentication → Users → Add user**.
2. Create your admin email and a strong password.
3. Copy the new user's UUID.
4. In SQL Editor run (replace the UUID):
   ```sql
   insert into public.admin_users(user_id)
   values ('YOUR-AUTH-USER-UUID');
   ```
5. Admin login is at `/admin`. Do not share the admin password.

## 4. Run locally
```bash
npm install
cp .env.example .env
```
Edit `.env`:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
```
Then:
```bash
npm run dev
```
Open the local URL printed by Vite.

## 5. Add questions
The database must contain at least:
- 10 General English
- 20 Analytical & Logical Reasoning
- 20 Quantitative, DI & DS
- 10 Ethics, Morality & Values

Use Supabase **Table Editor → questions → Insert** or the admin dashboard CSV importer. The CSV importer expects:
```csv
section,prompt,option_a,option_b,option_c,option_d,correct_option,difficulty
General English,Choose the synonym of rapid.,Fast,Slow,Small,Weak,1,easy
```
`correct_option` is 1–4 in CSV. In the database it is stored as 0–3. For reliable CSV import, avoid commas inside question text or options in this first version.

The included project does not seed made-up exam questions. Add reviewed, original SNAP-style questions before sharing the public link.

## 6. Deploy to Vercel
1. Push this project to a private GitHub repository.
2. In Vercel choose **Add New → Project** and import the repository.
3. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Deploy. Vercel will run `npm run build`.
5. Share the Vercel domain with students.

For React Router refresh support, add `vercel.json`:
```json
{"rewrites":[{"source":"/(.*)","destination":"/"}]}
```
This file is already included.

## 7. Before public launch
- Fill and verify the question bank; check all correct options and explanations.
- Test one complete attempt and one retake.
- Check that anonymous users cannot select from `questions` or read `attempts` directly.
- Add rate limiting / abuse protection and privacy notice before collecting real student email addresses.
- Consider setting a maximum number of attempts per email if needed.
