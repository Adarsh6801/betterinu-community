# Betterinu Community

Webinars and workshops with registration, timed Zoom access, attendance, quizzes, tasks, feedback and certificates.
Built with Next.js and Supabase. The full design is in [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md).

## Try it on this computer

Needs Node 22 and Docker Desktop running.

1. `npm install`
2. `npm run db:start`. The first run downloads Supabase.
3. Copy `.env.example` to `.env.local`. Run `npx supabase status` and copy in the API URL, publishable key and secret key.
4. `npm run dev`, then open http://localhost:3000

Email is off until an admin turns it on, so new accounts work straight away.

To make yourself an admin, create an account on the site, then run this with your email:

```sh
docker exec supabase_db_session-site psql -U postgres -c "insert into public.user_roles (user_id, role) select id, 'admin' from public.profiles where email = 'you@example.com'"
```

Then sign in to the admin panel at http://localhost:3000/admin/login. It is separate from the website and only accepts admin accounts.

`npm run db:reset` erases the local database and loads the sample sessions again.

## Go live

### 1. Supabase

1. Create a project at supabase.com and save its database password.
2. Run `npx supabase login`, `npx supabase link`, then `npm run db:push`. This creates the tables, rules and file storage. Sample content is not sent.
3. **Authentication > URL Configuration:** set Site URL to your website address.
4. **Authentication > Sign In / Providers:** keep "Confirm email" on and set the minimum password length to 8. The website handles sign-up itself, so nobody is asked to confirm while email is off.

You do not need to enter SMTP details in Supabase.

### 2. Hosting

1. Put this folder in a GitHub repository and import it at vercel.com (or another Next.js host). Vercel's free plan is for non-commercial use only.
2. Add every setting from `.env.example`, using your live Supabase keys and website address.
3. Deploy, create your account on the live site, then run this in Supabase's SQL Editor:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from public.profiles where email = 'you@example.com';
```

Sign in to the admin panel at `/admin/login`. To make someone else an admin, open them in **Admin > Users**.

### 3. Email (optional)

Email is off by default and nothing is sent. To turn it on, open **Admin > Email**, enter your SMTP details, tick **Send emails from this website** and save. The website checks the connection first. For Gmail, use `smtp.gmail.com`, port 465 and an app password.

| | Email off | Email on |
|---|---|---|
| New accounts | Work straight away; the address is not checked | The person confirms their email first |
| Session updates, reminders, certificates | Seen on the website only | Also emailed |
| Forgotten password | An admin opens the person in **Admin > Users**, makes a link and sends it privately | The person gets a link by email |

The SMTP password is encrypted with a key made from your Supabase secret key. If you replace that secret key, enter the SMTP password again.

Most emails go out immediately. Reminders and retries need a job every five minutes. In Supabase's SQL Editor, replace the two values and run:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('YOUR_JOBS_SECRET', 'jobs_secret');
select cron.schedule('session-site-emails', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://your-site/api/jobs/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'jobs_secret')),
    timeout_milliseconds := 60000);
$$);
```

### Before you invite people

- Have the draft text on the Privacy and Terms pages reviewed. It is in `src/app/(public)`.
- Visitors see times in the time zone of their own device. Admins enter times in the site time zone, which is India unless you change it in the settings.
- Create a certificate design in the admin panel. There is none on a new live site. You can upload `public/betterinu-logo.png` as its logo.
- Supabase's free plan has no automatic backups and pauses after a week without activity.

## Running a session

1. **Admin > Sessions > Add session.** Choose webinar or workshop, add tags, choose a certificate design, and set it to Published.
2. Open the **Questions and conditions** tab, select what people must complete and add questions.
3. In Zoom, create a **new meeting** with a passcode and the waiting room on. Click **Schedule this session** (or **Admin > Schedule**), add every date you will run it and paste each Zoom link.
4. Start the Zoom meeting. People can click Join from 10 minutes before the start until 30 minutes after the end. Admit names that match your list.
5. Note or screenshot the Zoom participant list before you end the meeting.
6. Open the date, tick who attended, and click **Finish attendance**. Certificates are issued now, and emails go out if email is on.

## People and discussions

- Everyone gives a phone number when they sign up. Accounts made earlier are asked for it before their next registration. Only admins can see it.
- In **Admin > Users**, tick people to mark them as Betterinu students or put them in a batch. Create batches in **Admin > Batches**.
- **Discuss** is the heart of the site. Signed-in users write posts with a category, tags and Markdown (including code blocks), vote posts and comments up or down, and reply under comments. Admins can pin posts. Posts in **Doubts** wait for the team until an admin answers. Admins answer in **Admin > Discussions**, where the menu shows how many are waiting. Admin replies carry a **Betterinu team** tag, and students carry a **Betterinu student** tag.

## Tests

- `npm test` checks the database rules and shared code. It needs no setup.
- `npm run test:e2e` walks through the whole site in Microsoft Edge. It needs the local Supabase, plus `npm run build` and `npm run start`. It adds test records to the local database and removes them at the end.

## Not built yet

Automatic Zoom attendance, which needs Zoom Pro. See stage 2 in the plan.
