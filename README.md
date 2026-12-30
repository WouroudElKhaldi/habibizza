# Habibizza

The phone app, the table page and the staff screens of one pizza restaurant.
Everything runs on your computer with pretend data: no real orders, no real money.

## Before the first start

You need [Node.js](https://nodejs.org) 24 or newer. Open PowerShell in this folder.

```powershell
npm install -g pnpm@12.10.0
```

```powershell
pnpm install
```

## Start

```powershell
pnpm dev
```

Then open <http://localhost:3000>. That is the website: Home, About us and Contact us. Everything for staff is under <http://localhost:3000/dashboard>; "Try the whole restaurant" there leads to every screen, and to phone, table and kitchen side by side.
The phone app takes about a minute to build after a start. Press `Ctrl + C` to stop everything.

| Address | What it is |
| --- | --- |
| <http://localhost:3000> | Website, with <http://localhost:3000/about> and <http://localhost:3000/contact> |
| <http://localhost:3000/dashboard> | Staff sign in, then all staff screens |
| <http://localhost:3000/dashboard/floor-plan> | Arrange the restaurant: floors, tables, kitchen, bar, toilets |
| <http://localhost:3000/dashboard/demo> | Try the whole restaurant: links to every screen |
| <http://localhost:3000/dashboard/demo/together> | Phone, table and staff side by side |
| <http://localhost:3000/app> | Phone app |
| <http://localhost:3000/t/habibi-1> | Table 1 (tables 1 to 12) |
| <http://localhost:3001/v1/health/live> | API, only a sign of life for now |

On any staff screen, tap the name at the top to become someone else. The old addresses without `/dashboard` still arrive.

Always use port 3000. Windows on the same address share one restaurant, so an order in one shows up in the others.

## On your own phone

Install **Expo Go** from the app store. The phone and the computer must be on the same Wi-Fi.

```powershell
pnpm phone
```

Scan the code with the phone. On a real phone the app has its own pretend restaurant, so its orders do not reach the computer.

## Good to know

- **Start again:** open a staff screen, press `Ctrl + .` and choose "Reset the whole demo".
- **"Port is already in use":** that part is already running, perhaps in another window. Nothing is broken.
- **Only build the phone app at `/app` again:** `pnpm phone:web`
- **Check the code:** `pnpm typecheck` and `pnpm test`
- **Check the staff pages in a browser, on a real server of their own:** `pnpm e2e:server`
