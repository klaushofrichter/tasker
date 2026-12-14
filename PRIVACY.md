# Tasker privacy policy

Last updated: December 14, 2026

Tasker is free, open-source software, published under the [MIT License](LICENSE). It is a desktop
app for Google Tasks that runs on your own computer. This page explains what Tasker does with your
data. In short: **the author of Tasker never receives, stores or sees your data.** Tasker has no
servers of its own, no accounts, no analytics, no tracking and no advertising.

## Who is responsible for what

Tasker is software you run yourself. Each person who installs it sets up their own Google Cloud
project and their own OAuth client, and signs in with their own Google account (see
[Setup](docs/SETUP.md)). That project, its settings, and the data in your Google account are
under your control, not the author's. The author does not operate any service for Tasker and
does not process your data on your behalf.

## What Tasker accesses

When you turn on sync with Google, you grant Tasker, through your own OAuth client, access to:

- **Google Tasks** (`https://www.googleapis.com/auth/tasks`): your task lists and tasks, to show,
  change and sync them. Times, repeats and deadlines are read and written through Google's Tasks
  MCP server, under the same sign-in.
- **Google Drive, files made by Tasker only** (`https://www.googleapis.com/auth/drive.file`): the
  files you attach to tasks and Tasker's backups, in a folder Tasker creates. Tasker cannot see
  any other file in your Drive.

You can withdraw this access at any time at <https://myaccount.google.com/connections>.

## Where your data is kept

- **On your computer**, in `~/.config/tasker`: a copy of your tasks, your unsynced changes, your
  settings and filters, and, if you turn on agent access, its token and a log of agent calls
  (without task text). With sync turned off, your tasks are kept only there.
- **In your own Google account**: your tasks in Google Tasks, and attachments and backups in your
  Google Drive. Google's [privacy policy](https://policies.google.com/privacy) applies to them.

## What leaves your computer

Tasker sends data only to the following, and only as described:

- **Google**, to read and write your tasks and Drive files, directly from your computer to
  Google's APIs, using your own sign-in.
- **Claude, when you use Briefing.** Briefing is off unless you turn it on in Settings. Each
  briefing sends the titles and the start of the descriptions of the tasks it sums up to Claude,
  through the Claude app Tasker runs in. Anthropic's
  [privacy policy](https://www.anthropic.com/legal/privacy) applies to it.
- **AI agents you connect yourself**, if you turn on agent access. It is off by default and
  listens only on your own computer. An agent you connect, and any tunnel you set up to reach it
  from elsewhere, can read and change your tasks within the permissions you give it. Those agents
  and tunnels are chosen and run by you; their own terms and privacy policies apply.

Nothing is sent to the author of Tasker, and nothing is sold, shared for advertising or used to
train AI models by Tasker.

## Google API Services User Data Policy

Tasker's use of information received from Google APIs adheres to the
[Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy),
including the Limited Use requirements. Data from Google is used only to provide Tasker's features
to you, on your own computer.

## Deleting your data

- Remove Tasker's access to your Google account at <https://myaccount.google.com/connections>.
- Delete the folder `~/.config/tasker` to remove everything Tasker stored on your computer.
- Your tasks in Google Tasks and Tasker's folder in Google Drive stay in your Google account until
  you delete them there.

## Children

Tasker is not directed at children under 13 and does not knowingly collect any information from
anyone, children included.

## No warranty, no liability

Tasker is provided "as is", without warranty of any kind, express or implied, as stated in the
[MIT License](LICENSE). You use it at your own risk. To the fullest extent permitted by law, the
author is not liable for any claim, damages or other liability arising from the software or its
use, including loss or exposure of data, and including anything done by Google, Anthropic, agents,
tunnels or other third-party services that you choose to use with it. Keeping your computer, your
Google account, your Cloud project and any agent token secure is your responsibility.

See also the [terms of use](TERMS.md).

## Changes

This policy may be updated with new versions of Tasker. Changes are visible in the history of this
file on GitHub.

## Questions

Open an issue at <https://github.com/klaushofrichter/tasker/issues>.
