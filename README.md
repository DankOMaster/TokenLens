<p align="center">
  <img src="./docs/assets/tokenlens-banner.jpg" alt="TokenLens — See where your AI coding tokens go and cut waste by up to 65%" width="100%" />
</p>

<h3 align="center">Stop burning AI coding quota blind.</h3>

<p align="center">
  See where every token goes — and cut waste by up to <strong>65%</strong> in one command.<br />
  <sub>Works out of the box with Claude Code · OpenAI Codex · Antigravity · Gemini CLI · Cursor · Cline · OpenCode · Aider</sub>
</p>

<p align="center">
  <a href="https://dankomaster.github.io/TokenLens/"><img src="https://img.shields.io/badge/Try%20Live%20Demo-No%20Install%20Required-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Try Live Demo" /></a>
</p>

<p align="center">
  <a href="https://github.com/DankOMaster/TokenLens/stargazers"><img src="https://img.shields.io/github/stars/DankOMaster/TokenLens?style=flat-square&color=f59e0b" alt="GitHub Stars" /></a>
  <a href="https://www.npmjs.com/package/@dankomaster/tokenlens"><img src="https://img.shields.io/npm/v/@dankomaster/tokenlens?style=flat-square&color=0ea5e9" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/@dankomaster/tokenlens"><img src="https://img.shields.io/npm/dm/@dankomaster/tokenlens?style=flat-square&color=6366f1" alt="npm downloads" /></a>
  <img src="https://img.shields.io/badge/dependencies-0-10b981?style=flat-square" alt="Zero Dependencies" />
  <a href="https://github.com/DankOMaster/TokenLens/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/DankOMaster/TokenLens/ci.yml?style=flat-square&label=CI" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-10b981?style=flat-square" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> ·
  <a href="#why-tokenlens">Why TokenLens</a> ·
  <a href="#what-you-see">Screenshots</a> ·
  <a href="#supported-tools">Supported Tools</a> ·
  <a href="#commands">Commands</a> ·
  <a href="#use-with-mcp">MCP</a> ·
  <a href="#privacy">Privacy</a>
</p>

---

## Quick Start

Run it directly with zero install:

```bash
# npm
npx @dankomaster/tokenlens

# bun / pnpm
bunx @dankomaster/tokenlens
pnpx @dankomaster/tokenlens
```

That opens a live local dashboard at `http://127.0.0.1:4318` reading your real local logs. **No API keys. No account. No cloud upload.**

Want to try it without touching your terminal? Open the **[Live Browser Demo](https://dankomaster.github.io/TokenLens/)** or drop any local log file straight into the page (parsed 100% in your browser).

<p align="center">
  <img src="./docs/assets/dashboard-overview.png" alt="TokenLens Overview Dashboard" width="100%" />
</p>

### Check Your Score in 1 Second

Run `share` for a privacy-safe terminal scorecard (zero prompts, zero paths):

```bash
npx @dankomaster/tokenlens share
```

```text
╭─────────────────────────────────────────────────────────╮
│  TokenLens Scorecard · Grade F (53/100)                 │
├─────────────────────────────────────────────────────────┤
│  Tokens       1.23M  (77% cache hit)                    │
│  Est. Cost    $1.96  across 5 sessions (23 turns)       │
│  Avoidable    -66% waste (-807.9k tok / $1.08)          │
│  Quota Gain   2.77x longer quota                        │
│  Biggest Leak Context Snowballing (-433.3k tok)         │
├─────────────────────────────────────────────────────────┤
│  Antigravity  ██████████░░░░░░░░  55%                   │
│  Claude Code  ████░░░░░░░░░░░░░░  22%                   │
│  OpenAI Codex ███░░░░░░░░░░░░░░░  15%                   │
│  Gemini CLI   █░░░░░░░░░░░░░░░░░   8%                   │
├─────────────────────────────────────────────────────────┤
│  100% local · Zero prompts or paths included            │
│  Run yours: npx @dankomaster/tokenlens share            │
╰─────────────────────────────────────────────────────────╯
```

---

## Why TokenLens?

AI coding agents re-send your whole chat history on every turn. One long thread, a huge file read, or using a flagship model for a quick rename can wipe out a 5-hour quota in 20 minutes — and you never see why.

Most token trackers only show you the bill. **TokenLens shows you what burned your quota and writes the fix for you.**

| What you get | Basic Token Trackers | **TokenLens** |
| :--- | :---: | :---: |
| Tracks 8+ AI coding tools in one view | Sometimes | **Yes (auto-discovered)** |
| Pinpoints *why* quota burned (7 waste checks) | No | **Yes (`TL001`–`TL007`)** |
| Auto-writes `AGENTS.md` / `.geminiignore` fixes | No | **Yes (`fix --write`)** |
| Live terminal monitor (`btop`-style) + alerts | Sometimes | **Yes (`top` & `watch`)** |
| Check prompt cost *before* hitting send | No | **Yes (Prompt Lab)** |
| MCP server so your agent checks its own burn | No | **Yes (`mcp`)** |
| Zero-install web demo + private log drop | No | **Yes** |
| 1-click Safe View + shareable scorecard | No | **Yes** |
| Runtime dependencies | Dozens | **0 (pure Node.js 20+)** |

---

## What You See

### 1. Cut Waste & Auto-Write Rules
Move 3 simple sliders to see how much longer your quota lasts, inspect the exact habits burning tokens, and generate copy-ready rules for your repo.

<p align="center">
  <img src="./docs/assets/savings-advisor.png" alt="TokenLens Save Quota View" width="100%" />
</p>

### 2. Check Model Cost Before You Send
Compare fast vs. flagship models side-by-side before running a heavy prompt, or drop any local `.jsonl`/`.json` transcript to inspect it privately in your browser.

<p align="center">
  <img src="./docs/assets/prompt-lab.png" alt="TokenLens Prompt Lab" width="100%" />
</p>

---

## Supported Tools

TokenLens automatically finds local logs across your coding tools — no setup required.

| AI Coding Tool | Auto-Discovered | What's Tracked |
| :--- | :---: | :--- |
| **Claude Code** | Yes | Fresh input, cache read/write, output, repo names |
| **OpenAI Codex CLI** | Yes | Turn deltas, cached input, output, active & archived sessions |
| **Google Antigravity** | Yes | Fresh input, cache reads, output, thinking, truncated tool bytes |
| **Gemini CLI** | Yes | Input, cached tokens, output, thoughts, tool calls |
| **Cursor** | Yes | Agent & composer session token usage |
| **Cline / Roo Code** | Yes | Task input, output, cache read & cache write |
| **OpenCode** | Yes | Input, output, cache read/write, reasoning tokens |
| **Aider** | Yes | Sent, cache hit, and received session blocks |
| **Custom JSONL Agent** | Via config | Map any JSONL log with `tokenlens init` |

<details>
<summary><strong>View exact local log paths &amp; parsing details</strong></summary>

<br />

<p align="center">
  <img src="./docs/assets/how-it-works.jpg" alt="How TokenLens Works — Local Parsers, Waste Engine, and Live Dashboard" width="100%" />
</p>

| AI Coding Tool | Local Log Path | Parsing Notes |
| :--- | :--- | :--- |
| **Claude Code** | `~/.claude/projects/**/*.jsonl` | Deduplicates split multi-block assistant lines by `message.id` &amp; preserves repo names via `cwd` |
| **OpenAI Codex CLI** | `~/.codex/sessions/**/*.jsonl` &amp; `archived_sessions/` | Sums `last_token_usage` deltas, skips duplicate watermarks &amp; separates `cached_input_tokens` |
| **Google Antigravity** | `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl` | Parses `PLANNER_RESPONSE` fresh input, cache reads, output, thinking &amp; truncated tool bytes |
| **Gemini CLI** | `~/.gemini/tmp/*/chats/session-*.json` &amp; `*.jsonl` | Parses `tokens.input`, `tokens.cached` (no double-count), `tokens.output`, `tokens.thoughts` |
| **Cline / Roo Code** | VS Code `globalStorage/*/tasks/*/ui_messages.json` | Parses `api_req_started` input, output, cache read &amp; cache write metrics |
| **OpenCode** | `~/.local/share/opencode/storage/message/` | Parses message `tokens.input`, `output`, `cache.read/write` &amp; `reasoning` |
| **Aider** | `.aider.chat.history.md` | Parses `Tokens: ... sent, ... cache hit, ... received` blocks |
| **Cursor** | `~/.cursor/sessions/*.jsonl` &amp; `*.json` | Parses agent/composer session exports |
| **Custom JSONL** | Configured in `tokenlens.config.json` | Map any custom JSONL schema using dot-path selectors |

</details>

---

## Commands

```bash
# Daily, weekly, monthly & session tables (drop-in CLI workflow)
npx @dankomaster/tokenlens daily                        # Daily token & cost breakdown
npx @dankomaster/tokenlens daily --breakdown            # Include per-tool rows (--since / --until)
npx @dankomaster/tokenlens weekly                       # Weekly totals
npx @dankomaster/tokenlens monthly                      # Monthly totals
npx @dankomaster/tokenlens sessions --sort context      # Rank heaviest chats & peak context bloat

# 5-hour rolling quota monitor & status bar
npx @dankomaster/tokenlens blocks                       # Active 5h window, burn rate & reset countdown
npx @dankomaster/tokenlens blocks --live                # Live-updating 5h quota monitor
npx @dankomaster/tokenlens statusline                   # 1-line status bar for Claude Code / tmux / shell
npx @dankomaster/tokenlens top                          # Live refreshing terminal monitor (btop-style)
npx @dankomaster/tokenlens watch --alert-context 60k    # Ping you the second a chat crosses 60k tokens

# Dashboard, scorecard & auto-fix
npx @dankomaster/tokenlens                              # Live web dashboard (auto-opens browser)
npx @dankomaster/tokenlens summary                      # Terminal breakdown + top ways to save
npx @dankomaster/tokenlens share                        # Privacy-safe scorecard for X / Reddit / Discord
npx @dankomaster/tokenlens audit --json                 # Full TL001-TL007 waste findings as JSON
npx @dankomaster/tokenlens fix --write                  # Write tailored TOKENLENS_RULES.md & .geminiignore
npx @dankomaster/tokenlens export --format csv          # Export Excel / Google Sheets CSV
npx @dankomaster/tokenlens export --redact              # Export offline HTML with all prompts hidden
```

Tip: add `--demo` to any command to preview it with sample data, or `--days 7` / `--provider claude-code` / `--json` / `--csv` to filter and pipe output.

### Plug Into Claude Code's Status Line (or tmux)

Add a live 5-hour burn & `/compact` warning straight to Claude Code (`~/.claude/settings.json`):

```json
{
  "statusLine": {
    "type": "command",
    "command": "npx -y @dankomaster/tokenlens statusline"
  }
}
```

Output:
```text
TokenLens 5h: 1.23M tok · $1.96 · 77% cache · Grade F · resets 2h 25m · /compact (130.1k ctx)
```

---

## Use with MCP

Let your AI agent check its own burn rate and tell you when to run `/compact`.

Add this to your **Claude Code**, **Antigravity**, **Codex**, or **Cursor** MCP config:

```json
{
  "mcpServers": {
    "tokenlens": {
      "command": "npx",
      "args": ["-y", "@dankomaster/tokenlens", "mcp"]
    }
  }
}
```

Exposes 4 tools: `tokenlens_summary`, `tokenlens_audit`, `tokenlens_check_session`, and `tokenlens_generate_fixes`.

---

## Privacy

Your prompts and code never leave your machine:

- **Zero network requests** — binds strictly to `127.0.0.1`; the web demo parses dropped logs in browser memory.
- **Zero dependencies** — pure Node.js 20+ ESM, zero telemetry or third-party packages.
- **Auto-scrubbed** — strips home paths (`C:\Users\<you>`, `/Users/<you>`), API keys, Bearer tokens, and emails automatically.
- **Screenshot-ready** — 1-click **Safe View** hides every prompt and project name; `share` and PNG cards only include aggregate stats.

See [SECURITY.md](./SECURITY.md) for full details.

---

## Star History

<a href="https://www.star-history.com/#DankOMaster/TokenLens&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=DankOMaster/TokenLens&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=DankOMaster/TokenLens&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=DankOMaster/TokenLens&type=Date" width="100%" />
  </picture>
</a>

---

## Contributing

Adding a new AI coding tool (Windsurf, GitHub Copilot CLI, Amp, Goose, etc.) takes ~5 minutes — see **[CONTRIBUTING.md](./CONTRIBUTING.md)**.

```bash
git clone https://github.com/DankOMaster/TokenLens.git
cd TokenLens
npm test
```

## License

[MIT](./LICENSE) — if TokenLens helped stretch your quota, consider giving it a ⭐ on GitHub!
