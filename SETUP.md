# Setup

For whoever runs the site. People using the app only need the [README](README.md).

Every push to `main` runs the tests and publishes the `docs` folder to GitHub Pages.

## Turn on automatic eBay prices (free, one time)

1. Sign up at <https://developer.ebay.com>. Approval can take about a day.
2. Create a **Production** keyset. eBay asks about "Marketplace account deletion" notifications before it activates the keys. Read the exemption option and choose what applies: this project saves price estimates, and no eBay user data. Then turn on **OAuth** for the keyset on the Application Keys page, or eBay answers "client is not authorized to use this authorization grant type".
3. In this repository, open **Settings > Secrets and variables > Actions** and add `EBAY_CLIENT_ID` (App ID) and `EBAY_CLIENT_SECRET` (Cert ID).
4. Open **Actions > Publish site and prices > Run workflow**.

Without keys everything else works. Each figure links to eBay and Mercari listings, and a value can be typed in.

Prices refresh about every six hours. Each refresh starts a countdown for the next one, shown in **Actions** as **Wait for the next price refresh** with the status *Waiting*. The wait is set in **Settings > Environments > price-timer > Wait timer** (350 minutes). In a copy of this project, create that environment first, or the countdown stops with an error. GitHub's own schedule skips most of its runs, so it is only a backup. Each refresh uses about 960 lookups, which stays under eBay's limit of 5,000 a day.

[eBay's API license](https://developer.ebay.com/join/api-license-agreement) limits how its data may be used. It bars using it to "suggest or model prices" for eBay items, and mixing it with other sources in one display. Whether a collection value like this one is allowed is for eBay to say, so ask their developer support. Removing the two secrets switches automatic prices off.

## Accounts

Sign-in uses Firebase's free Spark plan, which needs no card. This site uses the project `shelfie-e14d4f`.

Only people with an access code can store anything, which keeps strangers from using up the free quota. [firestore.rules](firestore.rules) enforces it, not just the app.

- **Make a code:** sign in with the owner's account and open **Profile > settings button > Access codes**. Type a name, tap **Make code**, then **Share**. Each code works once.
- **Remove someone:** tap **Remove** next to their name. They can't save or read online after that, their profile and its pictures are deleted, and their username is free again. What they already stored stays in the database until you delete `users/<their id>` in the [Firebase console](https://console.firebase.google.com/project/shelfie-e14d4f/firestore).

Profiles and friends use the same project. The rules make sure each username belongs to one person, can change once every 7 days, and that a profile only opens for friends. A pet's card in `pets/<their id>` opens for friends only while its owner lets pets visit. Profile photos and banners are small files in `pics/<their id>`, with the same readers.

Someone can delete their own account in the app. That also uses up their access code. The code's record stays in the list until you remove it.

After changing `firestore.rules`, publish it with `npx firebase-tools deploy --only firestore:rules`. Pushing to GitHub doesn't do that.

The app checks that new passwords have 8 characters, a capital letter and a symbol. To have Firebase check it too, turn on the same rules under **Authentication > Settings > Password policy** in the Firebase console.

To use your own project instead:

1. Create one at <https://console.firebase.google.com>, with a Firestore database and a web app.
2. Put its id in `.firebaserc`, and its `apiKey` and `projectId` in [docs/js/account-config.js](docs/js/account-config.js). Both are public identifiers, not secrets. [firestore.rules](firestore.rules) is what protects the data.
3. Run `npx firebase-tools login`, then `npx firebase-tools deploy --only firestore:rules,auth`.
4. Make the owner's code: in the Firestore console, add a collection `codes` with a document whose ID is 8 characters from A-Z and 2-9. Give it the fields `name` (string), `uid` (empty string), `owner` (boolean, true) and `made` (number, 0). Create your account with that code. Keep it private until you do.

Leave both values in `account-config.js` empty to hide accounts.

`creator` in the same file is the account that every member becomes friends with, once. Its name is shown in gold. `uid` is the **User UID** from **Authentication > Users**, and `handle` is that account's current username. If the username changes, change it here too, or nobody new is added. In a copy of this project, use your own account or take `creator` out, and update the line about it in [privacy.html](docs/privacy.html).

## Work on it

```
npm start            # http://localhost:8080
npm test
npm run test:rules   # attacks the database rules in an emulator (needs Java 25+)
npm install && npm run catalog   # pull new sets, make every picture the same size, make set pictures
```

Box photos for sets are listed in [tools/boxes.json](tools/boxes.json). A set without one gets a line-up of its figures.

The picture step downloads a background remover once (170 MB, kept in `node_modules/.cache`) and lines every figure up by its eyes and feet. To redo some of them, run `ONLY=<part of the id> node tools/build-pictures.mjs`. If a figure's face isn't found, add its eyes to [tools/faces.json](tools/faces.json).
