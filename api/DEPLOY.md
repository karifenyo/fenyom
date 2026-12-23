# Fenyőm counter API deployment

The GitHub Pages frontend cannot issue globally unique numbers by itself. Deploy this Worker with a D1 database.

## 1. Create the D1 database

In the Cloudflare dashboard, open **Workers & Pages → D1 SQL Database**, create a database named `fenyom-counter`, then run the contents of `api/schema.sql` in its SQL console.

## 2. Deploy the Worker

Install Wrangler and authenticate:

```bash
npm install -g wrangler
wrangler login
```

Create `wrangler.toml` in the repository root using the template in `wrangler.toml.example`. Replace `REPLACE_WITH_D1_DATABASE_ID` with the database ID shown by Cloudflare.

Deploy:

```bash
wrangler deploy
```

The Worker URL will look like `https://fenyom-counter.<your-subdomain>.workers.dev`.

## 3. Connect the GitHub Pages app

Edit `counter-config.js` and set:

```js
window.FENYOM_COUNTER_API = "https://fenyom-counter.<your-subdomain>.workers.dev";
```

Commit the change. Open `https://karifenyo.github.io/fenyom/` and perform a test evaluation.

## 4. Verify

- Open `<WORKER_URL>/health`: should return `{"ok":true,"service":"Fenyőm counter"}`.
- Open `<WORKER_URL>/stats`: shows the number of registered share-button clicks.
- Repeat an evaluation in the same browser: it must return the same number.
- Use another browser/device: it should receive a new number.

## Important behavior

The number identifies a browser installation, not a verified person. Clearing site storage or using another browser/device can create another entry. This avoids fingerprinting and does not require login. The Worker does not receive camera images or contact details.


## Share-click counter behavior

The app reads the total from `/stats` when it creates a result image. The share button sends one `POST /share-click` per generated result. The button is locked after the first press; creating a new result resets that one-shot guard. This is an approximate interaction counter, not a count of unique trees or successful Facebook posts.

The GitHub repository's `counter.md` is a human-readable description/baseline only. The live total is stored in the Cloudflare D1 `counter` table; the public browser never receives GitHub write credentials.
