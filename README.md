# JobConnect — VS Code edition

## Requirements
- VS Code
- Node.js 24 LTS
- pnpm 12.18.0 (`npm install -g pnpm@12.18.0` if it is not installed)
- PostgreSQL 16, including a running local PostgreSQL service

## First setup
1. Extract the ZIP and open the **JobConnect-VSCode** folder in VS Code.
   Open the folder containing this README and package.json, not an individual file.
2. Open Terminal > New Terminal and run:

       pnpm install --frozen-lockfile

3. Run `pnpm setup`. This creates `.env` if missing and generates a private SESSION_SECRET.
   If updating, copy your existing private `.env` FIRST, then run setup. Existing secrets are preserved.
4. Use pgAdmin to create a NEW EMPTY database called `jobconnect_vscode`.
5. Edit DATABASE_URL in `.env`: set your local PostgreSQL username and password
   and confirm the database name is `jobconnect_vscode`. URL-encode special characters in passwords.
   No original database credentials or environment secrets are supplied.
   Set ADMIN_EMAIL and ADMIN_PASSWORD in the same `.env` file to the credentials
   you want for local admin login. Do not leave the example placeholders.
   Use a unique strong password of 8–128 characters; these are server-only settings.
    Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM to enable
    email verification and password-reset codes. For Gmail, use a Gmail app password.
    SMTP credentials are placeholders only and must be supplied in your private `.env`.
6. Run:

       pnpm db:restore
       pnpm doctor
       pnpm dev

7. Open **http://localhost:8081** in Chrome or Edge.
   The backend uses http://localhost:8080. Keep the terminal running.
   Ctrl+C stops the development processes.

These commands work in Windows PowerShell, macOS and Linux terminals.
If PowerShell blocks pnpm.ps1, use a Command Prompt terminal in VS Code or use
pnpm.cmd instead of pnpm.
The browser can request microphone/camera permissions on localhost.
Use the browser's responsive/device toolbar for a phone-sized preview.

## VS Code controls
- Terminal > Run Task > Run JobConnect starts both services.
- `pnpm dev:api` starts only the API.
- `pnpm dev:mobile` starts only the Expo web frontend.
- `pnpm dev:phone` starts the API and the Expo Go LAN development server.
- Stop a running API before starting the Debug API launch configuration (F5).
  Run `pnpm dev:mobile` separately while debugging the API.
- Restart the API after changing backend code. Expo hot-reloads frontend changes.
- `pnpm typecheck` checks the workspace.
- `pnpm build` builds the API and exports the web frontend.
- `pnpm serve:web` serves the built frontend on port 8081; start the API separately.
- Change API_PORT, EXPO_PORT and EXPO_PUBLIC_API_URL together if the defaults
  are occupied. Restart Expo after changing public environment variables.

## Included database and data limits
`database/jobconnect-development.sql` contains the application's PostgreSQL schema
only. It does not include member records, emails or password hashes. `pnpm db:restore`
refuses to restore over a database that already contains tables.

Ordinary app accounts, bios, posts, comments, likes, saved posts, conversations,
voice notes and appearance settings are device-local AsyncStorage data.
They are NOT contained in the server SQL. A new localhost browser origin starts
with its own separate device data. Sample profiles/posts/bios remain in source.
The optional `database/export-browser-data.js` can download the app data from
the browser/origin where you previously used the app: open that app's developer
console, paste/run the helper, and save the resulting JSON privately.
Native device storage and native cached media need a separate device-side export.
There is no automatic device-data import in this package.

Keep your `.env` and any browser-data exports private. Environment secrets,
dependencies, caches, build outputs, member records and active calling sessions
are not included.

## Updating an existing VS Code installation
Keep a backup of your existing project and keep your existing `.env` private.
Extract this download into a separate folder. Copy your existing `.env` into it,
then run `pnpm setup` to add any missing SESSION_SECRET. Configure admin credentials if missing.
Install dependencies with `pnpm install --frozen-lockfile`, run `pnpm setup`, then `pnpm app:check` and `pnpm dev`.
Keep using the same local PostgreSQL database. Do NOT run `pnpm db:restore` when
updating an existing database: the included SQL is a separate backup, not an
update/migration command. Normal startup does not replace your database.
Use the same browser and localhost port to keep that browser's device-local data.
Do not clear browser storage. Data in another origin or phone is not automatically
transferred by changing project folders.

## OTP troubleshooting and startup checks
- SESSION_SECRET is required. Setup/startup generates it privately only when missing or still a placeholder.
- `pnpm app:check` checks configuration, database columns/write permissions/conflict index and SMTP login.
- The Home feed loads from the shared API when opened and refreshes every 15 seconds while active.
- Other members' posts now remain visible in Home, Search, opportunity details and Saved even when their accounts are not saved on your device.
- `pnpm email:test` additionally sends one test email to SMTP_USER (your sending account).
- Verification failures report the stage and a safe error code on screen and in the API terminal.
  They never log the OTP, password, email address or raw database query.
- API port 8080 and Expo port 8081 must be free. Startup stops with a clear error if occupied.
  Apache/httpd on port 8080 must be stopped to keep using that port. No unrelated process is stopped automatically.
- `TcpTestSucceeded=True` alone only proves a listener exists; use `/api/healthz` to check JobConnect.
- Gmail SMTP acceptance is not proof of inbox delivery. Check the actual recipient and Spam.
- Password reset intentionally returns success for an unknown email without sending any message.
  Create/verify an account in this local database first; accounts from another environment are not copied into the ZIP.
- A change to .env requires restarting API and Expo. After source edits, restart the API to rebuild it.

## Windows quick start for an existing database
Keep the old project and database. Extract this ZIP to a new folder and open JobConnect-VSCode.
Copy your private .env into this folder. Do not send it to anyone.
Run each command separately in a PowerShell terminal in that main folder:

```powershell
& "$env:APPDATA\npm\pnpm.cmd" install --frozen-lockfile
& "$env:APPDATA\npm\pnpm.cmd" setup
& "$env:APPDATA\npm\pnpm.cmd" app:check
& "$env:APPDATA\npm\pnpm.cmd" dev
```

If this pnpm path does not exist but `pnpm --version` works, use `pnpm` instead.
The ZIP explicitly allows only its required dependency build scripts. Do not restore an existing database.
Use separate `dev:api` and `dev:mobile` commands instead of `dev` if you want two terminals.
Never run both approaches simultaneously.

## Latest changes in this download
- User/Admin selection appears before the ordinary sign-up/log-in screen.
- Admin login checks server-side credentials and requires fresh credentials on entry.
- Admin Report List shows reporter and reported account names/usernames, reasons, report counts and timestamps.
- Admin PDF export includes both the Job Posted List and Report List tables.
- Admin preview includes three clearly marked training reports; live admin data stays separate.
- Accounts reported more than twice are banned and cannot sign in again.
- PDF exports include both admin tables without the training-example banner.
- Member feed no longer labels sample posts as “not a saved member post.”
- Profile and Edit profile use the newly supplied grey profile-picture placeholder.
- Log Out asks for confirmation; Cancel leaves the account signed in.
- Current mobile/API source, generated API clients and PostgreSQL backup are included.
- VS Code email delivery uses locally configured SMTP; local admin backups download from PostgreSQL.

## Mobile devices and hosting
The standard local setup is the web application running on your computer.
For a physical device, set EXPO_PUBLIC_API_URL to an API address reachable from
that device, rather than localhost (which refers to the device itself).
Browser voice/video requires a secure browser context: localhost is supported;
remote/LAN browser use requires HTTPS. Network/firewall permissions and a
suitable public API address must be configured when hosting outside localhost.
No cross-device messaging or account-storage migration is introduced by this export.

To use Expo Go on your phone:
1. Connect the computer and phone to the same Wi-Fi.
2. On Windows, run `ipconfig` in VS Code's terminal and find your Wi-Fi IPv4 address.
3. Set EXPO_PUBLIC_API_URL in `.env` to `http://YOUR_COMPUTER_WIFI_IP:8080`
   (replace the example IP; keep API_PORT in sync). Do not use localhost for a phone.
4. Stop any existing development commands, then run `pnpm dev:phone`.
5. Allow Node.js through Windows Firewall on your private network.
6. Scan the LAN QR code using a compatible Expo Go installation.
The development servers must stay running. Native Expo Go startup depends on
your device/Expo Go version and local network; it is not proven by a browser test.
For browser mode again, restore EXPO_PUBLIC_API_URL to http://localhost:8080
and run `pnpm dev` instead.
