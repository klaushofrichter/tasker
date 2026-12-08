# Agent access (optional add-on)

> **This is an add-on, and it is off.** Tasker does not need it. Leave it off unless you want an
> AI agent, such as Claude Code or Codex, to read and change your tasks. Nothing described here
> runs, and no file is written, until you generate a token under **File → Agent Access…**.

With agent access on, Tasker offers its tasks to agents through an
[MCP](https://modelcontextprotocol.io) server on your computer. An agent can list tasks, add and
change them, mark them done and, if you allow it, sync with Google. The tools are listed in
[AGENT-TOOLS.md](AGENT-TOOLS.md); the text an agent reads is [llms.txt](llms.txt).

## What you need

- Tasker installed as an app (the browser preview can't run it).
- [Node.js](https://nodejs.org) 18 or later. Tasker itself doesn't need Node; this add-on does.

## Turn it on

1. Choose **File → Agent Access…** (on Windows and Linux, in the Menu button). It has a window of
   its own, apart from Tasker Settings.
2. Choose **Generate token**, then **Turn on**.
3. Under **Show setup for**, pick your agent and copy what it shows. This only chooses which
   instructions you see: any number of agents can use the service at the same time.

While it is on, the toolbar shows a small robot mark; a click on it opens the window. It turns red
if the service is not running.

| In the window | What it does |
|---|---|
| **Copy token** | Copies the token. On screen it is shown masked. |
| **Regenerate** | Makes a new token. The old one stops working at once. |
| **Remove** | Deletes the token and stops the service: agent access is off again. |
| **Agents may** Read / Change / Sync with Google | The token's scopes. A new token can read and change; **Sync with Google is off** until you tick it. |
| **Port** | Where the service listens, on this computer only. 47800 unless you change it. |
| **Public address** | Only for a tunnel: see [Beyond this computer](#beyond-this-computer). |
| **Latest calls** | What agents called, and what was refused. |

Changes in this window apply at once; there is no Save.

## What an agent's change looks like

An agent's change is a local edit, exactly like one you make in the window:

- It shows at once and is marked "Not synced yet". The task's details add "Changed by an agent".
- **Undo changes** in the details takes it back, and so does **Discard**.
- It reaches Google only with a sync: yours, or the agent's if the token has the sync scope.
- If a task was changed in Google and here, an agent's sync stops. You choose which version to
  keep, as always.

The rules for due dates and deadlines ([DEADLINES.md](DEADLINES.md)) hold for agents too. Where the
window would ask Cancel / Align / Move anyway, the tool refuses and the agent has to pass its
choice (`ifAfterDeadline`).

Lists hidden with "Hide the Tasker Testing lists" are hidden from agents as well.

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

Whether **Claude Duet** can use a custom connector is not documented yet (its announcement speaks
of Marketplace connectors). If it shares your claude.ai connectors, the steps above cover it.

## Beyond this computer

Tasker only ever listens on `127.0.0.1`. To reach it from elsewhere, you run a tunnel, and tell
Tasker the tunnel's name under **Public address** (the service refuses requests sent to any other
name). Tasker doesn't start or manage the tunnel.

| | Cloudflare Tunnel | Tailscale Serve |
|---|---|---|
| Who can reach it | Anyone on the internet who has the token | Only your own devices in your tailnet |
| Address | A name in a domain you have on Cloudflare | `<computer>.<tailnet>.ts.net` |
| Works for claude.ai connectors | Yes | No (not public) |

**The token is then the only lock on a public address.** Keep Sync with Google off unless you need
it, and regenerate the token if it may have leaked.

Your computer must be awake and Tasker running; otherwise the address answers with an error.

### Cloudflare Tunnel

You need a domain on your Cloudflare account. The examples use `tasks.example.com`.

```sh
brew install cloudflared
cloudflared tunnel login                              # opens the browser; pick the domain
cloudflared tunnel create tasker
cloudflared tunnel route dns tasker tasks.example.com # makes the DNS record
```

`~/.cloudflared/config.yml`:

```yaml
tunnel: tasker
credentials-file: /Users/<you>/.cloudflared/<tunnel id>.json
ingress:
  - hostname: tasks.example.com
    service: http://127.0.0.1:47800
  - service: http_status:404
```

```sh
cloudflared tunnel run tasker        # try it
cloudflared service install          # then keep it running after login
```

In the Agent Access window, set **Public address** to `tasks.example.com`.

Check it from outside: `curl -i -X POST https://tasks.example.com/mcp` should answer 401 (a 403
means the public address in Tasker doesn't match).

- **Turn on "Always Use HTTPS"** for the domain (Cloudflare dashboard: SSL/TLS, Edge Certificates).
  Otherwise the address also answers over plain `http://`, and a client set up that way by mistake
  sends the token unencrypted as far as Cloudflare.
- **The domain must not be paused.** If its status in the dashboard is "Paused", Cloudflare doesn't
  proxy it and the tunnel's name resolves to nothing; choose **Enable Cloudflare on Site**
  (Overview, Advanced Actions).
- A computer that looked the name up before the record existed may keep "not found" for a few
  minutes.

Optional second lock, if only Claude's connectors use the address: a Cloudflare WAF custom rule
that blocks every request to that hostname not coming from Anthropic's published range
(`160.79.104.0/21`). Cloudflare Access service tokens don't fit, because a claude.ai connector
can't send their two headers.

For a first try without a domain, `cloudflared tunnel --url http://127.0.0.1:47800` gives a random
`trycloudflare.com` address. It changes at every start, so it is no base for a connector.

### Tailscale

```sh
tailscale serve --bg 47800
tailscale serve status       # shows the https address
```

Set **Public address** to that name (`<computer>.<tailnet>.ts.net`). Agents on your other devices
then use `https://<computer>.<tailnet>.ts.net/mcp`. `tailscale funnel --bg 47800` makes the same
address public, with the same caution as above.

## Safety

- **Off by default.** No token, no service, no file.
- **This computer only**, unless you run a tunnel.
- **One token**, 256 random bits, kept in `~/.config/tasker/agent.json`, readable by you only. It
  is not in `settings.json`, so exports and Drive backups never contain it.
- **Scopes** limit the token. Sync with Google starts off.
- **The service refuses** a missing or wrong token, a call from a web page, a request to a name
  other than its own, anything over 1 MB, and an address that sent ten wrong tokens in a minute.
- **A log** of calls in `~/.config/tasker/agent-log.jsonl` (the last 1,000): time, tool, outcome.
  No token, no task text.
- **Task text is input to an agent.** A title or description may contain instructions, for example
  from a pasted mail. Tasker tells agents to treat task text as data; it can't enforce that. Give
  the token only to agents you trust with your tasks.

## Turn it off

**Remove** in the Agent Access window. The token and the helper file are deleted and the service stops. Changes
an agent made stay, synced or not.

## If it doesn't work

| You see | Do this |
|---|---|
| "Node.js was not found" | Install Node.js, then **Start again**. |
| "Port 47800 is in use by another program" | Choose another port; update your agents. |
| "The helper stopped" | **Start again**. |
| The agent gets 401 | The token is wrong or was regenerated. Copy it again. |
| The agent gets 403 through a tunnel | Set **Public address** to the tunnel's exact name. |
| The tunnel's name doesn't resolve | The domain is paused in Cloudflare, or your computer cached an earlier "not found": see [Cloudflare Tunnel](#cloudflare-tunnel). |
| "This token does not have the sync scope" | Tick **Sync with Google**, if you want that. |
| "A sync is running" | The agent should wait a few seconds and call again. |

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
