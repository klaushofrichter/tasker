# Setting up `gws` and Google Cloud for Tasker

Tasker talks to Google Tasks through [`gws`](https://github.com/googleworkspace/cli), the Google
Workspace command-line tool. You need this only with **Settings → Sync with Google Tasks** on (the
default). Without it, choose **Only on this Mac** or **Try it with sample tasks** when Tasker first
opens (or turn sync off in Settings); you can come back to this guide and turn sync on any time.

This guide sets up:

1. `gws` itself,
2. a small Google Cloud project that lets `gws` sign in to your Google account, and
3. a **separate `gws` profile** for Tasker, so Tasker can use a different Google account than your
   everyday `gws` login (for example a personal @gmail.com account for tasks and a work account for
   everything else).

Allow about fifteen minutes. You need it once per Mac.

## 1. Install `gws`

```sh
brew install googleworkspace-cli
gws --version
```

Use the formula `googleworkspace-cli`. Homebrew also has an unrelated formula called `gws`
(a git workspace manager) that installs a command with the same name.

On Windows or Linux, see [Windows and Linux](#windows-and-linux) below.

## 2. Create a Google Cloud project

Sign in to the [Google Cloud Console](https://console.cloud.google.com/) **with the Google account
that holds your tasks**, then:

1. **Create a project**, for example "Tasker".
2. **Enable the Google Tasks API:** APIs & Services → Library → *Google Tasks API* → Enable.
   Enable the **Tasks MCP API** in the same place as well. Tasker uses it for times of day,
   repeats and deadlines, which the Tasks API doesn't carry. It uses the same sign-in and scope.
   Without it, Tasker works but can't show or change those three.
   For files dropped on a task and the backups before each sync, also enable the **Google Drive
   API**. Tasker asks only for `drive.file`: it sees the folders and files it made itself, nothing
   else in your Drive.
3. **Set up the consent screen:** Google Auth Platform (APIs & Services → OAuth consent screen).
   - App name: Tasker. Support and developer contact: your own email address.
   - Branding: **Application home page** and **Application privacy policy link** are required to
     publish (step 4). You can use `https://github.com/klaushofrichter/tasker` and
     `https://github.com/klaushofrichter/tasker/blob/main/PRIVACY.md`, or pages of your own. The terms of service link is optional
     (`https://github.com/klaushofrichter/tasker/blob/main/TERMS.md`). Leave
     the logo empty: a logo makes Google require verification.
   - **Audience: External.**
   - Data access: add the scopes `https://www.googleapis.com/auth/tasks` and
     `https://www.googleapis.com/auth/drive.file`.
4. **Publish the app:** Audience → **Publish app**, so its status is *In production*.
   - If **Publish app** is greyed out, hover over it: Google names what is missing on the Branding
     page, usually the home page or privacy policy link.
   - Leaving it in *Testing* works only for accounts listed as test users, and Google ends those
     sign-ins after **7 days**, so Tasker would stop working every week.
   - You do not need Google's verification for your own use. The sign-in page warns that the app
     is unverified (step 4 below).
5. **Create the OAuth client:** Credentials → Create credentials → OAuth client ID →
   Application type **Desktop app** → Create → **Download JSON**.

## 3. Create Tasker's `gws` profile

Tasker looks for a `gws` profile in `~/.config/gws-tasker`. Put the downloaded client file there:

```sh
mkdir -p ~/.config/gws-tasker && chmod 700 ~/.config/gws-tasker
mv ~/Downloads/client_secret_*.json ~/.config/gws-tasker/client_secret.json
chmod 600 ~/.config/gws-tasker/client_secret.json
```

## 4. Sign in

In Tasker: **File → Sign in to Google…** (or **Sign in to Google…** in Settings) runs this for you
and opens the sign-in page. In a terminal, the same thing is:

```sh
GOOGLE_WORKSPACE_CLI_CONFIG_DIR=~/.config/gws-tasker \
GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND=file \
gws auth login --scopes https://www.googleapis.com/auth/tasks,https://www.googleapis.com/auth/drive.file
```

In the browser, choose the account that holds your tasks. Google warns *"Google hasn't verified
this app"*: click **Advanced → Go to Tasker (unsafe)**, then **Allow**. It is your own app.

What the two variables do:

- `GOOGLE_WORKSPACE_CLI_CONFIG_DIR` keeps this login in `~/.config/gws-tasker` instead of
  `~/.config/gws`.
- `GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND=file` keeps this login's encryption key as a file in that
  folder, so it does not replace the keychain entry (on Windows and Linux the system's credential store) of
your default `gws` login.

Plain `gws` commands keep using your default login.

## 5. Check it

```sh
GOOGLE_WORKSPACE_CLI_CONFIG_DIR=~/.config/gws-tasker GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND=file \
gws tasks tasklists list | grep '"title"'
```

You should see your task lists. Tasker shows the signed-in account in its title bar.

If `~/.config/gws-tasker` has no sign-in, Tasker falls back to your default `gws` login, which is
fine if that is the account with your tasks and it has the Tasks scope.

## Troubleshooting

| Message or symptom | Cause and fix |
| --- | --- |
| `Error 403: org_internal` | The OAuth client belongs to a Google Workspace organization whose consent screen is *Internal*, so other accounts are refused. Use a project created with the account that holds your tasks (step 2). |
| `Error 403: access_denied`, "has not completed the Google verification process" | The app is in *Testing* and your account is not a test user. Publish it (step 2.4) or add yourself under Audience → Test users. |
| Signed in, but Tasker shows no tasks or the wrong ones | `gws` is signed in to a different account. Check the account in Tasker's title bar and sign in again (step 4). |
| "Your Google sign-in has ended", or Tasker stops working after a week | Google no longer accepts the sign-in. Click **Sign in to Google…** in that note. If it happens every week, the consent screen is still in *Testing*: publish it (step 2.4; Google needs a home page and a privacy policy link for that), then sign in again. |
| "The gws command was not found" | Install it (step 1). Tasker looks in `/opt/homebrew/bin`, `/usr/local/bin`, `~/.cargo/bin` and your login shell's `PATH`. |
| `Request body failed schema validation` | You are using an old Tasker build. Update to the latest release. |
| Settings says Google's Tasks MCP server didn't list some tasks of a list | The two Google interfaces disagree about that list. Refresh (⌘R); if the warning stays, please report it with the list's name. |
| Dropping a file says it needs Google Drive access | Enable the *Google Drive API* in the Cloud project (step 2.2), then **Sign in again…** in Settings. Sign-ins from before uploads existed don't include Drive. |
| Settings says Google's Tasks MCP server can't be reached; Time, Repeat and Deadline are greyed out | Enable the *Tasks MCP API* in the Cloud project (step 2.2), check the network, then Refresh (⌘R). Everything else keeps working. |

## Removing it

With Google sync off, `~/.config/tasker/tasks.json` holds the only copy of your tasks: export them
first (**File → Export…**). Then:

```sh
rm -rf ~/.config/gws-tasker    # Tasker's gws sign-in
rm -rf ~/.config/tasker        # Tasker's settings, filters, copies and backups
```

Then delete the Cloud project in the Console, or revoke Tasker's access at
[myaccount.google.com/permissions](https://myaccount.google.com/permissions).

## Windows and Linux

The steps are the same; only installing `gws` and the commands differ. Signing in can be done from
Tasker itself (**≡ → Sign in to Google…**), so a terminal is needed only for steps 1 and 3.

**Install `gws`.** Any of these; Tasker looks in the usual places and then asks the shell:

- With Node.js: `npm install -g @googleworkspace/cli`. Tasker runs the `gws` program the package
  downloads, so Node does not have to be on the app's path.
- The download from [github.com/googleworkspace/cli/releases](https://github.com/googleworkspace/cli/releases):
  on Linux put `gws` in `~/.local/bin`; on Windows put `gws.exe` in a folder on your `PATH`.
  Windows on Arm has no download.
- Linux with Homebrew: `brew install googleworkspace-cli`.

**Put the client file in place** (step 3). Linux, as on the Mac:

```sh
mkdir -p ~/.config/gws-tasker && chmod 700 ~/.config/gws-tasker
mv ~/Downloads/client_secret_*.json ~/.config/gws-tasker/client_secret.json
```

Windows (PowerShell):

```powershell
New-Item -ItemType Directory -Force "$HOME\.config\gws-tasker"
Move-Item "$HOME\Downloads\client_secret_*.json" "$HOME\.config\gws-tasker\client_secret.json"
```

**Check it** (step 5) on Windows (PowerShell):

```powershell
$env:GOOGLE_WORKSPACE_CLI_CONFIG_DIR = "$HOME\.config\gws-tasker"
$env:GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND = "file"
gws tasks tasklists list
```
