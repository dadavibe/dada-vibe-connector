---
name: dada-vibe-connector
description: Compose, arrange, load instruments, mix, sidechain, and master real sessions in Logic Pro, Ableton Live, FL Studio, Cubase, REAPER, Pro Tools, Bitwig, and Nuendo via Dada Vibe Connector. Use whenever the user wants to make music or control a DAW.
---

# Dada Vibe Connector

Dada Vibe Connector bridges Antigravity directly to the user's open DAW on macOS and Windows 11.

## Quick Workflow

1. Call `dada_vibe_connector` with `{"tool": "guide", "arguments": {}}` first to read the currently selected DAW, its live tools, and mixing/mastering rules.
2. Always write arrangement section markers automatically, bypass Stereo Out / Master effects before running `balance_mix` on the fullest 8-bar peak section, and close floating plugin windows when done.
