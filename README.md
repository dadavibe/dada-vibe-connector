# Dada Vibe Connector 2.0 – Local MCP Server for DAWs (8 on macOS, 7 on Windows 11)

[![M8ven Score](https://m8ven.ai/badge/mcp/dadavibe-dada-vibe-connector-ael2q8?v=8dbb26b71305590096ccabe7229d7af5&variant=verified)](https://m8ven.ai/mcp/dadavibe-dada-vibe-connector-ael2q8?s=readme) [![Glama MCP Server](https://glama.ai/mcp/servers/dadavibe/dada-vibe-connector/badges/score.svg)](https://glama.ai/mcp/servers/dadavibe/dada-vibe-connector)

**Dada Vibe Connector 2.0** is a native local **MCP server** (Model Context Protocol) connecting AI assistants — **Claude Desktop**, **ChatGPT / Codex**, **Google Antigravity**, **Cherry Studio** and **VS Code (Codex, Claude Code)** — directly to your own DAW project on **macOS** (Apple Silicon & Intel) and **Windows 11 (x64)**:

- **Logic Pro 12 & Logic Pro 13** *(macOS)*
- **Ableton Live 12** *(macOS & Windows 11)*
- **Bitwig Studio** *(macOS & Windows 11)*
- **Steinberg Cubase & Steinberg Nuendo** *(macOS & Windows 11)*
- **FL Studio 2025 / 2026** *(macOS & Windows 11)*
- **REAPER 7.86+** *(macOS & Windows 11)*
- **Avid Pro Tools** *(macOS & Windows 11)*

Write and edit MIDI & **MPE v1.0** (MIDI Polyphonic Expression), load instruments and presets, adjust native and third-party plug-in parameters in real units (Hz, dB, ms), draw automation, balance mixes, measure loudness (LUFS / true peak) and export audio. The Connector itself needs no cloud account — you listen, decide and direct.

- Website: https://dadavibe.com/
- Buy (macOS €49 / Windows 11 €39, one-time): https://dadavibe.com/buy/
- What is MCP? DAW MCP server on Windows 11 & Mac: https://dadavibe.com/mcp/
- Setup guide (macOS & Windows 11): https://dadavibe.com/getting-started/
- DAW MCP guides (Windows 11 & Mac): [FL Studio](https://dadavibe.com/fl-studio-mcp/) · [Ableton Live](https://dadavibe.com/ableton-mcp/) · [Cubase & Nuendo](https://dadavibe.com/cubase-mcp/) · [REAPER](https://dadavibe.com/reaper-mcp/) · [Pro Tools](https://dadavibe.com/pro-tools-mcp/) · [Bitwig Studio](https://dadavibe.com/bitwig-mcp/) · [Logic Pro (Mac)](https://dadavibe.com/logic/)
- Release updates: https://dadavibe.com/updates/
- Demos: https://www.youtube.com/@DadaVibeAi

**Try it free for 7 days. No card.** → https://dadavibe.com/trial/

> **Open-source MCP server + native DAW desktop bridge:** This repository contains the complete **MIT-licensed open-source stdio MCP server implementation** ([`bin/dada-vibe-mcp.js`](bin/dada-vibe-mcp.js) — zero external dependencies, runnable directly via Node.js, `npx`, or [`Dockerfile`](Dockerfile)), client plugin manifests, and documentation. At runtime, the open-source MCP server connects over local IPC (`mcp.sock` / local TCP) to the companion **Dada Vibe Connector 2.0** native DAW desktop application on macOS and Windows 11 (free 7-day trial, commercial licence).

## What you can do in your DAW

Use text instructions, or voice when your MCP client supports it, to work directly inside your open DAW session. Your AI client interprets the musical request; Dada Vibe Connector executes verified operations in your DAW and reads back the result.

### Compose and edit MIDI & MPE v1.0 parts

- Create melodies, bass lines, chord progressions, arpeggios, guitar/string voicings and drum patterns across 35+ genre recipes (including electronic, pop, hip-hop, rock, orchestral, Hyperpop and Canzone italiana).
- Full **MMA MPE v1.0** recognition for 65+ MPE-capable synthesizers (`Alchemy`, `Massive X`, `Pigments`, `Serum`, `Vital`, `Equator2`, `Surge XT`, `Diva`, `Wavetable`, `Drift`, `Meld`, `Padshop 2` and more) with per-note Pitch Bend, CC74 Slide, Channel Pressure and Lift velocity across member channels `Ch 2..16`.
- Read notes from existing clips/regions and modify pitch, timing, duration, velocity and controllers.
- Build full-song multi-section passages up to DAW-scale bar and note counts.

**Example:** *"Create a 16-bar Hyperpop hook with an MPE gliding lead on Alchemy, distorted 808 bass and fast trap drums."*

### Build and revise an arrangement

- Create, select, repeat, split, join, duplicate and move clips/regions across the timeline.
- Name and organize tracks, set track colours, manage groups/stacks and add song section markers.

**Example:** *"Extend the arrangement from 16 to 64 bars with a breakdown at bar 33 and a final chorus drop at bar 49."*

### Load instruments and control effects in real units

- Create instrument and audio tracks and load installed DAW patches, stock instruments or third-party VST3 / AU / CLAP / AAX plug-ins.
- Read and set exposed plug-in parameters in musical units such as **Hz, dB, ms and %**.
- Browse and load factory presets, manage insert order, bypass slots and configure Aux / return buses.

**Example:** *"Insert an EQ on the vocal track and set a high-pass filter at 110 Hz, then send -14 dB to a plate reverb bus."*

### Write automation

- Create, read and edit track and plug-in parameter automation curves and ramps over a chosen bar range.

**Example:** *"Automate a rising low-pass filter cutoff sweep on the synth pad from bar 9 to bar 17."*

### Mix, route, measure audio and export

- Adjust faders, pan, mute, solo, sends, buses and compressor sidechain ducking.
- Capture audio from tracks or the master bus and measure integrated **LUFS**, loudness range and **true peak (dBTP)**.
- Analyze reference tracks for tempo, spectral balance and dynamics.
- Save projects (`Save` / `Save As`) and bounce/export full mixes or stems.

**Example:** *"Measure the chorus loudness in LUFS and true peak, then balance the drums and bass for -14 LUFS."*

## Requirements

- **macOS:** Apple Silicon or Intel Mac running **macOS 15.0 or later**, with one or more supported DAWs installed (`Logic Pro 12`, `Logic Pro 13`, `Ableton Live 12`, `Bitwig Studio`, `Cubase`, `Nuendo`, `FL Studio`, `REAPER 7.86+`, `Pro Tools`).
- **Windows:** 64-bit **Windows 11 (x64)** with one or more supported DAWs installed (`Ableton Live 12`, `Bitwig Studio`, `Cubase`, `Nuendo`, `FL Studio`, `REAPER 7.86+`, `Pro Tools`).
- **AI client:** **Claude Desktop**, **ChatGPT / Codex**, **Google Antigravity**, or **VS Code** (Codex / Claude Code).
- **Dada Vibe Connector 2.0:** signed & Apple-notarized macOS `.pkg` installer (or signed Windows 11 `.exe` installer). 7-day free trial with no card required; one-time licence purchase at https://dadavibe.com/buy/.

## Quick start

1. Download and install **Dada Vibe Connector 2.0** from https://dadavibe.com/trial/ (7-day free trial) or https://dadavibe.com/buy/.
2. Open **Dada Vibe Connector**, select your DAW profile, and click **Connect** next to your AI assistant (**Claude**, **ChatGPT / Codex**, **Google Antigravity**, or **VS Code**).
3. On macOS, grant any requested system permissions (Accessibility, Automation, and Screen Recording for graphical plug-in inspection).
4. Run a read-only check in your AI assistant:
   > Using Dada Vibe Connector, read the current state of my open DAW project (tempo, time signature and tracks). Change nothing and do not start playback.

Client setup notes: [Claude Desktop](docs/claude-desktop.md) · [ChatGPT / Codex](docs/chatgpt.md) · [Google Antigravity](docs/google-antigravity.md) · [VS Code (Codex, Claude Code)](docs/vscode-copilot.md)

## 1-Click AI Client Installation

- **Claude Desktop (`.mcpb` 1-Click Extension, macOS & Windows 11):** Download [`DadaVibeConnector.mcpb`](https://github.com/dadavibe/dada-vibe-connector/releases/download/v2.0.612/DadaVibeConnector.mcpb) (or [`updates.dadavibe.com/connector/DadaVibeConnector.mcpb`](https://updates.dadavibe.com/connector/DadaVibeConnector.mcpb)) and open it in **Claude Desktop → Settings → Extensions**.
- **VS Code (1-Click MCP Install, macOS & Windows 11):** [`vscode:mcp/install` 1-Click Link](vscode:mcp/install?%7B%22name%22%3A%22dada-vibe-connector%22%2C%22type%22%3A%22stdio%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22github%3Adadavibe/dada-vibe-connector%22%2C%22--client%22%2C%22vscode%22%5D%7D)
- **Cherry Studio (1-Click MCP Install, macOS & Windows 11):** `cherrystudio://mcp/install?servers=eyJtY3BTZXJ2ZXJzIjp7ImRhZGEtdmliZS1jb25uZWN0b3IiOnsiY29tbWFuZCI6Im5weCIsImFyZ3MiOlsiLXkiLCJnaXRodWI6ZGFkYXZpYmUvZGFkYS12aWJlLWNvbm5lY3RvciIsIi0tY2xpZW50IiwiY2hlcnJ5Il19fX0=`
- **Google Antigravity:**
  ```bash
  agy plugin install https://github.com/dadavibe/dada-vibe-connector
  ```
- **Claude Code:**
  ```text
  /plugin marketplace add dadavibe/dada-vibe-connector
  /plugin install dada-vibe-connector@dada-vibe
  ```
- **Any MCP Client via `npx` (macOS & Windows 11):**
  ```bash
  npx -y github:dadavibe/dada-vibe-connector
  ```
- **Inside Dada Vibe Connector 2.0:** Open the app, choose your DAW, and click **Add to Claude / ChatGPT & Codex / Antigravity / Cherry Studio** — it configures your local MCP client automatically in one click.

## MCP Directories & Inspection

- **Official MCP Registry:** `com.dadavibe/dada-vibe-connector`
- **Glama MCP Directory:** Browse the server listing, exposed tools and quality score on [Glama MCP Directory (`dadavibe/dada-vibe-connector`)](https://glama.ai/mcp/servers/dadavibe/dada-vibe-connector), or inspect MCP schemas with [Glama MCP Inspector](https://glama.ai/mcp/inspector).

## Privacy Policy

Full notice: https://dadavibe.com/privacy/ · Controller: Leoš Pajer (Dada Vibe), IČO 72446757, Prague, Czech Republic · Contact: info@dadavibe.com

- **Local execution:** Dada Vibe Connector runs locally on your computer with no user account and no cloud relay of your music or chat history.
- **What leaves your computer:**
  1. **Update checks:** HTTPS requests to `https://updates.dadavibe.com/` (`connector/stable.json` on macOS, `connector/windows/x64/stable.json` on Windows) without cookies or personal data.
  2. **Licence activation:** Purchased Payhip licence keys are verified once via `https://updates.dadavibe.com/logic/v1/activate` and stored locally as an Ed25519-signed offline receipt. The 7-day trial requires no e-mail or payment card.
  3. **Privacy-safe diagnostics:** Technical error reports, anonymous daily step totals and unknown genre counters sent to `https://report.dadavibe.com/` contain strictly whitelisted technical codes — never project, track or file names, audio, MIDI, screenshots or prompts. Automatic error reporting can be switched off at any time in the app settings.

## Support & Licence

- Issues and questions: [open an issue](https://github.com/dadavibe/dada-vibe-connector/issues) or e-mail info@dadavibe.com
- The stdio MCP server implementation ([`bin/dada-vibe-mcp.js`](bin/dada-vibe-mcp.js)), `Dockerfile`, documentation, and plugin manifests in this repository are open source under the MIT License — see [LICENSE](LICENSE).
- The companion **Dada Vibe Connector 2.0** native DAW desktop application is proprietary software: https://dadavibe.com/licence/

Dada Vibe is independent and not affiliated with Apple, Ableton, Bitwig, Steinberg, Image-Line, Cockos, Avid, Anthropic, OpenAI, Google or Microsoft. All product and company names are trademarks of their respective holders.
