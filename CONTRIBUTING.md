# Contributing to TokenLens

Thanks for helping make AI coding usage transparent and affordable for everyone!

TokenLens is intentionally **zero-dependency** (pure Node.js 20+ ESM + vanilla HTML/CSS/SVG/Canvas) so anyone can clone and run it in milliseconds.

## Running Locally

```bash
git clone https://github.com/DankOMaster/TokenLens.git
cd TokenLens
npm test
npm run demo
```

## Adding Support for a New AI Coding Tool (5 Minutes)

Want to add native support for Cursor, Windsurf, Cline, Aider, OpenCode, or another local agent?

1. Create a parser in `src/parsers/<tool-id>.js` exporting:
   - `discover<Tool>Files(rootPaths)`
   - `parse<Tool>Session(filePath, contentOverride = null)` returning a normalized session object (`{ id, rawId, provider, project, title, filePath, startedAt, updatedAt, turns }`).
2. Register the provider metadata in `src/config.js` (`PROVIDER_META` and `getDefaultConfig()`).
3. Wire it into `builtInSpecs` inside `src/parsers/index.js`.
4. Add model pricing/quota weights in `src/pricing.js` if new model families are needed.
5. Add a unit test in `test/tokenlens.test.js` using a minimal anonymized sample transcript (no real secrets or private prompts).
6. Run `npm test` and open a Pull Request!

## Rebuilding the Hosted Live Demo

If you update `ui/` or `src/demo.js`, regenerate the static GitHub Pages demo before committing:

```bash
npm run build:pages
```
