# Security & Privacy Policy

## Local-First Privacy Architecture

TokenLens is built so **zero private prompts, transcripts, API keys, or personal paths ever leave your machine**:

- **Zero outbound network requests**: The local server binds strictly to `127.0.0.1` (loopback) and reads only local transcript files you already have on disk.
- **Zero runtime dependencies**: No third-party packages, telemetry SDKs, or analytics beacons.
- **Automatic scrubbing (`src/privacy.js`)**: Home directory prefixes (`C:\Users\<name>\`, `/Users/<name>/`, `/home/<name>/`) are collapsed to `~/...`, and common API tokens (`sk-...`, `AIza...`, `ghp_...`, `Bearer ...`) and email addresses are automatically redacted from payloads and exports.
- **In-browser file analysis**: Dropped `.jsonl`/`.json` files on the static web demo are parsed strictly inside browser memory via the File API — nothing is uploaded.
- **Safe View & Redacted Exports**: Toggle **Safe View** in the dashboard to hide all prompt text and project names before taking screenshots or screen-sharing, or run `node bin/tokenlens.js export --redact`.
- **Hardened local server**: Enforces `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, strict static-file directory boundary checks, loopback-only `Host` validation (DNS rebinding protection), and localhost-only `Origin` validation on `POST` endpoints.

## Reporting a Vulnerability

If you discover a security or privacy issue in TokenLens, please open a private security advisory on GitHub (`Security` → `Report a vulnerability`) or contact the maintainer before posting publicly. We will acknowledge reports within 48 hours.
