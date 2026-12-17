# FixDiary

FixDiary is a team debugging diary: save the errors your team has solved, search for a similar failure later, and keep dead ends beside the solution so nobody repeats the same investigation.

## Features

- Register and log in with email and password; protect API requests with JWT.
- Create, edit, and delete your own fixes.
- Search by pasting an error or stack trace. Fingerprints ignore changing paths and other incidental details, while search ranks exact matches before similar ones.
- See matching words, dead ends, and solutions in search results.
- Mark a fix as worked or didn't work, change your feedback, or undo it.

## Screenshots

| Search | Exact match | Add a fix |
| --- | --- | --- |
| ![FixDiary search results](docs/screenshots/search.png) | ![FixDiary exact match](docs/screenshots/exact-match.png) | ![FixDiary add a fix form](docs/screenshots/add-fix.png) |

## Technologies

- React 19 and Vite 6
- Node.js, Express 5, and JavaScript ES modules
- MongoDB with Mongoose 8
- JWT authentication and bcryptjs password hashing
- Node.js built-in `node:test` runner

## Architecture

```text
client/  React application, styling, and Vite development server
         └── /api proxy ──> server/
                             ├── /api/auth   registration and login
                             ├── /api/fixes  authenticated fix and search APIs
                             ├── middleware  JWT authentication and errors
                             └── models      Mongoose User and Fix schemas
server/test/phase4.test.js   API and fingerprint regression tests
docs/screenshots/            UI screenshots
```

The client sends API requests to relative `/api` URLs. During development, Vite forwards them to `http://localhost:5000`. The server stores users, fixes, and per-user feedback in MongoDB. Search normalizes error fingerprints and orders exact matches first, then results with more matching words, then higher net feedback.

## Setup on Windows PowerShell

Requirements: Node.js with npm and Docker Desktop. From the repository root:

```powershell
docker run --name fixdiary-mongo -p 27017:27017 -d mongo:8
Copy-Item server\.env.example server\.env
```

Edit `server\.env` and replace `JWT_SECRET` with a long, random secret before using the app. The example MongoDB URI selects the development database `fixdiary`.

Install the dependencies:

```powershell
npm --prefix server install
npm --prefix client install
```

If the MongoDB container already exists, start it with:

```powershell
docker start fixdiary-mongo
```

## Run

Open two PowerShell terminals at the repository root. Start the API in the first:

```powershell
npm --prefix server run dev
```

Start Vite in the second:

```powershell
npm --prefix client run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

To stop MongoDB:

```powershell
docker stop fixdiary-mongo
```

## Test and checks

Make sure the MongoDB container is running, then run from the repository root:

```powershell
npm --prefix server test
npm --prefix server run check
npm --prefix client run build
```

The server tests use only `mongodb://127.0.0.1:27017/fixdiary_test`, never the development database. They clear that dedicated test database before and after the test run.

## Known limitations

- The API and integration tests require a reachable MongoDB instance. The built-in tests use the fixed `fixdiary_test` database and do not read the app's `.env`.
- `npm audit --prefix server` reports **2 critical severity vulnerabilities** in the transitive MongoDB Node.js driver used by Mongoose. npm's suggested `npm audit fix --force` would install Mongoose 9.13.6, a breaking major-version change; this project remains on Mongoose 8, so that upgrade was not applied.
- `npm audit --prefix client` reports **0 vulnerabilities**.

## AI development experience

| Task | How Code0 helped | What I verified | Outcome |
| --- | --- | --- | --- |
| Authentication | Implemented the registration and login flow with JWT authentication. | Register returned a token. | Users can register and log in. |
| Fingerprint search | Implemented error fingerprint normalization and exact-match search. | `exactMatch` was true for the same error with a different file path. | Errors can match even when their file paths differ. |
| React UI | Built the React interface for the existing API. | Tested the UI in the browser. | The API features are available through the web interface. |
| Edit/Delete investigation | Investigated ownership controls and moved the UI's ownership check to an API-provided `isOwner` flag. | The buttons were correctly hidden because I was logged in as a non-owner. | Edit and Delete are shown only when the API marks the fix as owned by the current user. |
I also used Claude for planning, writing prompts and troubleshooting.
