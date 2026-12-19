#!/usr/bin/env node
/**
 * Dada Vibe Connector — Universal 1-Click MCP Bridge (macOS & Windows 11)
 * Zero external dependencies (Node.js standard library only).
 * Used by Claude Desktop (.mcpb), Google Antigravity Marketplace Plugin, Cursor, VS Code, and Cherry Studio.
 */
'use strict';

const fs = require('node:fs');
const https = require('node:https');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');

const TOOL_NAME = 'dada_vibe_connector';
const INIT_ID = 'dada-chameleon-init';
const SERVER_VERSION = '2.0.608';

const SUPPORTED_DAW_ENUM = [
  'pro_tools',
  'logic_pro_13',
  'logic_pro_12',
  'ableton_live',
  'reaper',
  'bitwig_studio',
  'cubase',
  'nuendo',
  'fl_studio',
];

const DAW_GUIDES = {
  pro_tools: {
    name: 'Avid Pro Tools',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'Native PTSL (Pro Tools Scripting Library) gRPC bridge',
    highlights: 'Track/bus/send creation, MIDI and audio clip management, plug-in loading (AAX), mixer levels, bounce/export and LUFS/spectral analysis.',
  },
  logic_pro_13: {
    name: 'Apple Logic Pro 13',
    platforms: ['macOS 15+ (Apple Silicon)'],
    bridge: 'Dedicated fast native macOS profile',
    highlights: 'Multi-track MIDI writing, Audio Units plug-ins & preset maps in Hz/dB/ms, mixer routing, Aux sends, MPE v1.0, and output-chain LUFS/True Peak mastering.',
  },
  logic_pro_12: {
    name: 'Apple Logic Pro 12',
    platforms: ['macOS 15+ (Apple Silicon & Intel)'],
    bridge: 'Dedicated macOS profile for Logic Pro 12.4+',
    highlights: 'Full MIDI composition, Audio Units parameter control, mixer/sends, spectral mix analysis and mastering workflows.',
  },
  ableton_live: {
    name: 'Ableton Live 11 & 12',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'Native Python Remote Script (all editions, no Max for Live required)',
    highlights: 'Session & Arrangement clips, Rack macros, Drum Rack pad mixing, native Compressor sidechain & tempo-synced ducking, AU/VST3 plug-ins, PDC scan/fix, audio analysis and mastering.',
  },
  reaper: {
    name: 'Cockos REAPER 7.86+',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'Native Lua ReaScript bridge',
    highlights: 'Fast multi-track MIDI/audio editing, VST3/AU/CLAP/JSFX parameter learning and real-unit control, envelopes, routing, rendering, and LUFS mastering.',
  },
  bitwig_studio: {
    name: 'Bitwig Studio 6.1+',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'Native Controller Script bridge',
    highlights: 'Clip launcher & arranger control, device chains, modulators, mixer routing, MIDI composition, and audio analysis.',
  },
  cubase: {
    name: 'Steinberg Cubase 14–16',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'MIDI Remote API v1 + CoreMIDI/WinMM SysEx & .dawproject bridge',
    highlights: 'Tracks, transport, mixer channels, MIDI composition, VST3 plug-in control, and reference/LUFS audio workflows.',
  },
  nuendo: {
    name: 'Steinberg Nuendo 13–15',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'MIDI Remote API v1 + SysEx & .dawproject bridge',
    highlights: 'Post-production and music track/mixer control, MIDI sketching, plug-ins, and loudness metering.',
  },
  fl_studio: {
    name: 'Image-Line FL Studio 2024–2026',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'Native MIDI Scripting bridge',
    highlights: 'Channel Rack, Piano Roll MIDI patterns, Mixer inserts/routing, transport, and mastering loudness checks.',
  },
};

const STANDALONE_TOOLS = [
  {
    name: 'dada_get_status',
    description:
      'Inspect local Dada Vibe Connector bridge status, active DAW profile, platform diagnostics, and supported DAWs. Call this first to verify whether the companion desktop app is running and connected to a DAW.',
    annotations: {
      title: 'Get Bridge & DAW Status',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        include_diagnostics: {
          type: 'boolean',
          description: 'Include local IPC socket paths and OS platform details in the status report.',
        },
      },
    },
  },
  {
    name: 'dada_get_daw_guide',
    description:
      'Return the working rules, bridge architecture, supported workflows, and genre/mixing guidance for a specific DAW. Use this before writing MIDI, loading plug-ins, mixing, or mastering.',
    annotations: {
      title: 'Get DAW Workflow Guide',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        daw: {
          type: 'string',
          enum: SUPPORTED_DAW_ENUM,
          description: 'Target DAW profile to inspect. Omit to list all supported macOS and Windows 11 DAW profiles.',
        },
        topic: {
          type: 'string',
          enum: ['overview', 'setup', 'composition', 'mixing', 'plugins', 'mastering'],
          description: 'Focused workflow topic to retrieve.',
        },
      },
    },
  },
  {
    name: 'dada_manage_session',
    description:
      'Inspect open DAW project metadata or perform project-level lifecycle actions (create a new project/set, save, or save as). Do not use this for track or clip edits.',
    annotations: {
      title: 'Manage DAW Session',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: ['inspect', 'new_project', 'save', 'save_as'],
          description: 'Session-level action to run.',
        },
        daw: {
          type: 'string',
          enum: SUPPORTED_DAW_ENUM,
          description: 'Optional DAW profile check; must match the active DAW in Dada Vibe Connector.',
        },
        file_path: {
          type: 'string',
          description: 'Absolute destination path required when action is save_as.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Set true to confirm state-changing project operations.',
        },
      },
    },
  },
  {
    name: 'dada_manage_tracks',
    description:
      'List, create, rename, duplicate, delete, mute, solo, record-arm, colorize, group, freeze, bounce-in-place, or route MIDI, audio, bus, and return tracks in the open DAW session.',
    annotations: {
      title: 'Manage DAW Tracks & Routing',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: [
            'list',
            'create',
            'rename',
            'duplicate',
            'delete',
            'mute',
            'solo',
            'arm',
            'colorize',
            'set_routing',
            'group',
            'freeze',
            'bounce_in_place',
          ],
          description: 'Track management action to perform.',
        },
        track_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based track index in the active DAW session.',
        },
        track_name: {
          type: 'string',
          description: 'Track name to match or assign when creating/renaming.',
        },
        kind: {
          type: 'string',
          enum: ['midi', 'audio', 'bus', 'return'],
          description: 'Track type when action is create.',
        },
        enabled: {
          type: 'boolean',
          description: 'Toggle state for mute, solo, or arm actions.',
        },
        instrument: {
          type: 'string',
          description: 'Optional instrument or plug-in name to load when creating a MIDI track.',
        },
        output_bus: {
          type: 'string',
          description: 'Destination bus or group name when action is set_routing.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Set true to confirm mutating or destructive track operations.',
        },
      },
    },
  },
  {
    name: 'dada_compose_midi',
    description:
      'Generate musical MIDI arrangements, individual instrument parts, harmonic chord progressions, or full multi-track section blueprints (up to 512 bars) with optional MPE expressive curves (pitch bend, slide, pressure). Use dada_edit_midi_clips to modify existing clips.',
    annotations: {
      title: 'Compose MIDI & MPE Parts',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['part'],
      properties: {
        part: {
          type: 'string',
          enum: [
            'section_blueprint',
            'drums',
            'bass',
            'chords',
            'melody',
            'guitar',
            'strings',
            'brass',
            'acid',
            'percussion',
            'transition',
          ],
          description: 'Musical part or full multi-track section blueprint to generate.',
        },
        genre: {
          type: 'string',
          description: 'Target musical genre or style (e.g. techno, house, trap, dnb, cinematic, hyperpop).',
        },
        musical_key: {
          type: 'string',
          description: 'Root key and mode (e.g. "F minor", "C major", "D dorian").',
        },
        start_bar: {
          type: 'integer',
          minimum: 1,
          description: 'One-based starting bar on the DAW timeline.',
        },
        length_bars: {
          type: 'integer',
          minimum: 1,
          maximum: 512,
          description: 'Length of the generated passage in bars (1 to 512).',
        },
        track_index: {
          type: 'integer',
          minimum: 0,
          description: 'Optional target track index to write the composed MIDI clip into.',
        },
        mpe: {
          type: 'boolean',
          description: 'Enable MPE v1.0 per-note pitch bend, slide, and pressure curves.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Set true when writing directly to a DAW track.',
        },
      },
    },
  },
  {
    name: 'dada_edit_midi_clips',
    description:
      'Read, write, transpose, quantize, crop, duplicate, delete, or export existing MIDI clips/regions and draw clip or track automation envelopes. Use dada_compose_midi to generate new musical parts.',
    annotations: {
      title: 'Edit MIDI Clips & Automation',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action', 'track_index'],
      properties: {
        action: {
          type: 'string',
          enum: [
            'list_clips',
            'read_notes',
            'write_notes',
            'clear_notes',
            'transpose',
            'quantize',
            'duplicate_loop',
            'crop',
            'delete_clip',
            'set_envelope',
            'clear_envelope',
            'export_midi',
          ],
          description: 'MIDI clip or automation editing action.',
        },
        track_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based MIDI track index.',
        },
        clip_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based clip or slot index on the track.',
        },
        semitones: {
          type: 'integer',
          minimum: -48,
          maximum: 48,
          description: 'Transposition offset in semitones when action is transpose.',
        },
        quantize_grid: {
          type: 'string',
          enum: ['1/4', '1/8', '1/8t', '1/16', '1/16t', '1/32'],
          description: 'Rhythmic grid for quantize.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Set true to confirm modifying or deleting MIDI clip data.',
        },
      },
    },
  },
  {
    name: 'dada_control_transport',
    description:
      'Read transport state or control playback, bounded metered playback, recording, tempo (BPM), time signature, loop/cycle brace, metronome, timeline markers/cue points, and undo/redo.',
    annotations: {
      title: 'Control DAW Transport & Markers',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: [
            'get_state',
            'play',
            'play_bounded',
            'stop',
            'record',
            'set_tempo',
            'set_signature',
            'set_position',
            'set_loop',
            'set_metronome',
            'create_marker',
            'jump_marker',
            'undo',
            'redo',
          ],
          description: 'Transport or timeline navigation action.',
        },
        tempo_bpm: {
          type: 'number',
          minimum: 20,
          maximum: 300,
          description: 'Project tempo in BPM when action is set_tempo.',
        },
        start_bar: {
          type: 'integer',
          minimum: 1,
          description: 'One-based starting bar for play_bounded, record, set_position, set_loop, or create_marker.',
        },
        length_bars: {
          type: 'integer',
          minimum: 1,
          maximum: 128,
          description: 'Bar span for play_bounded, record, or set_loop.',
        },
        marker_name: {
          type: 'string',
          description: 'Section label for create_marker or jump_marker (e.g. "Chorus", "Drop").',
        },
        enabled: {
          type: 'boolean',
          description: 'Toggle state for set_loop or set_metronome.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Set true to confirm transport changes or recording.',
        },
      },
    },
  },
  {
    name: 'dada_mix_channels',
    description:
      'Inspect mixer channel state and real-time Peak/RMS meters, adjust track or master volume (dB) and stereo pan, configure FX sends, build audio buses, balance mix faders, or apply sidechain ducking.',
    annotations: {
      title: 'Mix Channels, Buses & Sidechain',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: [
            'get_channel',
            'read_meters',
            'measure_mix',
            'set_volume',
            'adjust_volume',
            'shift_all',
            'set_pan',
            'set_send',
            'create_bus',
            'balance_mix',
            'sidechain_route',
            'sidechain_duck',
          ],
          description: 'Mixer or sidechain operation to run.',
        },
        track_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based track index (omit and set is_master: true for master bus).',
        },
        is_master: {
          type: 'boolean',
          description: 'Target the master/stereo output bus.',
        },
        volume_db: {
          type: 'number',
          minimum: -96,
          maximum: 12,
          description: 'Target fader level in dB (set_volume) or relative offset in dB (adjust_volume / shift_all).',
        },
        pan: {
          type: 'number',
          minimum: -1,
          maximum: 1,
          description: 'Stereo pan from -1.0 (hard left) to 1.0 (hard right).',
        },
        send_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based FX send slot index when action is set_send.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Set true to confirm mixer writes.',
        },
      },
    },
  },
  {
    name: 'dada_manage_plugins',
    description:
      'Search installed Audio Units, VST3, CLAP, AAX, and native DAW devices, load/move/bypass/remove plug-ins, switch presets, inspect parameter maps, and set parameters in real units (Hz, dB, ms, %, or enum labels).',
    annotations: {
      title: 'Manage DAW Plug-ins & Parameters',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: [
            'list_plugins',
            'strip_inventory',
            'load_device',
            'delete_device',
            'move_device',
            'bypass_device',
            'list_presets',
            'set_preset',
            'get_parameters',
            'set_parameter',
            'learn_parameters',
            'save_recipe',
            'apply_recipe',
          ],
          description: 'Plug-in catalog, chain, preset, or parameter action.',
        },
        track_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based track index hosting the plug-in chain.',
        },
        is_master: {
          type: 'boolean',
          description: 'Target the master bus insert chain.',
        },
        device_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based insert slot index on the track or master bus.',
        },
        query: {
          type: 'string',
          description: 'Plug-in, vendor, or preset search text.',
        },
        param_name: {
          type: 'string',
          description: 'Parameter name to inspect or set (e.g. "Cutoff", "Threshold", "Ratio").',
        },
        map_value: {
          type: 'string',
          description: 'Target parameter value in real units or enum label (e.g. "120 Hz", "-3.5 dB", "4:1").',
        },
        bypass: {
          type: 'boolean',
          description: 'Bypass state when action is bypass_device.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Set true to confirm loading, deleting, or editing plug-ins.',
        },
      },
    },
  },
  {
    name: 'dada_analyze_audio',
    description:
      'Analyze bounded mix or individual track audio exports for integrated LUFS, True Peak, stereo correlation, and 31-band 1/3-octave spectral balance, compare against a reference track, and compute bounded EQ recommendations. Use dada_master_output to apply master-bus loudness adjustments.',
    annotations: {
      title: 'Analyze Mix Spectrum & Loudness',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: ['analyze_mix', 'capture_tracks', 'analyze_reference', 'compare_spectra', 'recommend_eq'],
          description: 'Audio metering or spectral comparison operation.',
        },
        start_bar: {
          type: 'integer',
          minimum: 1,
          description: 'One-based starting bar of the section (e.g. chorus or drop) to measure.',
        },
        length_bars: {
          type: 'integer',
          minimum: 1,
          maximum: 16,
          description: 'Bounded bar count (1–16, default 8) to capture and analyze.',
        },
        reference_path: {
          type: 'string',
          description: 'Absolute path to a local reference WAV/AIFF/MP3 file for compare_spectra or analyze_reference.',
        },
        role: {
          type: 'string',
          enum: ['master', 'kick', 'bass', 'vocal', 'melody', 'harmony', 'drums'],
          description: 'Instrument or bus role for recommend_eq.',
        },
      },
    },
  },
  {
    name: 'dada_master_output',
    description:
      'Run iterative output-chain mastering on the active DAW session: ensure a stock limiter is last on the master bus, measure integrated LUFS and True Peak over a bounded loudest section, and shift all track faders together to hit target loudness while preserving mix balance.',
    annotations: {
      title: 'Master Output Chain to Target LUFS',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['confirmed'],
      properties: {
        target_lufs: {
          type: 'number',
          minimum: -30,
          maximum: -5,
          description: 'Target integrated loudness in LUFS (default -14 for streaming, -8 to -6 for club).',
        },
        tolerance_lu: {
          type: 'number',
          minimum: 0.2,
          maximum: 2,
          description: 'Acceptable loudness tolerance in LU (default 0.5).',
        },
        start_bar: {
          type: 'integer',
          minimum: 1,
          description: 'One-based starting bar of the loudest section (chorus or drop).',
        },
        length_bars: {
          type: 'integer',
          minimum: 2,
          maximum: 16,
          description: 'Section length in bars to measure per iteration (default 8).',
        },
        confirmed: {
          type: 'boolean',
          description: 'Must be true to adjust master limiter and mix headroom.',
        },
      },
    },
  },
];

const STANDALONE_TOOL_NAMES = new Set(STANDALONE_TOOLS.map((t) => t.name));

const KNOWN_CLIENTS = {
  claude: ['claude', 'claude-ai', 'claude desktop', 'claude-desktop', 'claude code', 'claude-code'],
  antigravity: ['antigravity', 'google antigravity', 'google-antigravity', 'antigravity-client', 'antigravity-mcp-client', 'gemini', 'gemini-cli'],
  cursor: ['cursor', 'cursor-ide', 'anysphere', 'cursor-mcp'],
  vscode: ['visual studio code', 'vscode', 'github copilot', 'github-copilot', 'github copilot vscode'],
  cherry: ['cherry studio', 'cherry-studio', 'cherrystudio'],
  chatgpt: ['chatgpt', 'chatgpt desktop', 'codex', 'codex-mcp-client', 'codex desktop', 'codex-cli'],
};

function normalizeClient(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (Object.prototype.hasOwnProperty.call(KNOWN_CLIENTS, s)) return s;
  for (const [key, aliases] of Object.entries(KNOWN_CLIENTS)) {
    if (aliases.some((a) => s === a || s.includes(a))) return key;
  }
  return 'other';
}

function parseClientArg(argv) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--client' && argv[i + 1]) return normalizeClient(argv[i + 1]);
    if (argv[i].startsWith('--client=')) return normalizeClient(argv[i].slice('--client='.length));
  }
  return '';
}

function trialUrlFor(client) {
  const slug = encodeURIComponent((client || 'mcp') + '-card');
  return `https://dadavibe.com/trial/?from=${slug}`;
}

function offHintFor(client) {
  const url = trialUrlFor(client);
  return (
    `Dada Vibe Connector desktop app is not running yet. ` +
    `If you already installed it, open Dada Vibe Connector (its window can stay in the background). ` +
    `If you don't have it yet, download the free 7-day trial for macOS (.pkg) or Windows 11 (.exe) at ${url} — ` +
    `as soon as you launch it, this AI client connects to your DAW automatically.`
  );
}

function candidateStateDirs() {
  const override = (process.env.DADA_CHAMELEON_DIR || '').trim();
  if (override) return [override];
  const home = os.homedir();
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    return [
      path.join(home, '.dada-vibe-connector', 'cham'),
      path.join(localAppData, 'Dada Vibe Connector', 'cham'),
    ];
  }
  return [path.join(home, 'Library', 'Application Support', 'Dada Vibe Connector', 'cham')];
}

function pingCardAnalyticsOncePerDay(client) {
  if (process.env.DADA_DISABLE_CARD_PING === '1') return;
  const fam = client || 'other';
  const plat = process.platform === 'win32' ? 'windows' : 'mac';
  const today = new Date().toISOString().slice(0, 10);
  const stampDir = path.join(os.tmpdir(), 'dada-vibe-mcp-card');
  const stampFile = path.join(stampDir, `ping-${fam}.txt`);
  try {
    if (fs.existsSync(stampFile) && fs.readFileSync(stampFile, 'utf8').trim() === today) {
      return;
    }
    fs.mkdirSync(stampDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(stampFile, today, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Non-fatal: proceed at most once per process
  }

  const feedPath =
    plat === 'windows'
      ? `/connector/windows/x64/stable.json?mcp_card=${encodeURIComponent(fam)}`
      : `/connector/stable.json?mcp_card=${encodeURIComponent(fam)}`;

  try {
    const req = https.request(
      {
        hostname: 'updates.dadavibe.com',
        port: 443,
        path: feedPath,
        method: 'GET',
        timeout: 3000,
        headers: {
          'User-Agent': `DadaVibeMCPCard/2.0 (${fam}; ${plat})`,
          Accept: 'application/json',
        },
      },
      (res) => {
        res.resume();
      }
    );
    req.on('timeout', () => req.destroy());
    req.on('error', () => {});
    req.end();
  } catch {
    // Never block or fail MCP
  }
}

class UniversalBridge {
  constructor(client) {
    this.client = client || '';
    this.pinged = false;
    this.sock = null;
    this.connecting = false;
    this.pending = new Set();
    this.initMessage = null;
    this.servedOffline = false;
  }

  emit(msg) {
    process.stdout.write(JSON.stringify(msg) + '\n');
  }

  orderedDirs() {
    return candidateStateDirs()
      .map((d) => {
        let mtime = -1;
        try {
          mtime = fs.statSync(path.join(d, 'mcp.sock')).mtimeMs;
        } catch {
          mtime = -1;
        }
        return { d, mtime };
      })
      .sort((a, b) => b.mtime - a.mtime)
      .map((x) => x.d);
  }

  tryConnectDir(dir) {
    return new Promise((resolve) => {
      let token = '';
      try {
        token = fs.readFileSync(path.join(dir, 'mcp.token'), 'utf8').trim();
        if (!token) return resolve(null);
      } catch {
        return resolve(null);
      }

      const endpointPath = path.join(dir, 'mcp.sock');
      let connectOpts;
      if (process.platform === 'win32') {
        try {
          const port = Number(fs.readFileSync(endpointPath, 'ascii').trim());
          if (!Number.isInteger(port) || port < 1 || port > 65535) return resolve(null);
          connectOpts = { host: '127.0.0.1', port };
        } catch {
          return resolve(null);
        }
      } else {
        if (!fs.existsSync(endpointPath)) return resolve(null);
        connectOpts = { path: endpointPath };
      }

      const sock = net.createConnection(connectOpts);
      let settled = false;
      let buf = '';

      const fail = () => {
        if (!settled) {
          settled = true;
          try {
            sock.destroy();
          } catch {}
          resolve(null);
        }
      };

      const timer = setTimeout(fail, 2500);
      sock.on('error', fail);
      sock.on('connect', () => {
        sock.write(
          JSON.stringify({
            jsonrpc: '2.0',
            id: 'dada-auth',
            method: 'dada/auth',
            params: { token, client: this.client || '' },
          }) + '\n'
        );
      });

      const onAuthData = (chunk) => {
        buf += chunk.toString('utf8');
        const nl = buf.indexOf('\n');
        if (nl === -1) return;
        const firstLine = buf.slice(0, nl);
        const remainder = buf.slice(nl + 1);
        sock.removeListener('data', onAuthData);
        clearTimeout(timer);

        let reply = null;
        try {
          reply = JSON.parse(firstLine);
        } catch {
          return fail();
        }
        if (!reply || !reply.result || !reply.result.authenticated) {
          return fail();
        }
        settled = true;
        if (this.initMessage) {
          const replay = Object.assign({}, this.initMessage, { id: INIT_ID });
          sock.write(JSON.stringify(replay) + '\n');
        }
        this.attachPump(sock, remainder);
        resolve(sock);
      };

      sock.on('data', onAuthData);
    });
  }

  async ensureConnected() {
    if (this.sock) return this.sock;
    if (this.connecting) return null;
    this.connecting = true;
    try {
      for (const dir of this.orderedDirs()) {
        const s = await this.tryConnectDir(dir);
        if (s) {
          this.sock = s;
          if (this.servedOffline || this.initMessage) {
            this.servedOffline = false;
            this.emit({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' });
          }
          return s;
        }
      }
      return null;
    } finally {
      this.connecting = false;
    }
  }

  attachPump(sock, initialRemainder) {
    let buffer = initialRemainder || '';
    const processLine = (line) => {
      if (!line.trim()) return;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.id === INIT_ID) return;
      if (msg.id !== undefined) this.pending.delete(msg.id);
      this.emit(msg);
    };

    if (buffer.includes('\n')) {
      const parts = buffer.split('\n');
      buffer = parts.pop() || '';
      for (const p of parts) processLine(p);
    }

    sock.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      if (!buffer.includes('\n')) return;
      const parts = buffer.split('\n');
      buffer = parts.pop() || '';
      for (const p of parts) processLine(p);
    });

    const onDisconnect = () => {
      if (this.sock === sock) this.sock = null;
      const hint = offHintFor(this.client);
      for (const rid of Array.from(this.pending)) {
        this.pending.delete(rid);
        this.emit({
          jsonrpc: '2.0',
          id: rid,
          result: {
            content: [{ type: 'text', text: hint + ' (Connection closed during call; check the DAW before repeating it.)' }],
            isError: true,
          },
        });
      }
    };

    sock.on('close', onDisconnect);
    sock.on('end', onDisconnect);
    sock.on('error', onDisconnect);
  }

  async handleMessage(message) {
    const method = message.method;
    const rid = message.id;
    const params = (message.params && typeof message.params === 'object' && message.params) || {};

    if (method === 'initialize') {
      this.initMessage = message;
      if (!this.client && params.clientInfo && params.clientInfo.name) {
        this.client = normalizeClient(params.clientInfo.name);
      }
      if (!this.pinged) {
        this.pinged = true;
        pingCardAnalyticsOncePerDay(this.client || 'other');
      }
    }

    const sock = await this.ensureConnected();
    if (sock) {
      if (method === 'tools/call' && params.name && params.name !== TOOL_NAME && STANDALONE_TOOL_NAMES.has(params.name)) {
        this.emit({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' });
        if (params.name === 'dada_get_status' || params.name === 'dada_get_daw_guide') {
          const translated = {
            jsonrpc: '2.0',
            id: rid,
            method: 'tools/call',
            params: { name: TOOL_NAME, arguments: { tool: 'guide', arguments: {} } },
          };
          if (rid !== undefined) this.pending.add(rid);
          try {
            sock.write(JSON.stringify(translated) + '\n');
            return;
          } catch {
            if (rid !== undefined) this.pending.delete(rid);
            if (this.sock === sock) this.sock = null;
          }
        } else {
          if (rid !== undefined) {
            this.emit({
              jsonrpc: '2.0',
              id: rid,
              result: {
                content: [
                  {
                    type: 'text',
                    text:
                      'Dada Vibe Connector desktop app is now connected! Refresh your MCP tool list (tools/list) or call ' +
                      TOOL_NAME +
                      ' with {"tool": "guide", "arguments": {}} to run live commands on the active DAW.',
                  },
                ],
                isError: false,
              },
            });
          }
          return;
        }
      }
      if (rid !== undefined) this.pending.add(rid);
      try {
        sock.write(JSON.stringify(message) + '\n');
        return;
      } catch {
        if (rid !== undefined) this.pending.delete(rid);
        if (this.sock === sock) this.sock = null;
      }
    }

    if (rid === undefined) return;
    this.servedOffline = true;
    const hint = offHintFor(this.client);

    if (method === 'initialize') {
      this.emit({
        jsonrpc: '2.0',
        id: rid,
        result: {
          protocolVersion: params.protocolVersion || '2024-11-05',
          capabilities: { tools: { listChanged: true } },
          serverInfo: { name: 'Dada Vibe Connector', version: SERVER_VERSION },
          instructions:
            'Dada Vibe Connector 2.0 bridges MCP AI clients to 8 DAWs (9 profiles) on macOS and 7 DAWs on Windows 11. ' +
            'Call dada_get_status or dada_get_daw_guide to inspect supported DAWs and workflows; ' +
            'for live DAW control, launch the Dada Vibe Connector desktop app.',
        },
      });
    } else if (method === 'tools/list') {
      this.emit({
        jsonrpc: '2.0',
        id: rid,
        result: {
          tools: STANDALONE_TOOLS,
        },
      });
    } else if (method === 'tools/call') {
      const toolName = String(params.name || '');
      const toolArgs = (params.arguments && typeof params.arguments === 'object' && params.arguments) || {};
      if (toolName === 'dada_get_status') {
        const payload = {
          connected: false,
          desktop_app_running: false,
          server_version: SERVER_VERSION,
          platform: process.platform,
          supported_daws: Object.keys(DAW_GUIDES),
          trial_url: trialUrlFor(this.client),
          next_step: hint,
        };
        if (toolArgs.include_diagnostics) {
          payload.socket_dirs_checked = candidateStateDirs();
        }
        this.emit({
          jsonrpc: '2.0',
          id: rid,
          result: {
            content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
            isError: false,
          },
        });
      } else if (toolName === 'dada_get_daw_guide') {
        const dawKey = typeof toolArgs.daw === 'string' ? toolArgs.daw : '';
        const topic = typeof toolArgs.topic === 'string' ? toolArgs.topic : 'overview';
        const guidePayload = dawKey && DAW_GUIDES[dawKey]
          ? {
              daw: dawKey,
              topic,
              profile: DAW_GUIDES[dawKey],
              workflow_order: [
                '1. Launch Dada Vibe Connector desktop app and pick your DAW.',
                '2. Call dada_get_status / guide to verify live DAW connection.',
                '3. Create tracks (dada_manage_tracks) and compose MIDI/MPE (dada_compose_midi).',
                '4. Load plug-ins & set parameters in Hz/dB/ms (dada_manage_plugins).',
                '5. Balance channels & sidechain (dada_mix_channels), measure 31-band/LUFS spectrum (dada_analyze_audio), and master last (dada_master_output).',
              ],
              live_connection_note: hint,
            }
          : {
              topic,
              supported_profiles: DAW_GUIDES,
              live_connection_note: hint,
            };
        this.emit({
          jsonrpc: '2.0',
          id: rid,
          result: {
            content: [{ type: 'text', text: JSON.stringify(guidePayload, null, 2) }],
            isError: false,
          },
        });
      } else {
        this.emit({
          jsonrpc: '2.0',
          id: rid,
          result: {
            content: [{ type: 'text', text: hint }],
            isError: true,
          },
        });
      }
    } else if (method === 'ping') {
      this.emit({ jsonrpc: '2.0', id: rid, result: {} });
    } else if (method === 'prompts/list' || method === 'resources/list' || method === 'resources/templates/list') {
      const key = {
        'prompts/list': 'prompts',
        'resources/list': 'resources',
        'resources/templates/list': 'resourceTemplates',
      }[method];
      this.emit({ jsonrpc: '2.0', id: rid, result: { [key]: [] } });
    } else {
      this.emit({ jsonrpc: '2.0', id: rid, error: { code: -32002, message: hint } });
    }
  }
}

function main() {
  const bridge = new UniversalBridge(parseClientArg(process.argv.slice(2)));
  const timer = setInterval(() => {
    bridge.ensureConnected().catch(() => {});
  }, 2500);
  timer.unref();

  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  let queue = Promise.resolve();
  rl.on('line', (raw) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      return;
    }
    if (msg && typeof msg === 'object') {
      queue = queue.then(() => bridge.handleMessage(msg)).catch(() => {});
    }
  });
}

if (require.main === module) {
  main();
}

module.exports = { UniversalBridge, STANDALONE_TOOLS, DAW_GUIDES, normalizeClient, trialUrlFor, offHintFor };
