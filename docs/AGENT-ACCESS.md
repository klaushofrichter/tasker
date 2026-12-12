# Agent access (optional add-on)

> **This is an add-on, and it is off.** Tasker does not need it. Leave it off unless you want an
> AI agent, such as Claude Code or Codex, to read and change your tasks. Nothing described here
> runs, and no file is written, until you generate a token under **File → Agent Access…**.

With agent access on, Tasker offers its tasks to agents through an
[MCP](https://modelcontextprotocol.io) server on your computer. An agent can list tasks, add and
change them, mark them done and, if you allow it, sync with Google. The tools are listed in
[AGENT-TOOLS.md](AGENT-TOOLS.md); the text an agent reads is [llms.txt](llms.txt).
[AGENT-USE-CASES.md](AGENT-USE-CASES.md) shows it at work in claude.ai, with screenshots.

> **Try it on sample tasks first.** Choose **File → Try Sample Tasks…**, then turn agent access
> on. Agents work on sample tasks exactly as on your own, through the same connector, Claude Duet's
> voice dialog included; only Google sync is off. Your own tasks wait untouched, and
> **Start using Tasker** brings them back. [AGENT-USE-CASES.md](AGENT-USE-CASES.md) was made this way.

## What you need

- **[Node.js](https://nodejs.org) 18 or later, installed on the computer that runs Tasker.** The
  add-on's small service is a Node program; without Node it can't start. Tasker itself doesn't
  need Node, and nothing else in Tasker does. Check with `node --version` in a terminal.
- Tasker installed as an app (the browser preview can't run it).

Without Node, you can still generate a token and switch agent access on, but the service doesn't
start: the window says **Not running: Node.js was not found**, with **Start again**, and the robot
mark turns red. Install Node (from nodejs.org, or `brew install node`), then choose **Start again**;
there is no need to restart Tasker. Tasker looks for Node where installers put it
(`/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin`, Volta, `~/.local/bin`) and in your login
shell's path; on Windows, wherever `where node` finds it.

## Turn it on

1. Choose **File → Agent Access…** (on Windows and Linux, in the **≡** button's menu). It has a window of
   its own, apart from Tasker Settings, and none of Tasker's other settings change.
2. Choose **Generate token**, then **Turn on**.
3. Under **Show setup for**, pick your agent and copy what it shows.

![Agent Access before a token exists](images/agent-access-off.png)

Once a token exists, a small robot mark shows at the top right, in front of your account; a click
on it opens the window. It is in color while agent access is on, and gray, like the account
beside it, while it is switched off. A halo pulses around it while an agent's call runs (for half
a second at least, so that you see it). It turns red if the service is not running.

## The Agent Access window

![Agent Access while on](images/agent-access.png)

Changes in this window apply at once; there is no Save.

| Part | What it is |
|---|---|
| **On** | The switch. Clear it to stop the service for a while: the token, scopes, port and address are kept, and ticking it again starts the service with the same token. It stays as you left it when Tasker starts again. |
| **Running: …** | Where the service listens. "Not running" comes with the reason and a **Start again** button. |
| **The token** | Shown masked. Whoever has it can use the service, within the scopes below. |
| **Copy token** | Copies the whole token. |
| **Regenerate** | Makes a new token. The old one stops working at once, so every agent needs the new one. Scopes, port and address stay. |
| **Remove** | Deletes the token and stops the service. To use agent access again you generate a new token and give it to every agent. |
| **Agents may: Read** | Lists, filters, tasks, the sync status; reading Google again. |
| **Agents may: Change** | Add, change, complete, move and delete tasks. All of it is local and can be undone until a sync. |
| **Agents may: Sync with Google** | Send the unsynced changes to Google. **Off for a new token.** Without it an agent can prepare changes, and you sync them yourself. |
| **Port** | The service's port on this computer, 47800 unless you change it. Agents that were set up with the old port need the new one. |
| **Public address** | Empty unless a tunnel of yours carries the service further: then the tunnel's host name, such as `tasks.example.com`. The service refuses requests sent to any other name. See [Beyond this computer](#beyond-this-computer). |
| **Notes for agents** | Your own words on how agents should work with your tasks, up to 2,000 characters, such as "I plan by the due date: always tell me the due date, and the deadline only for a task that has one." Every agent gets them with Tasker's instructions when it connects, in the guide, and with every list of tasks or filters. An agent that is already connected sees them at its next list; some read the instructions only when a conversation starts. |
| **Show setup for** | Chooses which instructions the box below shows: Claude Code, Codex, a claude.ai connector or another agent. It is not a setting: any number of agents can use the service at the same time. |
| **Copy** | Copies what the box shows, with the real token. For a claude.ai connector there are two buttons, **Copy URL** and **Copy token**, because its dialog takes them in two fields; they need a public address first. |
| **Latest calls** | What agents called, and requests refused for the token, the scope, the address or coming from a web page. |

## What an agent's change looks like

An agent's change is a local edit, exactly like one you make in the window:

![A change made by an agent](images/agent-change.png)

- It shows at once and is marked "Not synced yet". The task's details add "Changed by an agent".
- **Undo changes** in the details takes it back; for a task the agent made, the button is
  **Delete draft**. **Discard** in the toolbar throws away all unsynced changes, yours included.
- It reaches Google only with a sync: yours, or the agent's if the token has the sync scope.
- If a task was changed in Google and here, an agent's sync stops. You choose which version to
  keep, as always.

The rules for due dates and deadlines ([DEADLINES.md](DEADLINES.md)) hold for agents too. Where the
window would ask Cancel / Align / Move anyway, the tool refuses and the agent has to pass its
choice (`ifAfterDeadline`).

Lists hidden with the setting "Hide the “Tasker Testing” lists" are hidden from agents as well.

## What to ask

Once an agent is connected, ask in your own words. These answers came from Claude Code on Tasker's
sample tasks on Tuesday, December 8; yours will differ with your tasks, the day and the agent.

> **What are my tasks today?**
>
> Today is Tuesday, December 8, 2026. You have four open tasks, two due today and two overdue:
>
> **Due today**
> - **Call Dr. Patel's office to confirm Tuesday** at 09:30. Ask whether the lab results are in.
> - **Review the Tasker release notes.** Check the menu bar list, try the No date filter, and
>   export a backup.
>
> **Overdue**
> - **Send quarterly invoice to Northwind** (was due Dec 6). Use the new template, attach the
>   timesheet, and copy accounting.
> - **Call the plumber about the boiler** (was due Dec 7). It clicks twice before starting.
>
> Nothing is waiting to sync.

> **Tell me more about the team offsite task.**
>
> - **Title:** Prepare slides for the team offsite
> - **List:** Current
> - **Scheduled date:** 2026-12-11 (Friday)
> - **Status:** Not completed
> - **Deadline:** None set
> - **Description:** None
>
> The task has no description, so I don't know the offsite's date, location or what the slides
> should cover. I can add a description or set a deadline if you tell me what to put.

> **How many tasks are on my Home filter?**
>
> Your Home filter shows **13 open tasks**, and 1 of them is due today or overdue.

> **Add to the description of the plumber task that the boiler is in the basement, and set a
> deadline for Friday.**
>
> I updated "Call the plumber about the boiler" in Tasker:
>
> - **Description:** now reads "It clicks twice before starting." followed by "The boiler is in
>   the basement."
> - **Deadline:** Friday, 2026-12-11.
>
> The task's due date is still Monday, 2026-12-07, which has already passed, so it shows as
> overdue. I left it alone because you asked only for a deadline.
>
> The change is local and marked "not synced yet". It will reach Google Tasks at the next sync,
> which I haven't run since you didn't ask for one.

More to try:

- "What is overdue, and which of it has a deadline this week?"
- "How many tasks does each of my filters show?" Filters are Tasker's own, so this is something
  Google's tools can't answer.
- "Add 'Renew passport' for Thursday; it must be done by the end of the month."
- "Move everything that is due today to tomorrow."
- "Mark the dry cleaning as done."
- "Which tasks mention the car or the boiler and have a deadline this month?" The agent searches in
  Tasker (by words, due date, deadline, repeat, list or filter) and gets only the matches.
- "Sync with Google." This works only with the sync scope; without it the agent says so. Two
  syncs never run at once: while yours runs, an agent's is refused and it tries again later, and
  while an agent's runs, your Sync button waits.

### Due date and deadline

Tasker tells every agent that the due date is what you plan by: when it reports tasks it should
give each task's due date, also when you ask about deadlines or a filter that selects by deadline,
and name a deadline as the deadline. If an agent still answers differently from how you want it,
say so once under **Notes for agents** in the Agent Access window, rather than in every
conversation.

## Connect an agent

The window shows these with your port and token filled in.

### Claude Code, on the same computer

```sh
claude mcp add --transport http tasker http://127.0.0.1:47800/mcp --header "Authorization: Bearer <token>"
```

### Codex

In `~/.codex/config.toml`:

```toml
[mcp_servers.tasker]
url = "http://127.0.0.1:47800/mcp"
bearer_token_env_var = "TASKER_TOKEN"
```

and in your shell profile: `export TASKER_TOKEN="<token>"`.

### Any other MCP client

- Endpoint: `http://127.0.0.1:47800/mcp` (Streamable HTTP, JSON answers).
- Header: `Authorization: Bearer <token>`.
- The agent learns the tools from the server's instructions and from the `guide` tool. The same
  text is at `GET /llms.txt` (with the header).

### claude.ai, the Claude apps and Claude Code cloud sessions

These reach your computer over the internet, so they need a public address first: see the next
section. Then, in Claude:

1. Open **Customize → Connectors** (<https://claude.ai/customize/connectors>). It is under
   Customize, not under Settings.
2. Choose **+ Add**, then **Add custom connector**.
3. Enter the server URL, `https://<your public address>/mcp`, and continue.
4. For **Sign-in method** choose **API key**, sent as **Authorization: Bearer**, and paste the
   token alone (without the word "Bearer").
5. **Add**, then **Connect** if it is offered. In a chat, turn it on under **+ → Connectors**.

Claude's dialog varies. If it offers request headers instead of an API key, add the header
`Authorization` with the value `Bearer <token>`.

Claude doesn't let you edit a saved key or header. After **Regenerate**, remove the connector and
add it again.

**Claude Duet** needs no setup of its own: it picks up the connector you added in claude.ai, and
can then read tasks and change them (tried in December 2026). As with every agent, it can sync
only if the token has the sync scope.

![The setup for a claude.ai connector](images/agent-access-connector.png)

## Beyond this computer

Tasker only ever listens on `127.0.0.1`, which other computers can't reach. A **tunnel** carries
it further: a small program on your computer keeps a connection open to a provider, the provider
gives that connection a public `https://` name, and whatever arrives at the name is passed down
the connection to Tasker. Nothing on your router has to be opened.

You run the tunnel; Tasker doesn't start or manage it. Tasker needs to know one thing, the
tunnel's host name, under **Public address**: the service refuses requests sent to any other name.

- **The token is then the only lock.** Anyone on the internet who has it can use the service
  within its scopes. Keep Sync with Google off unless you need it, and regenerate the token if it
  may have leaked.
- **Your computer must be awake, with Tasker and the tunnel running.** Otherwise the address
  answers with an error. This matters most for scheduled jobs: see the next section.

### Scheduled jobs and a sleeping Mac

The service lives in Tasker on your Mac. Nothing in the cloud holds your tasks or answers for
Tasker, so an agent can reach it only while:

- the Mac is **awake** (not asleep, not shut down),
- **Tasker is open** (its window may be closed; quitting it stops the service), and
- the **tunnel is connected** (it reconnects by itself a few seconds after the Mac wakes).

If any of these is missing, a call fails. A claude.ai connector then reports that the MCP server
failed to connect, typically with **502** (Bad Gateway); Cloudflare may show 530 instead. Nothing is
lost, and the next call after the Mac wakes works again. But a job scheduled for a time when the Mac
sleeps fails every time. This happened with a daily summary scheduled for 5 AM: it failed at 5 and
again around 6, and worked at 7:31, after the Mac had woken up.

To have scheduled jobs find Tasker:

- **Keep the Mac awake on power.** Leave it plugged in, and turn automatic sleep off for the power
  adapter. On a MacBook that is **System Settings → Battery → Options → Prevent automatic sleeping
  on power adapter when the display is off**; on a desktop Mac, **System Settings → Energy**. The
  same from Terminal: `sudo pmset -c sleep 0` (`-c`: on the charger only; the battery keeps its
  settings). The display can still turn off. A MacBook with its lid closed sleeps anyway, unless it
  has an external display, keyboard and power.
- **Or wake it before the job.** `pmset` can wake the Mac at a set time each day, a few minutes
  before the job, for example 4:50 for a 5:00 job:

  ```sh
  sudo pmset repeat wakeorpoweron MTWRFSU 04:50:00
  pmset -g sched                  # shows what is scheduled
  sudo pmset repeat cancel        # removes it
  ```

  The time is the Mac's own time zone. Only one repeating wake can be set; a new one replaces it.
  After a scheduled wake with nobody using it, the Mac may go back to sleep after a few minutes, so
  keep the gap short. To hold it awake while on power, run `caffeinate -s` (it lasts until you
  stop it), or `caffeinate -s -t 1800` for half an hour. Keep the Mac plugged in: a scheduled wake on
  battery with the lid closed may not happen.
- **Keep Tasker and the tunnel running.** Leave Tasker open rather than quitting it, and have the
  tunnel start at login (see [Cloudflare Tunnel](#cloudflare-tunnel)).
- **Schedule for when the Mac is on**, if that is simpler: a summary at 8 instead of 5.
- **Let the job retry.** If the scheduled job can try again later, or says in its result that
  Tasker could not be reached, a missed run is noticed rather than silently lost.

To see when the Mac slept and woke: `pmset -g log | grep -E "Sleep|Wake"`.

### Cloudflare Tunnel

This is the route tried with Tasker. It is free, but **you need a domain of your own that is on
your Cloudflare account** (its DNS is managed by Cloudflare). The tunnel gets a name under that
domain; the examples use `tasks.example.com`.

1. Install `cloudflared` and connect it to your account. The login opens the browser: pick the
   domain and choose Authorize.

   ```sh
   brew install cloudflared
   cloudflared tunnel login
   ```

2. Make the tunnel and its DNS record. Nothing else in the domain is changed.

   ```sh
   cloudflared tunnel create tasker
   cloudflared tunnel route dns tasker tasks.example.com
   ```

3. Tell the tunnel where to send what arrives, in `~/.cloudflared/config.yml`:

   ```yaml
   tunnel: tasker
   credentials-file: /Users/<you>/.cloudflared/<tunnel id>.json
   ingress:
     - hostname: tasks.example.com
       service: http://127.0.0.1:47800
     - service: http_status:404
   ```

4. Run it, and in Tasker's Agent Access window set **Public address** to `tasks.example.com`.

   ```sh
   cloudflared tunnel run tasker
   ```

5. Check it from outside: `curl -i -X POST https://tasks.example.com/mcp` should answer **401**.
   A 403 means the public address in Tasker doesn't match the name.

To have the tunnel start at every login, `cloudflared service install`. Without that it runs only
while the command above does.

Things that matter:

- **Turn on "Always Use HTTPS"** for the domain (Cloudflare dashboard: SSL/TLS, Edge Certificates).
  Otherwise the address also answers over plain `http://`, and a client set up that way by mistake
  sends the token unencrypted as far as Cloudflare.
- **The domain must not be paused.** If its status in the dashboard is "Paused", Cloudflare doesn't
  proxy it and the tunnel's name resolves to nothing; choose **Enable Cloudflare on Site**
  (Overview, Advanced Actions).
- A computer that looked the name up before the record existed may keep "not found" for a few
  minutes.
- Optional second lock, if only Claude's connectors use the address: a Cloudflare WAF custom rule
  that blocks requests to that name from outside Anthropic's published range (`160.79.104.0/21`).

Without a domain, `cloudflared tunnel --url http://127.0.0.1:47800` gives a random
`trycloudflare.com` name for a first try. It changes at every start, so it is no base for a
connector.

### Other tunnel services

Any service that gives a steady `https://` name and forwards it to `http://127.0.0.1:47800` should
do; enter its name as the public address. These have not been tried with Tasker:

- Tailscale (Serve for your own devices only, Funnel for a public name)
- ngrok
- Pinggy
- zrok
- LocalXpose
- frp, on a server of your own

## Safety

- **Off by default.** No token, no service, no file.
- **This computer only**, unless you run a tunnel.
- **One token**, 256 random bits, kept in `~/.config/tasker/agent.json`, readable by you only (on macOS and
  Linux; Windows keeps the folder's own permissions). It
  is not in `settings.json`, so exports and Drive backups never contain it.
- **Scopes** limit the token. Sync with Google starts off.
- **The service refuses** a missing or wrong token, a call from a web page, a request to a name
  other than its own, anything over 1 MB, and, for a minute, an address that sent ten requests without the right token
  (the right token is refused too during that minute; every program on this computer counts as one
  address).
- **A log** of calls in `~/.config/tasker/agent-log.jsonl` (cut to the last 1,000 lines at each launch): time, tool, outcome.
  No token, no task text.
- **Task text is input to an agent.** A title or description may contain instructions, for example
  from a pasted mail. Tasker tells agents to treat task text as data; it can't enforce that. Give
  the token only to agents you trust with your tasks.

## Turn it off

For a while: clear **On** in the Agent Access window. The service stops and the token is kept;
tick it again to go on with the same token.

For good: **Remove**. The token and the helper file are deleted and the service
stops. Changes an agent made stay, synced or not. The log, `agent-log.jsonl`, stays too; delete it
yourself if you like.

## If it doesn't work

| You see | Do this |
|---|---|
| "Node.js was not found" | Install Node.js, then **Start again**. |
| "Port 47800 is in use by another program" | Choose another port; update your agents. |
| "The helper stopped" | **Start again**. |
| The agent gets 401 | The token is wrong or was regenerated. Copy it again. |
| The agent gets 403 through a tunnel | Set **Public address** to the tunnel's exact name. |
| A scheduled job gets 502 ("MCP failed to connect"), and later calls work | The Mac was asleep or off, Tasker was not open, or the tunnel was down at that time: see [Scheduled jobs and a sleeping Mac](#scheduled-jobs-and-a-sleeping-mac). |
| The tunnel's name doesn't resolve | The domain is paused in Cloudflare, or your computer cached an earlier "not found": see [Cloudflare Tunnel](#cloudflare-tunnel). |
| "This token does not have the "sync" scope" | Tick **Sync with Google**, if you want that. |
| "A sync is running" | The agent should wait a few seconds and call again. |

## Without an agent: scripts and curl

The service is plain HTTP and JSON, so any program can use it, with no extra API: a shell script
with `curl`, a Node or Python program, a shortcut. MCP over HTTP is
[JSON-RPC 2.0](https://www.jsonrpc.org/specification) sent with `POST` to `/mcp`, with the token
in the `Authorization` header. One request is enough; no session or handshake is needed.

```sh
TOKEN=tsk_…   # from Copy token
curl -s http://127.0.0.1:47800/mcp \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_tasks","arguments":{"to":"2026-12-09","countOnly":true}}}'
```

- `tools/list` lists the tools and their arguments; `tools/call` runs one, as above. The tools and
  their arguments are in [AGENT-TOOLS.md](AGENT-TOOLS.md).
- The answer's `result.structuredContent` holds the data as JSON (`result.content[0].text` has the
  same as text). A refused call has `result.isError: true` and says why in that text.
- The scopes apply as for an agent, and so does everything else here: a change is an unsynced local
  change, and the robot's halo shows each call.
- Use your own port if you changed it, and keep the token out of scripts you share (read it from a
  file or an environment variable).

## How it works

```
agent ── MCP over HTTP, Bearer token ──▶ helper (Node, 127.0.0.1) ── one JSON line per call ──▶ Tasker
```

An installed artifact can't listen on a port, but it can start a process and talk to it. Tasker
writes a small helper to `~/.config/tasker/agent-bridge.mjs` and starts it with Node. The helper
checks the token, the scope and the request, and passes each call to the app; the app does the
work with the functions its window uses. The helper has no task logic and no Google access, and it
ends when Tasker's window closes (with the menu bar item, closing only hides the window, so it
stays). Tasker starts it again at launch while a token exists.

The tools, their descriptions and the guide come from one source, `app/agent.js`.
`npm run agent-docs` writes [AGENT-TOOLS.md](AGENT-TOOLS.md) and [llms.txt](llms.txt) from it, and
the tests fail when they are behind. See [DEVELOPMENT.md](DEVELOPMENT.md) for the tests.
