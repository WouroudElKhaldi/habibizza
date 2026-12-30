# Open Habibizza on this computer

## Start
1. In the folder `habibizza`: `pnpm dev`. The first start also makes the database and fills it with the example restaurant.
2. Open `http://localhost:3000` for the website, `http://localhost:3000/dashboard` for the staff.

## The owner, the first time
1. `pnpm dev` prints a link. `pnpm staff` prints it again.
2. Open the link and choose a password.
3. Sign in with `nour@example.com` and this password.
4. The page shows a square code. Scan it with an authenticator app on your phone, for example Google Authenticator, and type the six digits.
5. Write down the ten recovery codes. Each one lets you in once without the phone.

## The rest of the staff, to try things
- `pnpm staff` lists everybody, with one password and one PIN for all. They are made on this computer and stand in `infra/local/staff.json`, which never goes to GitHub.
- For the second step: `pnpm staff code`.
- Forgot the password? The page sends a code. On this computer letters are files in `infra/local/mail`.

## A tablet of the restaurant
1. Sign in as owner or manager, then Tablets, Add a tablet.
2. Scan the code with the tablet, or choose "This device is the tablet".
3. Everybody chooses a PIN once: sign in with email, tap your name at the top, My PIN.
4. After that a name and six digits are enough. Without a touch the tablet locks after five minutes, but not in the kitchen. A PIN opens only this branch, and never changes roles, settings or refunds.

## Two restaurants in one address
| | Real | Example |
|---|---|---|
| Open | `/dashboard`, with a sign-in | "Look at the example restaurant" on the sign-in page, or `/dashboard/demo` |
| Orders from | the staff pages | also the phone app and the table page, until they use the server too |
| Data | the database | only this browser |

Each window chooses for itself. The way back: Demo, then "Back to the real restaurant". The example exists only on `localhost`.

Only the example, without a server: start with `NEXT_PUBLIC_API_URL` set to nothing. The browser tests do the same.
