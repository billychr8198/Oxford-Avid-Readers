# Switching on accounts

Do these once, in the [Firebase console](https://console.firebase.google.com/project/oxford-avid-readers).
Until they are done the site works as before, and signing in shows a "not switched on yet" message.

1. **Sign-in methods.** Authentication, then Sign-in method. Enable **Email/Password** and **Google**
   (Google asks for a support email).
2. **Web address.** Authentication, then Settings, then Authorized domains. Add `billychr8198.github.io`,
   with no `https://` and no path.
3. **Database.** Firestore Database. If there is no database yet, create one and keep the ID `(default)`.
4. **Rules.** Firestore Database, then Rules. Replace everything with the contents of
   [`firestore.rules`](firestore.rules) and press **Publish**.

## Check that it works

Create an account on the site and add a book. "Saved to your account" should appear, and
`registers/<user id>` should appear in Firestore. Sign in on a second device and the book is there.

## If it does not

| Message | Cause |
|---|---|
| This way of signing in is not switched on yet | Step 1 |
| This web address has not been approved for sign-in yet | Step 2 |
| Account storage refused | Step 4, the rules are not published |
| Not saved yet. Retrying | Step 3, there is no `(default)` database, or a passing fault |

## Good to know

- The values in `js/firebase-config.js` are not secret. The rules are what protect readers.
- Readers cannot see each other's registers. You can, as the project owner, in the console.
- Each reader is one document, `registers/<user id>`: `v`, `rev`, `data`, `updatedAt`.
- An open, signed-in page checks for changes every 90 seconds and whenever it is brought
  back into view. Each check is one read.
