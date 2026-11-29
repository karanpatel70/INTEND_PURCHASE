# Google sign-in setup

Until `GOOGLE_CLIENT_ID` is set, the app keeps the old email + password sign in. Once it is set:

- IIT Ropar users (`@iitrpr.ac.in` only) click **Sign in with Google**.
- A known user is signed in. A new one fills the sign-up form (no password) and waits for the Admin.
- When the Admin authorises them, they get an email with a **6-character approval password**. They type it when they approve, forward or change something.
- Existing `@iitrpr.ac.in` users just use Google. Their current password stays their approval password. They can get a new one from **My profile**, or the Admin can reset it.
- The **Admin** account (e.g. `admin227`) keeps the email + password sign in, via the **Admin sign in** link. The password sign in works only for Admin accounts.

## 1. Create the Client ID (one time, about 10 minutes)

1. Open https://console.cloud.google.com/ and sign in. A college Google account is best, so the project belongs to the institute.
2. Top bar → **Select a project** → **New project**. Name it `Purchase Indent System` → **Create**.
3. Left menu → **APIs & Services** → **OAuth consent screen**.
   - User type: **Internal** if you are signed in with an `@iitrpr.ac.in` Workspace account. This limits sign-in to the college. Otherwise choose **External**.
   - App name: `Purchase Indent System`. Support email and developer email: yours.
   - Scopes: keep the defaults (`email`, `profile`, `openid`). Save.
   - With **External**: publish the app (**Publish app**), or add testers under **Test users**.
4. **APIs & Services** → **Credentials** → **Create credentials** → **OAuth client ID**.
   - Application type: **Web application**.
   - **Authorized JavaScript origins**: the exact address people open, for example `https://pis.iitrpr.ac.in`. For local work, also add `http://localhost:5173` (and `http://localhost` if needed).
   - Redirect URIs: none needed.
   - **Create**, then copy the **Client ID**. It looks like `1234-abc.apps.googleusercontent.com`. No client secret is needed.

## 2. Put it on the server

In `backend/.env`:

```
GOOGLE_CLIENT_ID=1234-abc.apps.googleusercontent.com
```

Restart the backend. The login page shows the Google button. The frontend reads the id from the backend (`GET /api/auth/config`), so nothing else changes.

## Important: HTTPS and a domain name

Google does **not** accept a plain IP address such as `http://178.93.119.112` as an origin. Only `http://localhost` may use plain http. So the live server needs:

- a domain name, e.g. `pis.iitrpr.ac.in` from the institute IT team, or any domain pointed at the server; and
- HTTPS, e.g. a free Let's Encrypt certificate with nginx + certbot.

Also set `FRONTEND_URL` in `backend/.env` to that `https://` address, so links in emails point to it.

## Emails

The approval password is sent by email, so SMTP must work (`SMTP_*` in `backend/.env`).

- If the mail cannot be sent, **Reset password** says so and does not change the password.
- The Admin can then type a 6-character password by hand under **Users → (person) → Backup**, and tell the user.
