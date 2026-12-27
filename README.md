<p align="center">
  <img src="./docs/assets/tokenlens-banner.jpg" alt="TokenLens — AI Token & Quota Usage Visualizer for Antigravity, Gemini CLI, Claude Code & Codex" width="100%" />
</p>

<p align="center">
  <strong>See where your Google Antigravity, Gemini CLI, Claude Code &amp; OpenAI Codex usage goes — and stretch your quota up to 3× longer.</strong>
</p>

<p align="center">
  <a href="https://dankomaster.github.io/TokenLens/"><img src="https://img.shields.io/badge/Try%20Live%20Demo-No%20Install%20Required-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Try Live Interactive Demo" /></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@dankomaster/tokenlens"><img src="https://img.shields.io/npm/v/@dankomaster/tokenlens?style=flat-square&color=0ea5e9" alt="npm version" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-10b981?style=flat-square" alt="MIT License" /></a>
  <a href="https://github.com/DankOMaster/TokenLens/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/DankOMaster/TokenLens/ci.yml?style=flat-square&label=CI" alt="CI" /></a>
  <img src="https://img.shields.io/badge/dependencies-0-10b981?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D20-38bdf8?style=flat-square" alt="Node.js >= 20" />
  <img src="https://img.shields.io/badge/Privacy-100%25%20Local%20%26%20Redacted-818cf8?style=flat-square" alt="100% Local & Privacy-Safe" />
</p>

---

## Try It in 5 Seconds

- **One-Command Local Dashboard (Auto-Opens Browser):**
  ```bash
  npx @dankomaster/tokenlens          # Watches your real local logs at http://127.0.0.1:4318
  ```
- **Zero-Install Browser App:** Open **[dankomaster.github.io/TokenLens](https://dankomaster.github.io/TokenLens/)** to explore live charts, simulate prompts, compare models in **Prompt Lab**, or **drop any local `.jsonl`/`.json` transcript** (parsed 100% inside your browser — nothing is uploaded).
- **Live Terminal Monitor (`btop`-style) & Auto-Fix Guardrails:**
  ```bash
  npx @dankomaster/tokenlens top --demo     # Live refreshing terminal usage monitor
  npx @dankomaster/tokenlens fix --write    # Writes tailored AGENTS.md rules & .geminiignore
  ```

> **Zero runtime dependencies. Zero API keys. Zero cloud uploads.**

---

## Clean, Uncluttered Dashboard

### 1. Overview — Instant Verdict, Context Snowball Curve & Prompts Eating Usage

Understand where your quota went in 2 seconds: one plain-English headline, 3 core metrics, a live **Context Snowball Curve**, **Tools / Models / Bloat** breakdown, clickable prompt bars, and a 1-click **Safe View** toggle that hides all prompt text and project names for screenshots or screen-sharing:

<p align="center">
  <img src="./docs/assets/dashboard-overview.png" alt="TokenLens Minimalist Overview Dashboard — Hero Verdict, 3 Core KPIs, Context Snowball Curve, Tool Breakdown, and Prompts Eating Usage" width="100%" />
</p>

### 2. Save Quota — Simple Simulator, Top Fixes & Copy-Ready Guardrails

Adjust 3 simple habits to preview your exact token reduction and quota multiplier, review your highest-impact fixes (`TL001`–`TL007`), copy tailored `AGENTS.md` / `.geminiignore` rules, or download a privacy-safe PNG Efficiency Card:

<p align="center">
  <img src="./docs/assets/savings-advisor.png" alt="TokenLens Save Quota View — Simple Savings Simulator, Ranked Fixes, and Copy-Ready Guardrails" width="100%" />
</p>

### 3. Prompt Lab — Check Model Cost Before Sending + Private Log Drop

Compare fast vs. flagship models (`Gemini 4 Hydrogen` vs `Neon High`, `Claude Haiku` vs `Opus`, `GPT-5 Mini` vs `Codex`) before hitting send, or drop any local `.jsonl`/`.json` transcript to analyze it privately in your browser:

<p align="center">
  <img src="./docs/assets/prompt-lab.png" alt="TokenLens Prompt Lab — Pre-Flight Model Cost Comparator and Private Log Drop Zone" width="100%" />
</p>

---

## How It Works (100% Local & Private)

<p align="center">
  <img src="./docs/assets/how-it-works.jpg" alt="How TokenLens Works — Local AI Log Parsers, Waste Engine, and Live Visuals" width="100%" />
</p>

| AI Coding Tool | Local Log Path Auto-Discovered | Accurate Parsing |
| :--- | :--- | :--- |
| **Google Antigravity** | `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl` | Parses `PLANNER_RESPONSE` fresh input, cache reads, output, thinking & truncated tool bytes |
| **Gemini CLI** | `~/.gemini/tmp/*/chats/session-*.json` & `*.jsonl` | Parses `tokens.input`, `tokens.cached` (no double-count), `tokens.output`, `tokens.thoughts` & tool results |
| **Claude Code** | `~/.claude/projects/**/*.jsonl` | Deduplicates split multi-block assistant lines by `message.id` & preserves repo names via `cwd` |
| **OpenAI Codex CLI** | `~/.codex/sessions/**/*.jsonl` & `archived_sessions/` | Sums `last_token_usage` deltas, skips duplicate watermarks & separates `cached_input_tokens` |
| **Cline / Roo Code** | VS Code `globalStorage/*/tasks/*/ui_messages.json` | Parses `api_req_started` input, output, cache read & cache write metrics |
| **OpenCode** | `~/.local/share/opencode/storage/message/` | Parses message `tokens.input`, `output`, `cache.read/write` & `reasoning` |
| **Aider** | `.aider.chat.history.md` | Parses `Tokens: ... sent, ... cache hit, ... received` session blocks |
| **Cursor** | `~/.cursor/sessions/*.jsonl` & `*.json` | Parses agent/composer session exports |
| **Custom JSONL Agent** | Configured via `tokenlens.config.json` | Map any custom JSONL log schema with dot-path selectors |

---

## Built-In Privacy Guard

TokenLens is designed so **nothing private of yours — or anyone else's — is ever shared**:
- **Zero network requests**: Binds strictly to `127.0.0.1`; the hosted browser demo parses dropped files purely in client-side memory.
- **Automatic path & secret scrubbing**: Home directories (`C:\Users\<name>\`, `/Users/<name>/`, `/home/<name>/`) are always collapsed to `~/...`; API keys, Bearer tokens, and email addresses are automatically redacted.
- **1-Click Safe View**: Toggle **Safe View** in the top bar to instantly mask every prompt and project name before taking screenshots or screen-sharing.
- **Redacted exports**: Pass `--redact` to `node bin/tokenlens.js export --redact` to strip all prompt text and project names from exported HTML reports.
- **Privacy-Safe Share Card**: Downloaded PNG efficiency cards contain only aggregate scores and percentages — zero prompts or file paths.

---

## CLI & MCP Reference

```bash
npx @dankomaster/tokenlens                              # Launch live local dashboard (auto-opens browser)
npx @dankomaster/tokenlens ui --demo                    # Launch Demo Mode (auto-increments port if busy)
npx @dankomaster/tokenlens top                          # Live refreshing terminal monitor
npx @dankomaster/tokenlens watch --alert-context 60k    # Alert the second a chat crosses 60k tokens
npx @dankomaster/tokenlens summary                      # Instant terminal usage & savings summary
npx @dankomaster/tokenlens audit --json                 # Detailed TL001-TL007 waste findings
npx @dankomaster/tokenlens fix --write                  # Write tailored TOKENLENS_RULES.md & .geminiignore
npx @dankomaster/tokenlens export --format csv          # Export Excel/Sheets-ready CSV report
npx @dankomaster/tokenlens export --redact              # Export a privacy-safe offline HTML report
npx @dankomaster/tokenlens mcp                          # Zero-dependency stdio MCP server for AI agents
npx @dankomaster/tokenlens init                         # Generate customizable tokenlens.config.json
```

### Use TokenLens Over MCP (Let Your Agent Check Its Own Burn)

Add TokenLens to your Antigravity, Claude Code, Codex, or Cursor MCP config so the agent can call `tokenlens_summary`, `tokenlens_audit`, `tokenlens_check_session`, and `tokenlens_generate_fixes`:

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

---

## Contributing & Tests

Adding native support for Cursor, Cline, Windsurf, Aider, or OpenCode takes ~5 minutes — see **[CONTRIBUTING.md](./CONTRIBUTING.md)**.

```bash
npm test
```

## License

[MIT](./LICENSE)
