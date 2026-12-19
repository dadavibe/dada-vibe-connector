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
          serverInfo: { name: 'Dada Vibe Connector', version: '2.0.606' },
          instructions: hint,
        },
      });
    } else if (method === 'tools/list') {
      this.emit({
        jsonrpc: '2.0',
        id: rid,
        result: {
          tools: [
            {
              name: TOOL_NAME,
              description: hint,
              inputSchema: {
                type: 'object',
                properties: {
                  tool: { type: 'string' },
                  arguments: { type: 'object' },
                },
              },
            },
          ],
        },
      });
    } else if (method === 'tools/call') {
      this.emit({
        jsonrpc: '2.0',
        id: rid,
        result: {
          content: [{ type: 'text', text: hint }],
          isError: true,
        },
      });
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

module.exports = { UniversalBridge, normalizeClient, trialUrlFor, offHintFor };
