# Edir Contribution Collector (Chapa)

A small, self-hosted website so an Edir (community/burial association) can
collect monthly member contributions online through **Chapa**, Ethiopia's
payment gateway — instead of a committee member going door to door with a
paper register.

- Members look themselves up by phone number, see which months they owe,
  tick the months they want to pay, and are sent to Chapa's checkout.
- An admin dashboard lets the committee add/edit members, see who's paid
  and who's outstanding, and mark cash payments manually (for members who
  still pay in person).
- No database server to install — data is stored in a local JSON file
  (`data/db.json`), which is enough for a single Edir's member list.

## 1. Requirements

- [Node.js](https://nodejs.org) 18 or later
- A Chapa account: register at https://dashboard.chapa.co
- (For local testing) a tunnel tool like [ngrok](https://ngrok.com), because
  Chapa needs to reach your server over the public internet to confirm
  payments.

## 2. Setup

```bash
cd edir-chapa
npm install
cp .env.example .env
```

Open `.env` and fill in:

| Variable | Where to get it |
|---|---|
| `CHAPA_SECRET_KEY` | Chapa Dashboard → Settings → API keys. Use the **test** secret key first (`CHAPA-SECK-TEST-...`) to try it safely, switch to the live key when you're ready to collect real money. |
| `CHAPA_WEBHOOK_SECRET` | Same secret key, unless Chapa's dashboard gives you a separate webhook signing secret under Settings → Webhooks. |
| `APP_BASE_URL` | The public URL of this app (e.g. your ngrok URL while testing, or your real domain once deployed). Chapa uses this to send payment confirmations back to you. |
| `ADMIN_PASSWORD` | Any password you choose for the committee dashboard. |
| `EDIR_NAME` | Shown on the site header, e.g. "Abay Edir". |

Run it:

```bash
npm start
```

- Member payment page: `http://localhost:3000`
- Admin dashboard: `http://localhost:3000/admin.html`

### Making it reachable by Chapa (local testing)

Chapa confirms payments by calling your server directly (a "webhook"), so
`localhost` alone won't work for real test payments. While developing, run:

```bash
ngrok http 3000
```

Copy the `https://....ngrok-free.app` URL into `APP_BASE_URL` in `.env`,
restart the server, and use that same URL to open the site in your browser.

## 3. How the money flow works

1. A member enters their phone number and selects unpaid months.
2. The server calls Chapa's `/v1/transaction/initialize` endpoint and
   redirects the member to Chapa's hosted checkout (cards, Telebirr, CBE
   Birr, etc. — whatever your Chapa account has enabled).
3. After paying, Chapa sends the member back to `payment-result.html`,
   **and** separately calls your server's webhook
   (`/api/payments/webhook`) to confirm the payment server-to-server. Both
   paths call Chapa's `/v1/transaction/verify` endpoint before marking
   anything as paid — the redirect alone is never trusted on its own.
4. Confirmed months are stamped "paid" in the member's ledger.

## 4. Adding members

Go to the admin dashboard, sign in with `ADMIN_PASSWORD`, and click
**+ Add member**. Set each member's monthly contribution amount and the
month they joined — the app automatically builds their ledger from that
month to the current one.

Members who still pay in cash can be marked paid manually from the
**View** action on their row.

## 5. Deploying for real use

- Deploy to any Node host (Render, Railway, a small VPS, etc.) and point
  `APP_BASE_URL` at your real domain over HTTPS — Chapa requires HTTPS
  callback/return URLs in live mode.
- Switch `CHAPA_SECRET_KEY` to your **live** key once your Chapa business
  account is verified.
- Back up `data/db.json` regularly (it's your entire member and payment
  record).
- The admin login here is a single shared password, fine for a small
  committee. If you want individual logins per committee member, or
  audit logs of who changed what, that's a natural next step to add.

## 6. Project layout

```
server.js              Express app entry point
chapa.js                Chapa API wrapper (initialize + verify)
db.js                    Tiny JSON-file datastore
contributions.js         Builds each member's monthly ledger
helpers.js                Month math helpers
middleware/adminAuth.js  Password check for admin routes
routes/members.js        Member CRUD + public lookup
routes/payments.js       Payment initialize/verify/webhook
public/                  Member page, admin dashboard, styling
```
