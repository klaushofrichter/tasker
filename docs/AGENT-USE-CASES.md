# Using Tasker with Claude

With [agent access](AGENT-ACCESS.md) on, Claude can read your tasks, answer questions about them
and add or change tasks for you, in your own words. This page shows what that looks like in
claude.ai. The setup (a token, a public address and a custom connector) is in
[AGENT-ACCESS.md](AGENT-ACCESS.md#claudeai-the-claude-apps-and-claude-code-cloud-sessions).

## Try it on sample tasks

Everything below was done on Tasker's **sample tasks** on Wednesday, December 9, 2026, and you can
do the same:

1. In Tasker, choose **File → Try Sample Tasks…**. Your own tasks wait untouched.
2. Turn on agent access (**File → Agent Access…**) and connect Claude, as
   [AGENT-ACCESS.md](AGENT-ACCESS.md#connect-an-agent) describes.
3. Ask away, in claude.ai or by voice in Claude Duet.

Sample tasks can do everything except Google sync (and the file attachments and backups that go to
Google Drive). Agents read, add, change and complete them just as they would your own tasks, and
every change shows in Tasker at once. It is the safest way to see what an agent does: nothing it
does can reach your own tasks or Google. **Start using Tasker** (in the banner or the File menu)
takes you back to your own tasks.

Your answers will differ with the day and the model.

## What's on today?

Start the question with "Using Tasker", or turn off connectors you don't need, so Claude looks in
Tasker rather than in another connected service.

![claude.ai: what's on my plate today, and is anything overdue?](images/claude-today.png)

Claude reads the open tasks and sorts them into overdue and due today. It brings in the details:
the time that has passed, and what the description says to do.

## Planning around deadlines

A task can have a [deadline](DEADLINES.md) besides its due date (the day you plan to do it). Claude
knows the difference, so it can check your plan against your deadlines:

![claude.ai: which deadlines are coming up, and is anything planned too late?](images/claude-deadlines.png)

It also notices things a list doesn't show, such as a work task planned for a Saturday.

## Adding tasks

Describe the tasks as you would to a person. Claude finds the list, works out the dates and
creates the tasks:

![claude.ai: add two tasks to Errands, one with a time and one with a deadline](images/claude-create.png)

Opening **Used Tasker MCP** shows what Claude did: it read Tasker's guide and the lists, then made
two `create_task` calls. "Friday at 4 pm" became a due date with a time, and "a deadline next
Monday" became a deadline.

The new tasks are in Tasker at once. Like any change made in Tasker, they are not in Google until
the next sync; until then they have the orange dot, and the details say **Changed by an agent**.
**Delete draft** (or **Undo changes** for a change to an existing task) takes it back:

![The two new tasks in Tasker, not synced yet and marked as an agent's](images/agent-created.png)

## A task from an email

With a Gmail connector on as well, Claude can make a task from an email: "Make a task to pay the
GitHub invoice from yesterday's email." Google's APIs can't link a task to an email the way
Gmail's **Add to Tasks** does, so the agent puts the link in the description instead, on a line of
its own:

```text
Email: GitHub, Inc.: $4.14 USD (https://mail.google.com/mail/?authuser=…#all/thread-f:…|msg-f:…)
```

Tasker shows such a task like one made in Gmail: an envelope after the title, and **Open in
Gmail** with the subject in the details. Gmail and the Google Tasks apps show it as a link in the
description.

The link must be the one the Gmail connector gives for the message (its `viewUrl`), unchanged.
A link the agent puts together itself, from the message id and the address the email was sent to,
can open the wrong account when you have several, and land on the inbox instead of the email.
Tasker's agent guide tells agents this, so you don't have to.

## More to ask

- "What did I plan for this week that has no deadline but should have one?"
- "Move everything that is overdue to tomorrow, except the invoice."
- "Mark the dry cleaning as done."
- "Which tasks mention the car, and when are they due?"
- "Give me a short plan for Saturday from my Home tasks."
- "How many tasks does each of my filters show?" Filters are Tasker's own, so only Tasker can
  answer this.
- With other connectors on, combine them: "Make a task for each action item in yesterday's meeting
  notes" or "Put the dentist appointment from my email on Friday."
- "Sync with Google." This works only if the token has the sync scope; without it Claude says so.

[AGENT-ACCESS.md](AGENT-ACCESS.md#what-to-ask) has more answers, from Claude Code.

## Claude Duet

Claude Duet uses the connector you added in claude.ai, with no setup of its own, and you can talk
to it. Here, by voice, it finds a task in the sample data, gives it a due date for tomorrow and a
deadline for Christmas:

![Claude Duet: finding a task, setting its due date and its deadline by voice](images/claude-duet.png)

It keeps the two dates apart: the deadline is added, and the due date stays tomorrow.

## Things to know

- **Every change is a local edit.** It shows at once, is marked as an agent's, and can be undone
  until you sync. An agent syncs only if the token allows it.
- **Tell Claude once how you plan.** If it answers differently from how you work (for example,
  naming deadlines when you plan by due dates), say so under **Notes for agents** in the Agent
  Access window. Every agent reads them.
- **Tasker must be running.** Agents reach Tasker through it; when Tasker is closed, the connector
  doesn't answer.
- **The robot in the title bar** pulses while an agent is working, and a click on it opens the
  Agent Access window with the log of recent calls.
