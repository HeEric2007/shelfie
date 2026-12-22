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

## Accounts

Sign-in uses Firebase's free Spark plan, which needs no card. This site uses the project `shelfie-e14d4f`.

**After making the accounts you need, close sign-ups** so strangers can't use up the free quota: in the [Firebase console](https://console.firebase.google.com/project/shelfie-e14d4f/authentication/settings), open **Authentication > Settings > User actions** and turn off **Enable create (sign-up)**. Existing accounts keep working.

To use your own project instead:

1. Create one at <https://console.firebase.google.com>, with a Firestore database and a web app.
2. Put its id in `.firebaserc`, and its `apiKey` and `projectId` in [docs/js/account-config.js](docs/js/account-config.js). Both are public identifiers, not secrets. [firestore.rules](firestore.rules) is what protects the data.
3. Run `npx firebase-tools login`, then `npx firebase-tools deploy --only firestore:rules,auth`.

Leave both values in `account-config.js` empty to hide accounts.

## Work on it

```
npm start            # http://localhost:8080
npm test
npm run test:rules   # attacks the database rules in an emulator (needs Java 25+)
npm install && npm run catalog   # pull new sets from the official sites
```
