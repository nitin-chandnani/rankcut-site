# rankcut.digital static site

A static page (no server, no cookies, no forms). "Request access" and "Get in touch" open an email to support@rankcut.digital.

Files: `index.html`, `privacy.html`, `static/` (CSS, the animated demo script, font, favicon), `vercel.json` (clean URLs; old links such as /app, /terms and /refunds redirect to the home page).

## Deploy on Vercel (free Hobby plan), about 10 minutes

1. Unzip this folder on your laptop and open a terminal in it.
2. `npx vercel` and sign in when asked. Accept the defaults: no framework, no build command, output directory `.`
3. Open the preview URL it prints and check the page.
4. `npx vercel --prod`
5. Vercel → the project → Settings → Domains → add `rankcut.digital` and `www.rankcut.digital`.
6. At your DNS provider, replace the old A record (it pointed at the deleted Hetzner server 2.29.169.192) with the records Vercel shows. **Do not touch the MX, SPF or DKIM records**, or the support@rankcut.digital mailbox stops working.
7. Within an hour or so, https://rankcut.digital shows the new page and https://rankcut.digital/privacy the privacy policy.

Alternative to the CLI: put this folder in a GitHub repo and use Vercel → Add New → Project → Import.

## Editing

- Email address: search for `support@rankcut.digital` in `index.html` and `privacy.html`.
- The phone demo and word-colour picker run entirely in the browser (`static/landing.js`).
