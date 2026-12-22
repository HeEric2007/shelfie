# Setup

For whoever runs the site. People using the app only need the [README](README.md).

Every push to `main` runs the tests and publishes the `docs` folder to GitHub Pages.

## Turn on automatic eBay prices (free, one time)

1. Sign up at <https://developer.ebay.com>. Approval can take about a day.
2. Create a **Production** keyset. eBay asks about "Marketplace account deletion" notifications before it activates the keys. Read the exemption option and choose what applies: this project saves middle prices, and no eBay user data.
3. In this repository, open **Settings > Secrets and variables > Actions** and add `EBAY_CLIENT_ID` (App ID) and `EBAY_CLIENT_SECRET` (Cert ID).
4. Open **Actions > Publish site and prices > Run workflow**.

Without keys everything else works. Each figure links to eBay and Mercari listings, and a value can be typed in.

eBay's API license limits how its data may be used, including for pricing tools. Read it before using this for anything beyond a personal collection.

## Turn on accounts (free, one time)

This adds a sign-in under Settings that keeps the collection online and in step across devices. It uses Firebase's free Spark plan, which needs no card.

1. Create a project at <https://console.firebase.google.com>. Google Analytics can stay off.
2. **Authentication > Sign-in method:** enable **Email/Password**.
3. **Firestore Database:** create one in production mode. In **Rules**, paste everything from [firestore.rules](firestore.rules) and publish.
4. **Project settings > General > Your apps:** add a web app. Copy its `apiKey` and `projectId` into [docs/js/account-config.js](docs/js/account-config.js) and push. Both are public identifiers, not secrets.
5. In [README.md](README.md), update "Can anyone see my collection?" and "Keep it safe" to mention accounts.
6. After making the account, turn off new sign-ups in **Authentication > Settings > User actions** so nobody else uses the free quota.

## Work on it

```
npm start            # http://localhost:8080
npm test
npm install && npm run catalog   # pull new sets from the official sites
```
