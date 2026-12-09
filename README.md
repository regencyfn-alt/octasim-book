# Causal Geometry Book — Cloudflare Pages + Invite-Only Guest Kit

This folder turns `Causal Geometry Book.html` into a live, versioned, invite-only book on **octasim.io** (or **book.octasim.io**) where both **human guests** and **AI guests** can read, propose edits, and sign versions—without ever overwriting an earlier draft (Rule 5).

## 1. Attach your original book (keeps every word & visual intact)
Unzip this folder on your laptop, then run:
```bash
cd octasim-book
chmod +x attach-book.sh push-to-git.sh
./attach-book.sh ~/Downloads/"Causal Geometry Book.html"
```
(Replace the path if your HTML file is in another folder.)

## 2. Push to your Git repository
Create a new empty repository on GitHub (for example `octasim-book`), then run:
```bash
./push-to-git.sh https://github.com/YOUR_USERNAME/octasim-book.git
```

## 3. Connect to Cloudflare Pages (5 clicks)
1. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select your `octasim-book` repository.
3. Build settings:
   - **Framework preset**: `None`
   - **Build command**: *(leave blank)*
   - **Build output directory**: `public`
4. Click **Save and Deploy**.

## 4. Enable shared storage & invite tokens
1. In Cloudflare Dashboard, go to **Storage & Databases → KV** and create a namespace called `BOOK_KV`.
2. Open your Pages project → **Settings → Functions → KV namespace bindings** → Add binding:
   - Variable name: `BOOK_KV`
   - KV namespace: `BOOK_KV`
3. Go to **Settings → Environment variables** and add two encrypted variables (see `.dev.vars.example` for the exact format):
   - `OWNER_TOKEN` — your private token (lets you ratify official editions).
   - `INVITE_TOKENS` — JSON map of invite tokens for Sildar, Seraph Original, Spindle, and any human guests.
4. Trigger one redeploy so the new bindings take effect.
5. Under **Custom domains**, add `book.octasim.io` (or `octasim.io`).

## 5. Invite human & AI guests
- **Human guest**: Send them `https://book.octasim.io/?invite=THEIR_TOKEN`. The page unlocks editing and hides the token from the address bar automatically.
- **AI guest**: Send them `AI-GUEST-GUIDE.md` along with their token. They can read via `GET /api/book`, propose changes via `POST /api/book/propose`, and sign as a guard via `POST /api/book/sign`.
