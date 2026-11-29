# Customer accounts (/login/)

Customers sign in or create an account at **/login/** (the person icon in the header). The page uses
**Supabase Auth** in the browser with the same `SUPABASE_URL` and publishable key as the catalogue, so there is
no server to run. Until those are set, the page still shows, and submitting tells people accounts aren't live yet.

## One-time setup in Supabase

1. **Authentication → URL Configuration**
   - Site URL: `https://zephyrconsulting.co.za`
   - Redirect URLs: add `https://zephyrconsulting.co.za/login/**` and `http://localhost:4321/login/**`
2. **Authentication → Sign In / Providers → Email**: keep it on. Leave "Confirm email" on, so new customers
   confirm their address before they can sign in. Set the minimum password length to 8 to match the form.
3. **Social sign-in (optional)**: enable Google (and any others) under Providers with the client ID and secret
   from Google Cloud. List the ones you enabled in `SUPABASE_AUTH_PROVIDERS` (e.g. `google,facebook`).
4. **Authentication → Emails**: edit the "Confirm signup" and "Reset password" templates with Zephyr branding.
   For real volume, set up custom SMTP (the built-in sender is rate-limited).

## What the page does

- **Sign in** with email + password, or a social button. "Remember me" keeps the session after the browser
  closes; unticked, it ends with the tab.
- **Create account** with full name (saved as `full_name` in the user's metadata), email and password.
- **Forgot password?** emails a reset link that brings the customer back to /login/ to choose a new password.
- `?next=/some/page/` sends the customer to that page after signing in, e.g. a "Sign in to buy" link on a
  product page can use `/login/?next=/products/cvforge/`. Only same-site paths are accepted.
- `/login/#signup` opens straight on the Create account side.

Customers appear in Supabase under **Authentication → Users**.
