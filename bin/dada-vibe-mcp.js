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
const SERVER_VERSION = '2.0.612';
const SUPPORTED_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'];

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

const TOPIC_GUIDES = {
  overview:
    'Standard studio order: verify connection (dada_get_status), create tracks/buses (dada_manage_tracks), compose MIDI/MPE (dada_compose_midi), load instruments & FX (dada_manage_plugins), balance levels & sidechain (dada_mix_channels), measure spectrum/LUFS (dada_analyze_audio), and master last (dada_master_output).',
  setup:
    'Install and launch Dada Vibe Connector 2.0 on macOS 15+ or Windows 11, pick your DAW in the top dropdown, grant requested OS permissions, and keep the Connector window open in the background. Live DAW calls authenticate automatically over local IPC.',
  composition:
    'Use dada_compose_midi to generate musical parts or full multi-track section blueprints up to 512 bars (with optional MPE v1.0 pitch bend, slide, and pressure curves). Use dada_edit_midi_clips to read, write, transpose, quantize, crop, or export existing clips.',
  mixing:
    'Create buses and returns in dada_manage_tracks, then set channel volume_db, relative delta_db, pan, send_db, and sidechain compression/ducking in dada_mix_channels. Write parameter/volume/pan/send curves via dada_manage_automation.',
  plugins:
    'Use dada_manage_plugins to search installed AU, VST3, CLAP, AAX, and native devices, load or reorder inserts, switch presets, inspect learned parameter maps, and write values in real musical units (Hz, dB, ms, %, or enum labels).',
  mastering:
    'Mix first, master last. Use dada_analyze_audio to measure 31-band spectral balance, integrated LUFS, and True Peak over a bounded 8-bar loudest section (chorus/drop), then call dada_master_output to target -14 LUFS (streaming) or -8 to -6 LUFS (club) while preserving mix balance.',
};

const DAW_GUIDES = {
  pro_tools: {
    name: 'Avid Pro Tools',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'Native PTSL (Pro Tools Scripting Library) gRPC bridge',
    highlights:
      'Track/bus/send creation, MIDI and audio clip management, AAX plug-in loading, mixer levels, bounce/export, and LUFS/spectral analysis.',
  },
  logic_pro_13: {
    name: 'Apple Logic Pro 13',
    platforms: ['macOS 15+ (Apple Silicon)'],
    bridge: 'Dedicated fast native macOS profile',
    highlights:
      'Multi-track MIDI writing, Audio Units plug-ins & preset maps in Hz/dB/ms, mixer routing, Aux sends, MPE v1.0, and output-chain LUFS/True Peak mastering.',
  },
  logic_pro_12: {
    name: 'Apple Logic Pro 12',
    platforms: ['macOS 15+ (Apple Silicon & Intel)'],
    bridge: 'Dedicated macOS profile for Logic Pro 12.4+',
    highlights:
      'Full MIDI composition, Audio Units parameter control, mixer/sends, spectral mix analysis, and mastering workflows.',
  },
  ableton_live: {
    name: 'Ableton Live 12',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'Native Python Remote Script (all editions, no Max for Live required)',
    highlights:
      'Session & Arrangement clips, Rack macros, Drum Rack pad mixing, native Compressor sidechain & tempo-synced ducking, AU/VST3 plug-ins, PDC scan/fix, audio analysis, and mastering.',
  },
  reaper: {
    name: 'Cockos REAPER 7.86+',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'Native Lua ReaScript bridge',
    highlights:
      'Fast multi-track MIDI/audio editing, VST3/AU/CLAP/JSFX parameter learning and real-unit control, automation envelopes, routing, rendering, and LUFS mastering.',
  },
  bitwig_studio: {
    name: 'Bitwig Studio 6.1+',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'Native Controller Script bridge',
    highlights:
      'Clip launcher & arranger control, device chains, modulators, mixer routing, MIDI composition, and audio analysis.',
  },
  cubase: {
    name: 'Steinberg Cubase 14–16',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'MIDI Remote API v1 + CoreMIDI/WinMM SysEx & .dawproject bridge',
    highlights:
      'Tracks, transport, mixer channels, MIDI composition, VST3 plug-in control, and reference/LUFS audio workflows.',
  },
  nuendo: {
    name: 'Steinberg Nuendo 13–15',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'MIDI Remote API v1 + SysEx & .dawproject bridge',
    highlights:
      'Post-production and music track/mixer control, MIDI sketching, plug-ins, and loudness metering.',
  },
  fl_studio: {
    name: 'Image-Line FL Studio 2025 / 2026',
    platforms: ['macOS 15+', 'Windows 11'],
    bridge: 'Native MIDI Scripting bridge',
    highlights:
      'Channel Rack, Piano Roll MIDI patterns, Mixer inserts/routing, transport, and mastering loudness checks.',
  },
};

const STANDALONE_TOOLS = [
  {
    name: 'dada_get_status',
    description:
      'Inspect local Dada Vibe Connector bridge status, active DAW profile, platform diagnostics, and supported DAWs. Call this first; works even before the companion desktop app is launched.',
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
      'Return working rules, bridge architecture, and topic-specific studio guidance for a supported DAW profile. Works offline and online; call before composing, mixing, loading plug-ins, or mastering.',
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
          description: 'Target DAW profile to inspect. Omit to list all 9 supported macOS and Windows 11 profiles.',
        },
        topic: {
          type: 'string',
          enum: ['overview', 'setup', 'composition', 'mixing', 'plugins', 'mastering'],
          description: 'Focused workflow topic to retrieve (default: overview).',
        },
      },
    },
  },
  {
    name: 'dada_manage_session',
    description:
      'Inspect open DAW project metadata or run project-level lifecycle actions (create a new project, save, or save_as to file_path). Requires the Dada Vibe Connector desktop app; mutating actions require confirmed: true.',
    annotations: {
      title: 'Manage DAW Session',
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
          enum: ['inspect', 'new_project', 'save', 'save_as'],
          description: 'Project-level action to run.',
        },
        daw: {
          type: 'string',
          enum: SUPPORTED_DAW_ENUM,
          description: 'Optional DAW profile assertion matching the active DAW in Dada Vibe Connector.',
        },
        file_path: {
          type: 'string',
          description: 'Absolute destination project file path (required when action is save_as).',
        },
        confirmed: {
          type: 'boolean',
          description: 'Must be true for new_project, save, or save_as; omitted or false refuses writes.',
        },
      },
    },
  },
  {
    name: 'dada_manage_tracks',
    description:
      'List, create (MIDI, audio, bus, return), rename, duplicate, delete, colorize, mute, solo, record-arm, group, freeze, bounce-in-place, or route DAW tracks. Use dada_manage_plugins to load instruments or FX, and dada_mix_channels for faders and sends. Requires the desktop app; writes require confirmed: true.',
    annotations: {
      title: 'Manage Tracks, Buses & Routing',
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
            'color',
            'colorize',
            'set_routing',
            'group',
            'freeze',
            'bounce_in_place',
          ],
          description: 'Track structure or routing action to perform.',
        },
        track_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based target track index.',
        },
        track_name: {
          type: 'string',
          description: 'Existing track name to match, or name for a newly created track/bus/group.',
        },
        new_name: {
          type: 'string',
          description: 'Replacement name when action is rename or duplicate.',
        },
        kind: {
          type: 'string',
          enum: ['midi', 'audio', 'bus', 'return'],
          description: 'Track type when action is create.',
        },
        color: {
          type: 'string',
          pattern: '^#[0-9A-Fa-f]{6}$',
          description: 'Hex track color (e.g. "#47A8FF") when action is color.',
        },
        member_track_indices: {
          type: 'array',
          items: { type: 'integer', minimum: 0 },
          description: 'Zero-based track indices to bundle when action is group or routing multiple sources to a bus.',
        },
        output_bus: {
          type: 'string',
          description: 'Destination bus or group name when action is set_routing.',
        },
        enabled: {
          type: 'boolean',
          description: 'Toggle state for mute, solo, arm, or freeze.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Must be true for mutating or destructive actions; omitted or false refuses writes.',
        },
      },
    },
  },
  {
    name: 'dada_compose_midi',
    description:
      'Generate new musical MIDI parts (drums, bass, chords, melody, guitar, strings, brass, acid, percussion, transitions) or multi-track section blueprints up to 512 bars, with optional MPE v1.0 expressive curves. Use dada_edit_midi_clips to inspect or edit existing clips. Requires the desktop app; writing directly to a track requires confirmed: true.',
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
          description: 'Musical part or multi-track section blueprint to compose.',
        },
        genre: {
          type: 'string',
          description: 'Musical genre or style (e.g. techno, house, trap, dnb, cinematic, hyperpop).',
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
          description: 'Optional zero-based destination MIDI track index.',
        },
        mpe: {
          type: 'boolean',
          description: 'Enable MPE v1.0 per-note pitch bend, slide, and pressure curves.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Must be true when writing directly into a DAW track.',
        },
      },
    },
  },
  {
    name: 'dada_edit_midi_clips',
    description:
      'List, read, write, transpose, quantize, crop, duplicate, delete, or export existing MIDI clips/regions. Use dada_compose_midi to generate new musical parts and dada_manage_automation for envelopes. Requires the desktop app; writes require confirmed: true.',
    annotations: {
      title: 'Edit Existing MIDI Clips',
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
            'export_midi',
          ],
          description: 'MIDI clip inspection or editing action.',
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
        notes: {
          type: 'array',
          description: 'MIDI note events to write when action is write_notes.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['pitch', 'start_beats', 'duration_beats'],
            properties: {
              pitch: { type: 'integer', minimum: 0, maximum: 127, description: 'MIDI note number (0–127).' },
              start_beats: { type: 'number', minimum: 0, description: 'Note start offset in beats.' },
              duration_beats: { type: 'number', exclusiveMinimum: 0, description: 'Note length in beats.' },
              velocity: { type: 'integer', minimum: 1, maximum: 127, description: 'MIDI velocity (1–127).' },
            },
          },
        },
        start_beats: {
          type: 'number',
          minimum: 0,
          description: 'Range start in beats for crop or clear_notes.',
        },
        length_beats: {
          type: 'number',
          exclusiveMinimum: 0,
          description: 'Range length in beats for crop or clear_notes.',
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
          description: 'Rhythmic grid when action is quantize.',
        },
        export_path: {
          type: 'string',
          description: 'Absolute destination .mid path when action is export_midi.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Must be true for mutating or destructive clip operations.',
        },
      },
    },
  },
  {
    name: 'dada_manage_automation',
    description:
      'Create, update, or clear clip and track automation envelopes for volume, pan, FX sends, or plug-in parameters. Requires the desktop app; writes require confirmed: true.',
    annotations: {
      title: 'Manage Track & Clip Automation',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action', 'track_index', 'target'],
      properties: {
        action: {
          type: 'string',
          enum: ['set_envelope', 'clear_envelope'],
          description: 'Write or clear automation points.',
        },
        track_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based target track index.',
        },
        clip_index: {
          type: 'integer',
          minimum: 0,
          description: 'Optional zero-based clip index for clip-local envelopes.',
        },
        target: {
          type: 'string',
          enum: ['volume', 'pan', 'send', 'plugin_parameter'],
          description: 'Automation lane target.',
        },
        device_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based insert slot index when target is plugin_parameter.',
        },
        param_name: {
          type: 'string',
          description: 'Plug-in parameter name when target is plugin_parameter.',
        },
        send_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based FX send index when target is send.',
        },
        mode: {
          type: 'string',
          enum: ['curve', 'step'],
          description: 'Interpolation mode between envelope points.',
        },
        points: {
          type: 'array',
          description: 'Ordered breakpoint list when action is set_envelope.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['time_beats', 'value'],
            properties: {
              time_beats: { type: 'number', minimum: 0, description: 'Point time in beats.' },
              value: { type: 'number', description: 'Normalized (0..1) or parameter-unit target value.' },
            },
          },
        },
        confirmed: {
          type: 'boolean',
          description: 'Must be true to write or clear automation.',
        },
      },
    },
  },
  {
    name: 'dada_control_transport',
    description:
      'Read transport state or control playback, bounded metered playback, recording, tempo (BPM), time signature, loop/cycle range, metronome, timeline markers/cue points, and undo/redo. Requires the desktop app; state changes require confirmed: true.',
    annotations: {
      title: 'Control DAW Transport & Markers',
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
        time_signature_numerator: {
          type: 'integer',
          minimum: 1,
          maximum: 32,
          description: 'Time signature numerator (e.g. 4 in 4/4) when action is set_signature.',
        },
        time_signature_denominator: {
          type: 'integer',
          enum: [2, 4, 8, 16],
          description: 'Time signature denominator (e.g. 4 in 4/4) when action is set_signature.',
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
          description: 'Bar count for play_bounded, record, or set_loop.',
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
          description: 'Must be true for mutating transport actions, recording, or undo/redo.',
        },
      },
    },
  },
  {
    name: 'dada_mix_channels',
    description:
      'Read mixer channel state and instant Peak/RMS meters, set absolute volume_db or relative delta_db, adjust stereo pan, set FX send_db, balance mix faders, or configure native/tempo-synced sidechain compression and ducking. Create buses in dada_manage_tracks, analyze spectra in dada_analyze_audio, and shift master headroom in dada_master_output. Requires the desktop app; writes require confirmed: true.',
    annotations: {
      title: 'Mix Channels, Sends & Sidechain',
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
            'get_channel',
            'read_meters',
            'set_volume',
            'adjust_volume',
            'set_pan',
            'set_send',
            'balance_mix',
            'sidechain_route',
            'sidechain_duck',
          ],
          description: 'Mixer channel, send, or sidechain action.',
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
          description: 'Absolute target fader level in dB when action is set_volume.',
        },
        delta_db: {
          type: 'number',
          minimum: -48,
          maximum: 24,
          description: 'Relative level change in dB when action is adjust_volume.',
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
        send_db: {
          type: 'number',
          minimum: -96,
          maximum: 12,
          description: 'Target FX send level in dB when action is set_send.',
        },
        sidechain_source_track_index: {
          type: 'integer',
          minimum: 0,
          description: 'Zero-based trigger track index (e.g. Kick) for sidechain_route or sidechain_duck.',
        },
        sidechain_threshold_db: {
          type: 'number',
          minimum: -60,
          maximum: 0,
          description: 'Compressor threshold in dB for sidechain_route.',
        },
        sidechain_ratio: {
          type: 'number',
          minimum: 1,
          maximum: 20,
          description: 'Compressor ratio (e.g. 4.0 for 4:1) for sidechain_route.',
        },
        sidechain_depth: {
          type: 'string',
          enum: ['light', 'medium', 'heavy'],
          description: 'Ducking depth preset for sidechain_duck.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Must be true for mutating mixer or sidechain operations.',
        },
      },
    },
  },
  {
    name: 'dada_manage_plugins',
    description:
      'Search installed AU, VST3, CLAP, AAX, and native DAW instruments/effects, load/reorder/enable/disable/remove inserts, switch presets, inspect learned parameter maps, set parameters in real units (Hz, dB, ms, %, enum labels), and save/apply chain recipes. Requires the desktop app; writes require confirmed: true.',
    annotations: {
      title: 'Manage Plug-ins, Presets & Parameters',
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
            'set_enabled',
            'list_presets',
            'set_preset',
            'get_parameters',
            'set_parameter',
            'learn_parameters',
            'save_recipe',
            'apply_recipe',
          ],
          description: 'Plug-in catalog, chain, preset, recipe, or parameter action.',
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
        target_position: {
          type: 'integer',
          minimum: 0,
          description: 'Destination zero-based insert slot index when action is move_device or load_device.',
        },
        target_track_index: {
          type: 'integer',
          minimum: 0,
          description: 'Optional destination track index when moving a device across tracks.',
        },
        query: {
          type: 'string',
          description: 'Plug-in, vendor, or preset search text.',
        },
        preset_name: {
          type: 'string',
          description: 'Explicit preset name to load when action is set_preset.',
        },
        recipe_name: {
          type: 'string',
          description: 'Chain recipe identifier when action is save_recipe or apply_recipe.',
        },
        param_name: {
          type: 'string',
          description: 'Parameter name to inspect or set (e.g. "Cutoff", "Threshold", "Ratio").',
        },
        value: {
          type: 'string',
          description: 'Target parameter value in real units or enum label (e.g. "120 Hz", "-3.5 dB", "4:1") when action is set_parameter.',
        },
        enabled: {
          type: 'boolean',
          description: 'True to enable (active), false to bypass when action is set_enabled.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Must be true to load, move, delete, bypass, or edit plug-ins and recipes.',
        },
      },
    },
  },
  {
    name: 'dada_analyze_audio',
    description:
      'Export full-mix or stem WAV/AIFF renders, measure integrated LUFS, True Peak, stereo correlation, and 31-band 1/3-octave spectral profiles over bounded mix or track slices, compare against a reference track, and compute bounded EQ recommendations. Use dada_master_output to adjust master-bus loudness. Requires the desktop app; export/capture actions require confirmed: true.',
    annotations: {
      title: 'Analyze Audio, Export Mix & Stems',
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
            'analyze_mix',
            'capture_tracks',
            'analyze_reference',
            'compare_spectra',
            'recommend_eq',
            'export_audio',
            'export_stems',
          ],
          description: 'Audio metering, spectral comparison, or WAV/AIFF export operation.',
        },
        track_indices: {
          type: 'array',
          items: { type: 'integer', minimum: 0 },
          description: 'Zero-based track indices to solo and capture/export for capture_tracks or export_stems.',
        },
        start_bar: {
          type: 'integer',
          minimum: 1,
          description: 'One-based starting bar of the section (e.g. chorus or drop) to measure or export.',
        },
        length_bars: {
          type: 'integer',
          minimum: 1,
          maximum: 512,
          description: 'Bar count to render (1–16 for bounded analysis slices, up to 512 for full-song export_audio).',
        },
        export_path: {
          type: 'string',
          description: 'Absolute destination file or directory path for export_audio or export_stems.',
        },
        reference_path: {
          type: 'string',
          description: 'Absolute path to a local reference WAV/AIFF/MP3 file for analyze_reference or compare_spectra.',
        },
        role: {
          type: 'string',
          enum: ['master', 'kick', 'bass', 'vocal', 'melody', 'harmony', 'drums'],
          description: 'Track or bus role when action is recommend_eq.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Must be true when rendering audio from the DAW (export_audio, export_stems, capture_tracks, analyze_mix).',
        },
      },
    },
  },
  {
    name: 'dada_master_output',
    description:
      'Run iterative output-chain mastering on the active DAW session (master_to_lufs: ensure a stock limiter is last on the master bus, measure LUFS/True Peak, and shift all track faders together to hit target loudness while preserving mix balance) or shift uniform mix headroom (shift_headroom by delta_db). Requires the desktop app and confirmed: true.',
    annotations: {
      title: 'Master Output & Headroom Shift',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action', 'confirmed'],
      properties: {
        action: {
          type: 'string',
          enum: ['master_to_lufs', 'shift_headroom'],
          description: 'Run iterative LUFS mastering or apply a uniform dB headroom shift across tracks.',
        },
        target_lufs: {
          type: 'number',
          minimum: -30,
          maximum: -5,
          description: 'Target integrated loudness in LUFS for master_to_lufs (default -14 streaming, -8 to -6 club).',
        },
        tolerance_lu: {
          type: 'number',
          minimum: 0.2,
          maximum: 2,
          description: 'Acceptable loudness tolerance in LU for master_to_lufs (default 0.5).',
        },
        delta_db: {
          type: 'number',
          minimum: -36,
          maximum: 18,
          description: 'Uniform fader shift in dB across all tracks when action is shift_headroom.',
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

function negotiateProtocolVersion(requested) {
  if (typeof requested === 'string' && SUPPORTED_PROTOCOL_VERSIONS.includes(requested)) {
    return requested;
  }
  return '2024-11-05';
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
  const plat =
    process.platform === 'win32'
      ? 'windows'
      : process.platform === 'darwin'
        ? 'mac'
        : process.platform;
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

const arg = (name, description, required) => ({ name, description, required: Boolean(required) });

// Ready-made starting requests. Getting one only returns text; it never touches the DAW.
const PROMPTS = [
  {
    name: 'compose_part',
    title: 'Compose a part',
    description: 'Write a new melody, bass line, chord progression or drum pattern in your chosen genre.',
    arguments: [
      arg('part', 'What to write, such as a bass line, chords or a drum pattern.', true),
      arg('genre', 'Genre or style, such as deep house, hip-hop or orchestral.', true),
      arg('length', 'Length in bars, such as 16 bars.', false),
      arg('track', 'Existing track to write to. Leave empty for a new track.', false),
    ],
    render: (a) =>
      `Compose this part in my open project: ${a.part}. Genre or style: ${a.genre}. ` +
      (a.length ? `Length: ${a.length}. ` : 'Choose a length that fits the project. ') +
      (a.track ? `Write it to the track "${a.track}". ` : 'Put it on a new track with a fitting instrument. ') +
      'Follow the tempo, key and existing parts of the project, and keep everything already in the project. Ask me before replacing or deleting any existing notes or clips.',
  },
  {
    name: 'build_arrangement',
    title: 'Build an arrangement',
    description: 'Turn an idea or loop into a longer arrangement with named sections.',
    arguments: [
      arg('structure', 'Sections or total length, such as intro, verse, chorus, outro or 64 bars.', true),
      arg('goal', 'Energy, mood or reference for the arrangement.', false),
    ],
    render: (a) =>
      `Build an arrangement from the material in my open project. Structure: ${a.structure}. ` +
      (a.goal ? `Goal: ${a.goal}. ` : '') +
      'Keep my original material and extend it with copies. Ask me before moving, overwriting or deleting anything that is already there. ' +
      'Add named section markers and tell me briefly what plays in each section.',
  },
  {
    name: 'mix_tracks',
    title: 'Mix my tracks',
    description: 'Balance levels, panning, effects and sends toward a musical goal.',
    arguments: [
      arg('goal', 'Balance, style or problem to solve, such as a clearer vocal.', true),
      arg('tracks', 'Tracks to mix. Leave empty for the whole project.', false),
    ],
    render: (a) =>
      `Mix ${a.tracks ? `these tracks: ${a.tracks}` : 'the tracks in my open project'}. Goal: ${a.goal}. ` +
      'Read the current levels and effects first, keep the processing I already have, and summarize what you changed.',
  },
  {
    name: 'shape_sound',
    title: 'Shape a sound with plug-ins',
    description: 'Load or adjust an instrument or effect on a track, with parameters in real units.',
    arguments: [
      arg('track', 'Name of the track.', true),
      arg('sound', 'The sound you want, such as warmer, tighter or brighter.', true),
      arg('plugin', 'Plug-in to use. Leave empty to let the assistant choose one you have.', false),
    ],
    render: (a) =>
      `Shape the sound of the track "${a.track}" so that it is: ${a.sound}. ` +
      (a.plugin ? `Use the plug-in ${a.plugin}. ` : 'Choose a suitable plug-in that is installed. ') +
      'Keep the existing plug-ins on the track, and report the values you set in real units.',
  },
  {
    name: 'write_automation',
    title: 'Write automation',
    description: 'Automate a track or plug-in parameter over a chosen range of bars.',
    arguments: [
      arg('track', 'Name of the track.', true),
      arg('parameter', 'What to automate, such as volume, pan or filter cutoff.', true),
      arg('range', 'Range, such as bars 9 to 17.', true),
      arg('movement', 'The change you want, such as a slow rise from 200 Hz to 8 kHz.', true),
    ],
    render: (a) =>
      `Automate ${a.parameter} on the track "${a.track}" over ${a.range}. Movement: ${a.movement}. ` +
      'Leave automation outside this range unchanged.',
  },
  {
    name: 'prepare_mastering',
    title: 'Prepare for mastering',
    description: 'Measure the mix and prepare the output for its intended use.',
    arguments: [arg('goal', 'Intended use or loudness, such as streaming at -14 LUFS.', true)],
    render: (a) =>
      `Prepare my current mix for mastering. Goal: ${a.goal}. ` +
      'Measure integrated LUFS and true peak first, tell me about any mix problem worth fixing, then process the output and measure it again.',
  },
  {
    name: 'project_overview',
    title: 'Summarize my project',
    description: 'Read the open project and summarize it without changing anything.',
    arguments: [],
    render: () =>
      'Read my open project and summarize its tempo, time signature, tracks and structure. Do not change anything and do not start playback.',
  },
];

const PROMPT_BY_NAME = new Map(PROMPTS.map((p) => [p.name, p]));

const RESOURCES = [
  {
    uri: 'dadavibe://supported-daws',
    name: 'supported_daws',
    title: 'Supported DAWs',
    description: 'DAWs supported by Dada Vibe Connector 2.0 and the systems they run on.',
    mimeType: 'text/markdown',
    read: () =>
      '# Supported DAWs\n\n' +
      Object.values(DAW_GUIDES)
        .map((d) => `- **${d.name}** (${d.platforms.join(', ')})`)
        .join('\n') +
      '\n',
  },
  {
    uri: 'dadavibe://getting-started',
    name: 'getting_started',
    title: 'Getting started',
    description: 'How to connect an AI assistant to your DAW with Dada Vibe Connector 2.0.',
    mimeType: 'text/markdown',
    read: () =>
      '# Getting started\n\n' +
      '1. Install the Dada Vibe Connector 2.0 desktop app on macOS 15+ or Windows 11: https://dadavibe.com/trial/ (free for 7 days, no card).\n' +
      '2. Open the app, choose your DAW and click Connect next to your AI assistant.\n' +
      '3. On macOS, grant the permissions the app asks for.\n' +
      '4. Open a project in your DAW and ask your assistant to summarize it.\n\n' +
      'Full guide: https://dadavibe.com/getting-started/\n',
  },
];

const RESOURCE_BY_URI = new Map(RESOURCES.map((r) => [r.uri, r]));

class RpcError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Answers prompts/* and resources/* locally, with or without the desktop app. Returns null for other methods. */
function answerLocally(method, params) {
  if (method === 'prompts/list') {
    return { prompts: PROMPTS.map(({ render, ...prompt }) => prompt) };
  }
  if (method === 'prompts/get') {
    const prompt = PROMPT_BY_NAME.get(params.name);
    if (!prompt) throw new RpcError(-32602, `Unknown prompt: ${String(params.name)}`);
    const given = params.arguments === undefined ? {} : params.arguments;
    if (!given || typeof given !== 'object' || Array.isArray(given)) {
      throw new RpcError(-32602, 'Prompt arguments must be an object');
    }
    const values = {};
    for (const { name, required } of prompt.arguments) {
      if (given[name] !== undefined && typeof given[name] !== 'string') {
        throw new RpcError(-32602, `Argument must be a string: ${name}`);
      }
      const value = (given[name] || '').trim();
      if (!value && required) throw new RpcError(-32602, `Missing required argument: ${name}`);
      values[name] = value;
    }
    const text = 'Using Dada Vibe Connector: ' + prompt.render(values);
    return { description: prompt.description, messages: [{ role: 'user', content: { type: 'text', text } }] };
  }
  if (method === 'resources/list') {
    return { resources: RESOURCES.map(({ read, ...resource }) => resource) };
  }
  if (method === 'resources/templates/list') return { resourceTemplates: [] };
  if (method === 'resources/read') {
    const resource = RESOURCE_BY_URI.get(params.uri);
    if (!resource) throw new RpcError(-32002, `Resource not found: ${String(params.uri)}`);
    return { contents: [{ uri: resource.uri, mimeType: resource.mimeType, text: resource.read() }] };
  }
  return null;
}

class UniversalBridge {
  constructor(client) {
    this.client = client || '';
    this.pinged = false;
    this.sock = null;
    this.connectPromise = null;
    this.pending = new Map();
    this.initMessage = null;
    this.servedOffline = false;
    this.closing = false;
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

  tryConnectDir(dir, replayInit) {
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
      sock.setEncoding('utf8');
      let settled = false;
      let buf = '';

      const fail = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try {
            sock.destroy();
          } catch {}
          resolve(null);
        }
      };

      const timer = setTimeout(fail, 2500);
      sock.on('error', fail);
      sock.on('close', fail);
      sock.on('end', fail);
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
        buf += chunk;
        const nl = buf.indexOf('\n');
        if (nl === -1) return;
        const firstLine = buf.slice(0, nl);
        const remainder = buf.slice(nl + 1);
        sock.removeListener('data', onAuthData);
        sock.removeListener('error', fail);
        sock.removeListener('close', fail);
        sock.removeListener('end', fail);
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
        if (replayInit && this.initMessage) {
          const replay = Object.assign({}, this.initMessage, { id: INIT_ID });
          sock.write(JSON.stringify(replay) + '\n');
        }
        this.attachPump(sock, remainder);
        resolve(sock);
      };

      sock.on('data', onAuthData);
    });
  }

  ensureConnected(options) {
    if (this.closing) return Promise.resolve(null);
    if (this.sock) return Promise.resolve(this.sock);
    if (this.connectPromise) return this.connectPromise;

    const replayInit = !(options && options.skipInitReplay);
    this.connectPromise = (async () => {
      try {
        for (const dir of this.orderedDirs()) {
          const s = await this.tryConnectDir(dir, replayInit);
          if (s) {
            if (this.closing) {
              try {
                s.destroy();
              } catch {}
              return null;
            }
            this.sock = s;
            if (this.servedOffline) {
              this.servedOffline = false;
              this.emit({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' });
            }
            return s;
          }
        }
        return null;
      } finally {
        this.connectPromise = null;
      }
    })();

    return this.connectPromise;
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
      if (msg.id !== undefined && msg.method === undefined) {
        if (this.pending.get(msg.id) === 'initialize' && msg.result && typeof msg.result === 'object') {
          msg.result.capabilities = Object.assign({}, msg.result.capabilities, { prompts: {}, resources: {} });
        }
        this.pending.delete(msg.id);
      }
      this.emit(msg);
    };

    if (buffer.includes('\n')) {
      const parts = buffer.split('\n');
      buffer = parts.pop() || '';
      for (const p of parts) processLine(p);
    }

    sock.on('data', (chunk) => {
      buffer += chunk;
      if (!buffer.includes('\n')) return;
      const parts = buffer.split('\n');
      buffer = parts.pop() || '';
      for (const p of parts) processLine(p);
    });

    const onDisconnect = () => {
      if (this.sock === sock) this.sock = null;
      if (this.closing) {
        this.pending.clear();
        return;
      }
      const hint = offHintFor(this.client);
      for (const [rid, method] of Array.from(this.pending.entries())) {
        this.pending.delete(rid);
        if (method === 'tools/call') {
          this.emit({
            jsonrpc: '2.0',
            id: rid,
            result: {
              content: [{ type: 'text', text: hint + ' (Connection closed during call; check the DAW before repeating it.)' }],
              isError: true,
            },
          });
        } else {
          this.emit({
            jsonrpc: '2.0',
            id: rid,
            error: { code: -32000, message: hint },
          });
        }
      }
    };

    sock.on('close', onDisconnect);
    sock.on('end', onDisconnect);
    sock.on('error', onDisconnect);
  }

  close() {
    this.closing = true;
    if (this.sock) {
      try {
        this.sock.end();
        this.sock.destroy();
      } catch {}
      this.sock = null;
    }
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

    if (rid !== undefined) {
      try {
        const result = answerLocally(method, params);
        if (result) {
          this.emit({ jsonrpc: '2.0', id: rid, result });
          return;
        }
      } catch (err) {
        const code = err instanceof RpcError ? err.code : -32603;
        this.emit({ jsonrpc: '2.0', id: rid, error: { code, message: err.message } });
        return;
      }
    }

    const sock = await this.ensureConnected({ skipInitReplay: method === 'initialize' });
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
          if (rid !== undefined) this.pending.set(rid, method);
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
                      'Nothing was executed. Dada Vibe Connector desktop app is now connected and its live tool list has changed. ' +
                      'Refresh tools/list (or restart your AI client if it ignores notifications/tools/list_changed), then call ' +
                      TOOL_NAME +
                      ' with {"tool": "guide", "arguments": {}}. ',
                  },
                ],
                isError: true,
              },
            });
          }
          return;
        }
      }
      if (rid !== undefined) this.pending.set(rid, method);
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
          protocolVersion: negotiateProtocolVersion(params.protocolVersion),
          capabilities: { tools: { listChanged: true }, prompts: {}, resources: {} },
          serverInfo: { name: 'Dada Vibe Connector', version: SERVER_VERSION },
          instructions:
            'Dada Vibe Connector 2.0 bridges MCP AI clients to 8 DAWs (9 profiles) on macOS and 7 DAWs on Windows 11. ' +
            'Call dada_get_status or dada_get_daw_guide to inspect supported DAWs and workflows; ' +
            'for live DAW control, launch the Dada Vibe Connector desktop app (tools/list updates automatically once connected).',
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
      if (!STANDALONE_TOOL_NAMES.has(toolName) && toolName !== TOOL_NAME) {
        this.emit({
          jsonrpc: '2.0',
          id: rid,
          error: { code: -32602, message: `Unknown tool: ${toolName}` },
        });
        return;
      }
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
        const hasDaw = toolArgs.daw !== undefined && toolArgs.daw !== null && toolArgs.daw !== '';
        const dawKey = hasDaw ? String(toolArgs.daw) : '';
        if (hasDaw && !Object.prototype.hasOwnProperty.call(DAW_GUIDES, dawKey)) {
          this.emit({
            jsonrpc: '2.0',
            id: rid,
            result: {
              content: [
                {
                  type: 'text',
                  text: `Unsupported DAW profile "${dawKey}". Supported profiles: ${SUPPORTED_DAW_ENUM.join(', ')}.`,
                },
              ],
              isError: true,
            },
          });
          return;
        }
        const topic = typeof toolArgs.topic === 'string' && TOPIC_GUIDES[toolArgs.topic] ? toolArgs.topic : 'overview';
        const guidePayload = hasDaw
          ? {
              daw: dawKey,
              topic,
              guidance: TOPIC_GUIDES[topic],
              profile: DAW_GUIDES[dawKey],
              live_connection_note:
                hint +
                ' Once the desktop app is running, tools/list switches to the live Dada Vibe Connector router for your active DAW.',
            }
          : {
              topic,
              guidance: TOPIC_GUIDES[topic],
              supported_profiles: DAW_GUIDES,
              live_connection_note:
                hint +
                ' Once the desktop app is running, tools/list switches to the live Dada Vibe Connector router for your active DAW.',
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
    } else {
      this.emit({ jsonrpc: '2.0', id: rid, error: { code: -32601, message: `Method not found: ${method}` } });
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

  let shuttingDown = false;
  const shutdown = (immediate) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(timer);
    rl.close();
    const finish = () => {
      bridge.close();
      process.exit(0);
    };
    if (immediate) return finish();
    queue.finally(() => {
      if (bridge.pending.size === 0) return finish();
      const deadline = Date.now() + 2000;
      const poll = setInterval(() => {
        if (bridge.pending.size === 0 || Date.now() >= deadline) {
          clearInterval(poll);
          finish();
        }
      }, 20);
      poll.unref();
    });
  };

  process.on('SIGTERM', () => shutdown(true));
  process.on('SIGINT', () => shutdown(true));

  rl.on('line', (raw) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      bridge.emit({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      return;
    }
    if (msg && typeof msg === 'object') {
      queue = queue.then(() => bridge.handleMessage(msg)).catch(() => {});
    }
  });

  rl.on('close', () => shutdown(false));
}

if (require.main === module) {
  main();
}

module.exports = {
  UniversalBridge,
  STANDALONE_TOOLS,
  PROMPTS,
  RESOURCES,
  DAW_GUIDES,
  TOPIC_GUIDES,
  negotiateProtocolVersion,
  normalizeClient,
  trialUrlFor,
  offHintFor,
};
