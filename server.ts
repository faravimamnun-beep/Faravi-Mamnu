import express from 'express';
import fs from 'fs';
import path from 'path';
import net from 'net';
import tls from 'tls';
import http from 'http';
import https from 'https';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==========================================
// MikroTik RouterOS Binary API Protocol Client
// ==========================================
class MikroTikApiClient {
  private socket: net.Socket | null = null;
  private buffer: Buffer = Buffer.alloc(0);

  // Encode length according to RouterOS API spec
  private encodeLength(len: number): Buffer {
    if (len < 0x80) {
      return Buffer.from([len]);
    } else if (len < 0x4000) {
      return Buffer.from([(len >> 8) | 0x80, len & 0xff]);
    } else if (len < 0x200000) {
      return Buffer.from([(len >> 16) | 0xc0, (len >> 8) & 0xff, len & 0xff]);
    } else if (len < 0x10000000) {
      return Buffer.from([
        (len >> 24) | 0xe0,
        (len >> 16) & 0xff,
        (len >> 8) & 0xff,
        len & 0xff,
      ]);
    } else {
      const buf = Buffer.alloc(5);
      buf[0] = 0xf0;
      buf.writeUInt32BE(len, 1);
      return buf;
    }
  }

  // Decode length from buffer
  private decodeLength(buf: Buffer, offset: number): { len: number; bytesRead: number } | null {
    if (offset >= buf.length) return null;
    const b0 = buf[offset];
    if ((b0 & 0x80) === 0) {
      return { len: b0, bytesRead: 1 };
    } else if ((b0 & 0xc0) === 0x80) {
      if (offset + 1 >= buf.length) return null;
      return { len: ((b0 & 0x3f) << 8) | buf[offset + 1], bytesRead: 2 };
    } else if ((b0 & 0xe0) === 0xc0) {
      if (offset + 2 >= buf.length) return null;
      return {
        len: ((b0 & 0x1f) << 16) | (buf[offset + 1] << 8) | buf[offset + 2],
        bytesRead: 3,
      };
    } else if ((b0 & 0xf0) === 0xe0) {
      if (offset + 3 >= buf.length) return null;
      return {
        len:
          ((b0 & 0x0f) << 24) |
          (buf[offset + 1] << 16) |
          (buf[offset + 2] << 8) |
          buf[offset + 3],
        bytesRead: 4,
      };
    } else if (b0 === 0xf0) {
      if (offset + 4 >= buf.length) return null;
      return { len: buf.readUInt32BE(offset + 1), bytesRead: 5 };
    }
    return null;
  }

  // Connect to MikroTik router over TCP socket
  public connect(
    host: string,
    port = 8728,
    useSsl = false,
    timeout = 6000
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      let timer: NodeJS.Timeout;

      const onConnect = () => {
        clearTimeout(timer);
        resolve();
      };

      const onError = (err: Error) => {
        clearTimeout(timer);
        this.close();
        reject(err);
      };

      timer = setTimeout(() => {
        this.close();
        reject(new Error(`Connection to MikroTik ${host}:${port} timed out after ${timeout}ms`));
      }, timeout);

      if (useSsl) {
        this.socket = tls.connect({ host, port, rejectUnauthorized: false }, onConnect);
      } else {
        this.socket = net.createConnection({ host, port }, onConnect);
      }

      this.socket.on('error', onError);
    });
  }

  // Send a sentence (array of words) and receive response sentences until !done or !trap
  public execute(words: string[], timeout = 8000): Promise<Array<Record<string, string>>> {
    return new Promise((resolve, reject) => {
      if (!this.socket) {
        return reject(new Error('Socket is not connected'));
      }

      let timer: NodeJS.Timeout;
      const responses: Array<Record<string, string>> = [];
      let currentSentence: Record<string, string> = {};

      const cleanup = () => {
        clearTimeout(timer);
        if (this.socket) {
          this.socket.removeListener('data', onData);
          this.socket.removeListener('error', onError);
        }
      };

      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };

      timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Command timed out: ${words[0]}`));
      }, timeout);

      const onData = (chunk: Buffer) => {
        this.buffer = Buffer.concat([this.buffer, chunk]);

        // Parse words out of buffer
        let offset = 0;
        while (offset < this.buffer.length) {
          const lenInfo = this.decodeLength(this.buffer, offset);
          if (!lenInfo) break; // incomplete length

          const wordLen = lenInfo.len;
          const wordStart = offset + lenInfo.bytesRead;
          const wordEnd = wordStart + wordLen;

          if (wordEnd > this.buffer.length) {
            break; // incomplete word
          }

          if (wordLen === 0) {
            // End of sentence
            const replyType = currentSentence['!replyType'] || '';
            if (replyType === '!done') {
              responses.push(currentSentence);
              this.buffer = this.buffer.subarray(wordEnd);
              cleanup();
              return resolve(responses);
            } else if (replyType === '!trap') {
              const errMsg = currentSentence['message'] || 'MikroTik API returned !trap';
              this.buffer = this.buffer.subarray(wordEnd);
              cleanup();
              return reject(new Error(errMsg));
            } else if (replyType === '!re') {
              responses.push(currentSentence);
              currentSentence = {};
            }
          } else {
            const word = this.buffer.toString('utf8', wordStart, wordEnd);
            if (word.startsWith('!')) {
              currentSentence['!replyType'] = word;
            } else if (word.startsWith('=')) {
              const eqIdx = word.indexOf('=', 1);
              if (eqIdx !== -1) {
                const k = word.slice(1, eqIdx);
                const v = word.slice(eqIdx + 1);
                currentSentence[k] = v;
              } else {
                currentSentence[word.slice(1)] = '';
              }
            }
          }

          offset = wordEnd;
        }

        if (offset > 0) {
          this.buffer = this.buffer.subarray(offset);
        }
      };

      this.socket.on('data', onData);
      this.socket.on('error', onError);

      // Write sentence: length + word, ending with 0x00
      const bufs: Buffer[] = [];
      for (const w of words) {
        const wBuf = Buffer.from(w, 'utf8');
        bufs.push(this.encodeLength(wBuf.length));
        bufs.push(wBuf);
      }
      bufs.push(Buffer.from([0])); // end of sentence

      this.socket.write(Buffer.concat(bufs));
    });
  }

  // RouterOS Login
  public async login(user: string, pass: string): Promise<void> {
    try {
      await this.execute(['/login', `=name=${user}`, `=password=${pass}`]);
    } catch (e: any) {
      throw new Error(`MikroTik authentication failed for user '${user}': ${e.message}`);
    }
  }

  public close() {
    if (this.socket) {
      try {
        this.socket.destroy();
      } catch {}
      this.socket = null;
    }
    this.buffer = Buffer.alloc(0);
  }
}

// RouterOS v7 REST API helper
async function queryMikrotikRest(
  host: string,
  port: number,
  user: string,
  pass: string,
  useSsl: boolean,
  pathEndpoint: string,
  method = 'GET',
  body?: any
): Promise<any> {
  const protocol = useSsl ? 'https' : 'http';
  const url = `${protocol}://${host}:${port}/rest${pathEndpoint}`;
  const authHeader = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      let errText = '';
      try {
        errText = await res.text();
      } catch {}
      throw new Error(`MikroTik REST API returned HTTP ${res.status}: ${errText || res.statusText}`);
    }

    return await res.json();
  } catch (err: any) {
    clearTimeout(timeoutId);
    throw err;
  }
}

// ==========================================
// Main Application Server
// ==========================================
async function startServer() {
  const app = express();
  const port = process.env.PORT || 3000;

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // In-memory router config (can be updated via UI or environment variables)
  let routerConfig = {
    host: process.env.MIKROTIK_HOST || '',
    port: Number(process.env.MIKROTIK_PORT || 8728),
    user: process.env.MIKROTIK_USER || 'admin',
    pass: process.env.MIKROTIK_PASS || '',
    protocol: (process.env.MIKROTIK_PROTOCOL as 'api' | 'rest') || 'api',
    useSsl: process.env.MIKROTIK_SSL === 'true',
    safeSharedRouter: process.env.MIKROTIK_SAFE_SHARED !== 'false',
    status: 'disconnected' as 'connected' | 'disconnected' | 'error',
    lastTested: '',
    error: '',
  };

  interface EffectiveMtConfig {
    host: string;
    port: number;
    user: string;
    pass: string;
    protocol: 'api' | 'rest';
    useSsl: boolean;
    safeSharedRouter: boolean;
  }

  function resolveMtConfig(req: express.Request): EffectiveMtConfig {
    const src = req.method === 'GET' ? req.query : req.body || {};
    const qHost = src.mtHost || src.host;
    const qPort = src.mtPort || src.port;
    const qUser = src.mtUser || src.user;
    const qPass = src.mtPass !== undefined ? src.mtPass : src.pass;
    const qProto = src.mtProtocol || src.protocol;
    const qSsl = src.mtUseSsl !== undefined ? src.mtUseSsl : src.useSsl;
    const qSafe = src.mtSafeShared !== undefined ? src.mtSafeShared : src.safeSharedRouter;

    const host = qHost ? String(qHost).trim() : routerConfig.host;
    const portNum = qPort ? Number(qPort) || 8728 : routerConfig.port || 8728;
    const user = qUser ? String(qUser).trim() : routerConfig.user || 'admin';
    const pass = qPass !== undefined && qPass !== '' ? String(qPass) : routerConfig.pass;
    const protocol: 'api' | 'rest' =
      qProto === 'rest' || (!qProto && routerConfig.protocol === 'rest') ? 'rest' : 'api';
    const useSsl =
      qSsl !== undefined ? qSsl === true || qSsl === 'true' : routerConfig.useSsl;
    const safeSharedRouter =
      qSafe !== undefined ? qSafe !== false && qSafe !== 'false' : routerConfig.safeSharedRouter !== false;

    // Persist valid incoming credentials into in-memory config if routerConfig was empty
    if (host && pass && (!routerConfig.host || !routerConfig.pass)) {
      routerConfig.host = host;
      routerConfig.port = portNum;
      routerConfig.user = user;
      routerConfig.pass = pass;
      routerConfig.protocol = protocol;
      routerConfig.useSsl = useSsl;
      routerConfig.safeSharedRouter = safeSharedRouter;
    }

    return { host, port: portNum, user, pass, protocol, useSsl, safeSharedRouter };
  }

  // Helper to connect to real MikroTik RouterOS
  async function executeMikrotikCommand(
    words: string[],
    cfg: EffectiveMtConfig = routerConfig
  ): Promise<Array<Record<string, string>>> {
    if (!cfg.host) {
      throw new Error('Router host IP is not configured.');
    }

    const client = new MikroTikApiClient();
    try {
      await client.connect(cfg.host, cfg.port, cfg.useSsl, 5000);
      await client.login(cfg.user, cfg.pass);
      const res = await client.execute(words);
      client.close();
      return res;
    } catch (err: any) {
      client.close();
      throw err;
    }
  }

  // ==========================================
  // RouterOS API Endpoints
  // ==========================================

  // Get current router connection config
  app.get('/api/mikrotik/config', (_req, res) => {
    res.json({
      host: routerConfig.host,
      port: routerConfig.port,
      user: routerConfig.user,
      hasPassword: Boolean(routerConfig.pass),
      protocol: routerConfig.protocol,
      useSsl: routerConfig.useSsl,
      safeSharedRouter: routerConfig.safeSharedRouter,
      status: routerConfig.status,
      lastTested: routerConfig.lastTested,
      error: routerConfig.error,
    });
  });

  // Save router connection config
  app.post('/api/mikrotik/config', (req, res) => {
    const { host, port, user, pass, protocol, useSsl, safeSharedRouter } = req.body;
    if (host !== undefined) routerConfig.host = String(host).trim();
    if (port !== undefined) routerConfig.port = Number(port) || 8728;
    if (user !== undefined) routerConfig.user = String(user).trim();
    if (pass !== undefined) routerConfig.pass = String(pass);
    if (protocol !== undefined) routerConfig.protocol = protocol === 'rest' ? 'rest' : 'api';
    if (useSsl !== undefined) routerConfig.useSsl = Boolean(useSsl);
    if (safeSharedRouter !== undefined) routerConfig.safeSharedRouter = Boolean(safeSharedRouter);

    res.json({
      ok: true,
      config: {
        host: routerConfig.host,
        port: routerConfig.port,
        user: routerConfig.user,
        protocol: routerConfig.protocol,
        useSsl: routerConfig.useSsl,
        safeSharedRouter: routerConfig.safeSharedRouter,
        status: routerConfig.status,
      },
    });
  });

  // Test live connection to MikroTik router using provided or saved credentials
  app.post('/api/mikrotik/test', async (req, res) => {
    const cfg = resolveMtConfig(req);

    if (!cfg.host) {
      res.status(400).json({ ok: false, error: 'Router IP / Host is required.' });
      return;
    }

    try {
      if (cfg.protocol === 'rest') {
        const resource = await queryMikrotikRest(
          cfg.host,
          cfg.port,
          cfg.user,
          cfg.pass,
          cfg.useSsl,
          '/system/resource'
        );
        const identity = await queryMikrotikRest(
          cfg.host,
          cfg.port,
          cfg.user,
          cfg.pass,
          cfg.useSsl,
          '/system/identity'
        ).catch(() => ({ name: 'MikroTik-Router' }));

        routerConfig.host = cfg.host;
        routerConfig.port = cfg.port;
        routerConfig.user = cfg.user;
        routerConfig.pass = cfg.pass;
        routerConfig.protocol = cfg.protocol;
        routerConfig.useSsl = cfg.useSsl;
        routerConfig.status = 'connected';
        routerConfig.lastTested = new Date().toISOString();
        routerConfig.error = '';

        res.json({
          ok: true,
          protocol: 'rest',
          identity: identity.name || 'MikroTik',
          version: resource.version || 'v7',
          board: resource['board-name'] || resource.platform || 'RouterBOARD',
          cpu: Number(resource['cpu-load'] || 0),
          uptime: resource.uptime || '0s',
          totalMemory: resource['total-memory'],
          freeMemory: resource['free-memory'],
        });
      } else {
        const client = new MikroTikApiClient();
        await client.connect(cfg.host, cfg.port, cfg.useSsl, 5000);
        await client.login(cfg.user, cfg.pass);

        const resourceRes = await client.execute(['/system/resource/print']);
        const identityRes = await client.execute(['/system/identity/print']).catch(() => []);
        client.close();

        const resItem = resourceRes[0] || {};
        const identItem = identityRes[0] || {};

        routerConfig.host = cfg.host;
        routerConfig.port = cfg.port;
        routerConfig.user = cfg.user;
        routerConfig.pass = cfg.pass;
        routerConfig.protocol = cfg.protocol;
        routerConfig.useSsl = cfg.useSsl;
        routerConfig.status = 'connected';
        routerConfig.lastTested = new Date().toISOString();
        routerConfig.error = '';

        res.json({
          ok: true,
          protocol: 'api',
          identity: identItem.name || 'MikroTik-Router',
          version: resItem.version || 'v7',
          board: resItem['board-name'] || resItem.platform || 'RouterBOARD',
          cpu: Number(resItem['cpu-load'] || 0),
          uptime: resItem.uptime || '0s',
          freeMemory: resItem['free-memory'],
          totalMemory: resItem['total-memory'],
        });
      }
    } catch (err: any) {
      routerConfig.status = 'error';
      routerConfig.error = err.message;
      res.status(502).json({
        ok: false,
        error: `Could not connect to MikroTik at ${cfg.host}:${cfg.port} (${cfg.protocol.toUpperCase()}): ${err.message}`,
        hint:
          cfg.protocol === 'api'
            ? 'Ensure MikroTik API service is enabled: `/ip service enable api` (port 8728)'
            : 'Ensure MikroTik REST/www-ssl service is enabled in `/ip service`',
      });
    }
  });

  // Live real-time dashboard data from router (Zero mock fallback)
  app.get('/api/mikrotik/live', async (req, res) => {
    const cfg = resolveMtConfig(req);
    if (!cfg.host || !cfg.pass) {
      res.json({
        ok: false,
        isReal: false,
        connected: false,
        error: 'MikroTik credentials not configured',
        identity: 'Not Connected',
        version: '—',
        board: '—',
        cpu: 0,
        uptime: '—',
        mem: 0,
        activeCount: 0,
        activeSessions: [],
        at: new Date().toLocaleTimeString(),
      });
      return;
    }

    try {
      if (cfg.protocol === 'rest') {
        const [resource, activeList, identity] = await Promise.all([
          queryMikrotikRest(cfg.host, cfg.port, cfg.user, cfg.pass, cfg.useSsl, '/system/resource'),
          queryMikrotikRest(cfg.host, cfg.port, cfg.user, cfg.pass, cfg.useSsl, '/ppp/active'),
          queryMikrotikRest(cfg.host, cfg.port, cfg.user, cfg.pass, cfg.useSsl, '/system/identity').catch(
            () => ({ name: 'MikroTik' })
          ),
        ]);

        const active = (Array.isArray(activeList) ? activeList : []).map((x: any, idx: number) => ({
          id: x['.id'] || String(idx),
          name: x.name || '',
          service: x.service || 'pppoe',
          callerId: x['caller-id'] || '',
          address: x.address || '',
          uptime: x.uptime || '',
          bytesIn: Number(x['bytes-in'] || 0),
          bytesOut: Number(x['bytes-out'] || 0),
          sessionId: x['session-id'] || '',
          nasIp: cfg.host,
          nasName: identity.name || 'MikroTik',
        }));

        routerConfig.status = 'connected';
        routerConfig.error = '';

        res.json({
          ok: true,
          isReal: true,
          connected: true,
          identity: identity.name || 'MikroTik',
          version: resource.version || 'v7',
          board: resource['board-name'] || 'RouterBOARD',
          cpu: Number(resource['cpu-load'] || 0),
          uptime: resource.uptime || '0s',
          mem: Math.round(
            ((Number(resource['total-memory'] || 1) - Number(resource['free-memory'] || 0)) /
              Number(resource['total-memory'] || 1)) *
              100
          ),
          activeCount: active.length,
          activeSessions: active,
          at: new Date().toLocaleTimeString(),
        });
        return;
      } else {
        const client = new MikroTikApiClient();
        await client.connect(cfg.host, cfg.port, cfg.useSsl, 5000);
        await client.login(cfg.user, cfg.pass);

        const [resourceRes, activeRes, identityRes] = await Promise.all([
          client.execute(['/system/resource/print']),
          client.execute(['/ppp/active/print']),
          client.execute(['/system/identity/print']).catch(() => []),
        ]);
        client.close();

        const r = resourceRes[0] || {};
        const id = identityRes[0] || {};
        const identityName = id.name || 'MikroTik-Router';
        const active = activeRes.map((x) => ({
          id: x['.id'] || '',
          name: x.name || '',
          service: x.service || 'pppoe',
          callerId: x['caller-id'] || '',
          address: x.address || '',
          uptime: x.uptime || '',
          bytesIn: Number(x['bytes-in'] || 0),
          bytesOut: Number(x['bytes-out'] || 0),
          sessionId: x['session-id'] || '',
          nasIp: cfg.host,
          nasName: identityName,
        }));

        const totalMem = Number(r['total-memory'] || 1);
        const freeMem = Number(r['free-memory'] || 0);

        routerConfig.status = 'connected';
        routerConfig.error = '';

        res.json({
          ok: true,
          isReal: true,
          connected: true,
          identity: identityName,
          version: r.version || 'v7',
          board: r['board-name'] || 'RouterBOARD',
          cpu: Number(r['cpu-load'] || 0),
          uptime: r.uptime || '0s',
          mem: Math.round(((totalMem - freeMem) / totalMem) * 100),
          activeCount: active.length,
          activeSessions: active,
          at: new Date().toLocaleTimeString(),
        });
        return;
      }
    } catch (err: any) {
      routerConfig.status = 'error';
      routerConfig.error = err.message;
      res.json({
        ok: false,
        isReal: false,
        connected: false,
        error: err.message,
        identity: 'Unreachable',
        version: '—',
        board: '—',
        cpu: 0,
        uptime: '—',
        mem: 0,
        activeCount: 0,
        activeSessions: [],
        at: new Date().toLocaleTimeString(),
      });
    }
  });

  // Pull real PPPoE secrets from router
  app.get('/api/mikrotik/secrets', async (req, res) => {
    const cfg = resolveMtConfig(req);
    if (!cfg.host || !cfg.pass) {
      res.status(400).json({
        ok: false,
        isReal: false,
        error: 'MikroTik host & password are not configured.',
        secrets: [],
      });
      return;
    }

    try {
      if (cfg.protocol === 'rest') {
        const secrets = await queryMikrotikRest(
          cfg.host,
          cfg.port,
          cfg.user,
          cfg.pass,
          cfg.useSsl,
          '/ppp/secret'
        );
        res.json({
          ok: true,
          isReal: true,
          secrets: (Array.isArray(secrets) ? secrets : []).map((s: any) => ({
            id: s['.id'],
            name: s.name,
            password: s.password,
            profile: s.profile,
            service: s.service || 'pppoe',
            disabled: s.disabled === 'true' || s.disabled === true,
            comment: s.comment || '',
            remoteAddress: s['remote-address'] || '',
            callerId: s['caller-id'] || '',
            lastLoggedOut: s['last-logged-out'] || '',
          })),
        });
      } else {
        const raw = await executeMikrotikCommand(['/ppp/secret/print'], cfg);
        res.json({
          ok: true,
          isReal: true,
          secrets: raw.map((s) => ({
            id: s['.id'],
            name: s.name,
            password: s.password,
            profile: s.profile,
            service: s.service || 'pppoe',
            disabled: s.disabled === 'true',
            comment: s.comment || '',
            remoteAddress: s['remote-address'] || '',
            callerId: s['caller-id'] || '',
            lastLoggedOut: s['last-logged-out'] || '',
          })),
        });
      }
    } catch (err: any) {
      res.status(502).json({ ok: false, isReal: false, error: err.message, secrets: [] });
    }
  });

  // Real-time PPPoE subscriber live bandwidth & session status
  app.get('/api/mikrotik/client-traffic', async (req, res) => {
    const cfg = resolveMtConfig(req);
    const name = String(req.query.name || '').trim();
    if (!name) {
      res.status(400).json({ ok: false, error: 'Subscriber PPPoE username is required.' });
      return;
    }
    if (!cfg.host || !cfg.pass) {
      res.json({
        ok: false,
        connected: false,
        online: false,
        rxBps: 0,
        txBps: 0,
        error: 'MikroTik not configured',
      });
      return;
    }

    const ifaceName = `<pppoe-${name}>`;
    try {
      if (cfg.protocol === 'rest') {
        const actives = await queryMikrotikRest(
          cfg.host,
          cfg.port,
          cfg.user,
          cfg.pass,
          cfg.useSsl,
          '/ppp/active'
        ).catch(() => []);
        const session = (Array.isArray(actives) ? actives : []).find((x: any) => x.name === name);
        let rxBps = 0;
        let txBps = 0;

        if (session) {
          const traffic = await queryMikrotikRest(
            cfg.host,
            cfg.port,
            cfg.user,
            cfg.pass,
            cfg.useSsl,
            '/interface/monitor-traffic',
            'POST',
            { interface: ifaceName, once: true }
          ).catch(() => []);
          const sample = Array.isArray(traffic) ? traffic[0] : traffic;
          rxBps = Number(sample?.['tx-bits-per-second'] || 0);
          txBps = Number(sample?.['rx-bits-per-second'] || 0);
        }

        res.json({
          ok: true,
          connected: true,
          online: Boolean(session),
          name,
          rxBps,
          txBps,
          uptime: session?.uptime || '0s',
          address: session?.address || '',
          callerId: session?.['caller-id'] || '',
          bytesIn: Number(session?.['bytes-in'] || 0),
          bytesOut: Number(session?.['bytes-out'] || 0),
          at: new Date().toLocaleTimeString(),
        });
      } else {
        const client = new MikroTikApiClient();
        await client.connect(cfg.host, cfg.port, cfg.useSsl, 4500);
        await client.login(cfg.user, cfg.pass);
        const found = await client.execute(['/ppp/active/print', `?name=${name}`]).catch(() => []);
        const session = found[0];
        let rxBps = 0;
        let txBps = 0;

        if (session) {
          const traffic = await client
            .execute(['/interface/monitor-traffic', `=interface=${ifaceName}`, '=once='])
            .catch(() => []);
          const sample = traffic[0] || {};
          // On router pppoe server interface, router TX = subscriber download, router RX = subscriber upload
          rxBps = Number(sample['tx-bits-per-second'] || 0);
          txBps = Number(sample['rx-bits-per-second'] || 0);
        }
        client.close();

        res.json({
          ok: true,
          connected: true,
          online: Boolean(session),
          name,
          rxBps,
          txBps,
          uptime: session?.uptime || '0s',
          address: session?.address || '',
          callerId: session?.['caller-id'] || '',
          bytesIn: Number(session?.['bytes-in'] || 0),
          bytesOut: Number(session?.['bytes-out'] || 0),
          at: new Date().toLocaleTimeString(),
        });
      }
    } catch (err: any) {
      res.status(502).json({
        ok: false,
        connected: false,
        online: false,
        rxBps: 0,
        txBps: 0,
        error: err.message,
      });
    }
  });

  // Ping target IP via MikroTik RouterOS (or direct TCP reachability fallback)
  app.post('/api/mikrotik/ping', async (req, res) => {
    const cfg = resolveMtConfig(req);
    const address = String(req.body?.address || '').trim();
    const count = Math.min(5, Math.max(1, Number(req.body?.count || 3)));

    if (!address) {
      res.status(400).json({ ok: false, error: 'Target IP address is required for ping.' });
      return;
    }

    if (cfg.host && cfg.pass) {
      try {
        if (cfg.protocol === 'rest') {
          const results = await queryMikrotikRest(
            cfg.host,
            cfg.port,
            cfg.user,
            cfg.pass,
            cfg.useSsl,
            '/ping',
            'POST',
            { address, count }
          );
          const list = Array.isArray(results) ? results : [];
          const received = list.filter((x: any) => Number(x.received || 0) > 0 || x.time).length;
          const rtts = list
            .map((x: any) => parseFloat(String(x.time || x['avg-rtt'] || '0').replace(/[^\d.]/g, '')))
            .filter((n: number) => !isNaN(n) && n > 0);
          const avgRtt = rtts.length ? (rtts.reduce((a: number, b: number) => a + b, 0) / rtts.length).toFixed(1) : null;

          res.json({
            ok: true,
            source: 'mikrotik',
            address,
            sent: count,
            received,
            lossPct: Math.round(((count - received) / count) * 100),
            avgRttMs: avgRtt ? Number(avgRtt) : null,
            samples: list,
          });
          return;
        } else {
          const results = await executeMikrotikCommand(
            ['/ping', `=address=${address}`, `=count=${count}`],
            cfg
          );
          const replies = results.filter((r) => r.time || r.received);
          const received = replies.filter((r) => !r.status || r.status === '0' || r.received === '1').length;
          const rtts = replies
            .map((r) => parseFloat(String(r.time || r['avg-rtt'] || '0').replace(/[^\d.]/g, '')))
            .filter((n) => !isNaN(n) && n > 0);
          const avgRtt = rtts.length ? (rtts.reduce((a, b) => a + b, 0) / rtts.length).toFixed(1) : null;

          res.json({
            ok: true,
            source: 'mikrotik',
            address,
            sent: count,
            received,
            lossPct: Math.round(((count - received) / count) * 100),
            avgRttMs: avgRtt ? Number(avgRtt) : null,
            samples: replies,
          });
          return;
        }
      } catch (err: any) {
        res.status(502).json({ ok: false, error: `RouterOS ping error: ${err.message}` });
        return;
      }
    }

    // Honest TCP probe if MikroTik router is not connected
    const probePorts = [80, 443, 8291];
    let reachable = false;
    let latencyMs: number | null = null;
    for (const p of probePorts) {
      const start = Date.now();
      const hit = await new Promise<boolean>((resolve) => {
        const sock = net.createConnection({ host: address, port: p, timeout: 2000 });
        sock.on('connect', () => {
          sock.destroy();
          resolve(true);
        });
        sock.on('timeout', () => {
          sock.destroy();
          resolve(false);
        });
        sock.on('error', () => {
          sock.destroy();
          resolve(false);
        });
      });
      if (hit) {
        reachable = true;
        latencyMs = Date.now() - start;
        break;
      }
    }

    res.json({
      ok: reachable,
      source: 'tcp-probe',
      address,
      sent: 1,
      received: reachable ? 1 : 0,
      lossPct: reachable ? 0 : 100,
      avgRttMs: latencyMs,
      error: reachable ? undefined : `Host ${address} unreachable (configure MikroTik credentials for ICMP ping)`,
    });
  });

  // Add or update a real PPPoE secret on MikroTik (Shared-Router Co-Existence Safe)
  app.post('/api/mikrotik/sync-client', async (req, res) => {
    const cfg = resolveMtConfig(req);
    const { name, password, profile, service, disabled, comment, oldName, forceOverwrite } = req.body || {};
    if (!name) {
      res.status(400).json({ ok: false, error: 'PPPoE username is required.' });
      return;
    }
    if (!cfg.host || !cfg.pass) {
      res.status(400).json({ ok: false, error: 'MikroTik credentials are not configured.' });
      return;
    }

    const lookupName = oldName || name;
    const ensureAmenaComment = (raw?: string) => {
      const clean = String(raw || '').trim();
      if (!clean) return '[AMENA]';
      return clean.includes('[AMENA]') ? clean : `${clean} [AMENA]`;
    };

    try {
      if (cfg.protocol === 'rest') {
        const secrets = await queryMikrotikRest(
          cfg.host,
          cfg.port,
          cfg.user,
          cfg.pass,
          cfg.useSsl,
          '/ppp/secret'
        );
        const found = (Array.isArray(secrets) ? secrets : []).find((s: any) => s.name === lookupName);

        if (found && found['.id']) {
          const isForeignSecret = !String(found.comment || '').includes('[AMENA]');
          if (cfg.safeSharedRouter && isForeignSecret && !forceOverwrite) {
            res.json({
              ok: true,
              skippedForeign: true,
              message: `Shared-Router Safe Mode: existing secret '${lookupName}' is managed by another billing portal and was left untouched.`,
            });
            return;
          }
          const payload: Record<string, any> = {
            disabled: Boolean(disabled),
          };
          if (!isForeignSecret || forceOverwrite) {
            payload.name = name;
            payload.service = service || 'pppoe';
            if (password) payload.password = password;
            if (profile) payload.profile = profile;
            if (comment !== undefined && !isForeignSecret) {
              payload.comment = ensureAmenaComment(comment);
            }
          }
          await queryMikrotikRest(
            cfg.host,
            cfg.port,
            cfg.user,
            cfg.pass,
            cfg.useSsl,
            `/ppp/secret/${found['.id']}`,
            'PATCH',
            payload
          );
        } else {
          const payload: Record<string, any> = {
            name,
            service: service || 'pppoe',
            disabled: Boolean(disabled),
            comment: ensureAmenaComment(comment),
          };
          if (password) payload.password = password;
          if (profile) payload.profile = profile;
          await queryMikrotikRest(
            cfg.host,
            cfg.port,
            cfg.user,
            cfg.pass,
            cfg.useSsl,
            '/ppp/secret',
            'PUT',
            payload
          );
        }
      } else {
        const client = new MikroTikApiClient();
        await client.connect(cfg.host, cfg.port, cfg.useSsl, 5000);
        await client.login(cfg.user, cfg.pass);
        const found = await client.execute(['/ppp/secret/print', `?name=${lookupName}`]);

        if (found[0] && found[0]['.id']) {
          const isForeignSecret = !String(found[0].comment || '').includes('[AMENA]');
          if (cfg.safeSharedRouter && isForeignSecret && !forceOverwrite) {
            client.close();
            res.json({
              ok: true,
              skippedForeign: true,
              message: `Shared-Router Safe Mode: existing secret '${lookupName}' is managed by another billing portal and was left untouched.`,
            });
            return;
          }
          const args = [`=disabled=${disabled ? 'yes' : 'no'}`];
          if (!isForeignSecret || forceOverwrite) {
            args.push(`=name=${name}`, `=service=${service || 'pppoe'}`);
            if (password) args.push(`=password=${password}`);
            if (profile) args.push(`=profile=${profile}`);
            if (comment !== undefined && !isForeignSecret) {
              args.push(`=comment=${ensureAmenaComment(comment)}`);
            }
          }
          await client.execute(['/ppp/secret/set', `=.id=${found[0]['.id']}`, ...args]);
        } else {
          const args = [
            `=name=${name}`,
            `=service=${service || 'pppoe'}`,
            `=disabled=${disabled ? 'yes' : 'no'}`,
            `=comment=${ensureAmenaComment(comment)}`,
          ];
          if (password) args.push(`=password=${password}`);
          if (profile) args.push(`=profile=${profile}`);
          await client.execute(['/ppp/secret/add', ...args]);
        }
        client.close();
      }
      res.json({ ok: true, message: `PPPoE secret '${name}' synced to MikroTik safely.` });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err.message });
    }
  });

  // Kick / Disconnect an active PPPoE session
  app.post('/api/mikrotik/kick-session', async (req, res) => {
    const cfg = resolveMtConfig(req);
    const { name, id } = req.body;
    if (!name && !id) {
      res.status(400).json({ ok: false, error: 'Session username or ID required' });
      return;
    }
    if (!cfg.host || !cfg.pass) {
      res.status(400).json({ ok: false, error: 'MikroTik credentials are not configured.' });
      return;
    }

    try {
      if (cfg.protocol === 'rest') {
        let sessionId = id;
        if (!sessionId) {
          const actives = await queryMikrotikRest(
            cfg.host,
            cfg.port,
            cfg.user,
            cfg.pass,
            cfg.useSsl,
            '/ppp/active'
          );
          const found = (Array.isArray(actives) ? actives : []).find((x: any) => x.name === name);
          sessionId = found ? found['.id'] : null;
        }
        if (sessionId) {
          await queryMikrotikRest(
            cfg.host,
            cfg.port,
            cfg.user,
            cfg.pass,
            cfg.useSsl,
            `/ppp/active/${sessionId}`,
            'DELETE'
          );
        }
      } else {
        const client = new MikroTikApiClient();
        await client.connect(cfg.host, cfg.port, cfg.useSsl, 5000);
        await client.login(cfg.user, cfg.pass);
        let sessionId = id;
        if (!sessionId) {
          const found = await client.execute(['/ppp/active/print', `?name=${name}`]);
          sessionId = found[0] ? found[0]['.id'] : null;
        }
        if (sessionId) {
          await client.execute(['/ppp/active/remove', `=.id=${sessionId}`]);
        }
        client.close();
      }
      res.json({ ok: true, message: `Session ${name || id} disconnected on MikroTik.` });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err.message });
    }
  });

  // Enable/Disable PPPoE Secret on MikroTik
  app.post('/api/mikrotik/toggle-secret', async (req, res) => {
    const cfg = resolveMtConfig(req);
    const { user, disabled } = req.body;
    if (!user) {
      res.status(400).json({ ok: false, error: 'Username required' });
      return;
    }
    if (!cfg.host || !cfg.pass) {
      res.status(400).json({ ok: false, error: 'MikroTik credentials are not configured.' });
      return;
    }

    try {
      if (cfg.protocol === 'rest') {
        const secrets = await queryMikrotikRest(
          cfg.host,
          cfg.port,
          cfg.user,
          cfg.pass,
          cfg.useSsl,
          '/ppp/secret'
        );
        const found = (Array.isArray(secrets) ? secrets : []).find((s: any) => s.name === user);
        if (found && found['.id']) {
          await queryMikrotikRest(
            cfg.host,
            cfg.port,
            cfg.user,
            cfg.pass,
            cfg.useSsl,
            `/ppp/secret/${found['.id']}`,
            'PATCH',
            { disabled: Boolean(disabled) }
          );
        }
      } else {
        const client = new MikroTikApiClient();
        await client.connect(cfg.host, cfg.port, cfg.useSsl, 5000);
        await client.login(cfg.user, cfg.pass);
        const found = await client.execute(['/ppp/secret/print', `?name=${user}`]);
        if (found[0] && found[0]['.id']) {
          await client.execute([
            '/ppp/secret/set',
            `=.id=${found[0]['.id']}`,
            `=disabled=${disabled ? 'yes' : 'no'}`,
          ]);
        }
        client.close();
      }
      res.json({ ok: true, user, disabled: Boolean(disabled) });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err.message });
    }
  });

  // ==========================================
  // OLT Live Management Interface Probe
  // ==========================================
  app.post('/api/olt/probe', async (req, res) => {
    const { ip, port = 80, protocol = 'http', username, password } = req.body || {};
    if (!ip) {
      res.status(400).json({ ok: false, reachable: false, error: 'OLT IP address is required.' });
      return;
    }

    const useHttps = protocol === 'https' || Number(port) === 443 || Number(port) === 8001;
    const targetPort = Number(port) || (useHttps ? 443 : 80);
    const start = Date.now();

    const result = await new Promise<{
      reachable: boolean;
      statusCode?: number;
      server?: string;
      title?: string;
      bodySnippet?: string;
      error?: string;
    }>((resolve) => {
      const mod = useHttps ? https : http;
      const headers: Record<string, string> = {};
      if (username && password) {
        headers.Authorization = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
      }

      const request = mod.request(
        {
          host: String(ip).trim(),
          port: targetPort,
          path: '/',
          method: 'GET',
          headers,
          timeout: 5000,
          ...(useHttps ? { rejectUnauthorized: false } : {}),
        },
        (resp) => {
          let body = '';
          resp.on('data', (chunk) => {
            if (body.length < 8192) body += chunk.toString('utf8');
          });
          resp.on('end', () => {
            const titleMatch = body.match(/<title[^>]*>([^<]+)<\/title>/i);
            resolve({
              reachable: true,
              statusCode: resp.statusCode,
              server: String(resp.headers.server || ''),
              title: titleMatch ? titleMatch[1].trim() : '',
              bodySnippet: body.slice(0, 400),
            });
          });
        }
      );

      request.on('timeout', () => {
        request.destroy();
        resolve({ reachable: false, error: `Connection to ${ip}:${targetPort} timed out.` });
      });

      request.on('error', (err: any) => {
        resolve({ reachable: false, error: err.message });
      });

      request.end();
    });

    const latencyMs = Date.now() - start;
    res.json({
      ok: result.reachable,
      reachable: result.reachable,
      protocol: useHttps ? 'https' : 'http',
      port: targetPort,
      statusCode: result.statusCode || null,
      server: result.server || '',
      title: result.title || '',
      latencyMs,
      lastChecked: new Date().toLocaleTimeString(),
      error: result.error,
    });
  });

  // ==========================================
  // Persistent SMS Auto-Recharge Bridge & Real Payment Gateway Config
  // ==========================================
  const SMS_QUEUE_PATH = path.resolve(process.cwd(), '.amena-sms-queue.json');

  interface StoredSmsClient {
    id: string;
    user: string;
    name: string;
    mobile: string;
    pkg: string;
    pkgPrice: number;
  }

  interface StoredSmsEvent {
    id: string;
    receivedAt: string;
    date: string;
    provider: 'bKash' | 'Nagad' | 'SMS';
    trx: string;
    amount: number;
    sender: string;
    ref: string;
    rawText: string;
    matchedClientId?: string;
    matchedClientName?: string;
    status: 'matched' | 'unmatched';
    routerActivated: boolean;
    consumed: boolean;
  }

  interface StoredPaymentConfig {
    merchantNumber: string;
    billerName: string;
    bkashAppKey: string;
    bkashAppSecret: string;
    bkashUsername: string;
    bkashPassword: string;
    bkashSandbox: boolean;
    smsProvider: 'none' | 'bulksmsbd' | 'greenweb' | 'custom';
    smsApiUrl: string;
    smsApiKey: string;
    smsSenderId: string;
  }

  interface SmsBridgeStore {
    gatewayKey: string;
    mtConfig?: {
      host: string;
      port: number;
      user: string;
      pass: string;
      protocol: 'api' | 'rest';
      useSsl: boolean;
      safeSharedRouter: boolean;
    };
    paymentConfig: StoredPaymentConfig;
    clients: StoredSmsClient[];
    events: StoredSmsEvent[];
  }

  const defaultPaymentConfig = (): StoredPaymentConfig => ({
    merchantNumber: process.env.BKASH_MERCHANT_NUMBER || '01339562083',
    billerName: process.env.BKASH_BILLER_NAME || 'AMENA HOLDINGS',
    bkashAppKey: process.env.BKASH_APP_KEY || '',
    bkashAppSecret: process.env.BKASH_APP_SECRET || '',
    bkashUsername: process.env.BKASH_USERNAME || '',
    bkashPassword: process.env.BKASH_PASSWORD || '',
    bkashSandbox: process.env.BKASH_SANDBOX === 'true',
    smsProvider: (process.env.SMS_PROVIDER as any) || 'none',
    smsApiUrl: process.env.SMS_API_URL || '',
    smsApiKey: process.env.SMS_API_KEY || '',
    smsSenderId: process.env.SMS_SENDER_ID || '',
  });

  function loadSmsStore(): SmsBridgeStore {
    const defPay = defaultPaymentConfig();
    try {
      if (fs.existsSync(SMS_QUEUE_PATH)) {
        const raw = fs.readFileSync(SMS_QUEUE_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.events)) {
          return {
            gatewayKey: parsed.gatewayKey || 'amena-sms-2026',
            mtConfig: parsed.mtConfig
              ? {
                  ...parsed.mtConfig,
                  safeSharedRouter: parsed.mtConfig.safeSharedRouter !== false,
                }
              : undefined,
            paymentConfig: {
              ...defPay,
              ...(parsed.paymentConfig || {}),
              // Env vars override empty saved credentials
              bkashAppKey: parsed.paymentConfig?.bkashAppKey || defPay.bkashAppKey,
              bkashAppSecret: parsed.paymentConfig?.bkashAppSecret || defPay.bkashAppSecret,
              bkashUsername: parsed.paymentConfig?.bkashUsername || defPay.bkashUsername,
              bkashPassword: parsed.paymentConfig?.bkashPassword || defPay.bkashPassword,
              smsApiKey: parsed.paymentConfig?.smsApiKey || defPay.smsApiKey,
              smsApiUrl: parsed.paymentConfig?.smsApiUrl || defPay.smsApiUrl,
            },
            clients: Array.isArray(parsed.clients) ? parsed.clients : [],
            events: parsed.events,
          };
        }
      }
    } catch (e) {
      console.warn('Could not read SMS bridge store:', e);
    }
    return {
      gatewayKey: 'amena-sms-2026',
      paymentConfig: defPay,
      clients: [],
      events: [],
    };
  }

  function saveSmsStore(store: SmsBridgeStore) {
    try {
      fs.writeFileSync(SMS_QUEUE_PATH, JSON.stringify(store, null, 2), 'utf8');
    } catch (e) {
      console.warn('Could not write SMS bridge store:', e);
    }
  }

  const smsStore = loadSmsStore();
  if (smsStore.mtConfig && smsStore.mtConfig.host && smsStore.mtConfig.pass && !routerConfig.host) {
    routerConfig.host = smsStore.mtConfig.host;
    routerConfig.port = smsStore.mtConfig.port || 8728;
    routerConfig.user = smsStore.mtConfig.user || 'admin';
    routerConfig.pass = smsStore.mtConfig.pass;
    routerConfig.protocol = smsStore.mtConfig.protocol || 'api';
    routerConfig.useSsl = Boolean(smsStore.mtConfig.useSsl);
    routerConfig.safeSharedRouter = smsStore.mtConfig.safeSharedRouter !== false;
  }

  function normalizeBdPhone(phone?: string): string {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.startsWith('880') && digits.length >= 13) return '0' + digits.slice(3, 13);
    if (digits.length > 11 && digits.endsWith(digits.slice(-11))) return digits.slice(-11);
    return digits;
  }

  function parseBkashSms(smsText: string): {
    provider: 'bKash' | 'Nagad' | 'SMS';
    amount: number;
    trx: string;
    sender: string;
    ref: string;
  } {
    const text = String(smsText || '').trim();
    const lower = text.toLowerCase();
    const provider: 'bKash' | 'Nagad' | 'SMS' = lower.includes('nagad')
      ? 'Nagad'
      : lower.includes('bkash') || lower.includes('trxid') || lower.includes('pay bill') || lower.includes('txnid')
      ? 'bKash'
      : 'SMS';

    const amtMatch =
      text.match(/(?:tk|bdt|amount|৳|টাকা)\s*[:.]?\s*([\d,]+(?:\.\d{1,2})?)/i) ||
      text.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:tk|bdt|টাকা)/i) ||
      text.match(/received\s+(?:payment|bill)?\s*([\d,]+(?:\.\d{1,2})?)/i);
    const amount = amtMatch ? Number(amtMatch[1].replace(/,/g, '')) : 0;

    const trxMatch =
      text.match(/(?:TrxID|TxnId|TRX|TxID|Transaction\s*ID)\s*[:#-]?\s*([A-Z0-9]{6,18})/i) ||
      text.match(/\b([A-Z0-9]{9,12})\b/);
    const trx = trxMatch ? trxMatch[1].toUpperCase() : '';

    const senderMatch =
      text.match(/(?:from|sender|ac|number|মোবাইল)\s*[:#-]?\s*(?:\+?88)?(01\d{9})/i) ||
      text.match(/(?:\+?88)?(01[3-9]\d{8})/);
    const sender = senderMatch ? normalizeBdPhone(senderMatch[1]) : '';

    const refMatch =
      text.match(
        /(?:Ref(?:erence)?|Bill\s*(?:ID|Code|No)|Account(?:\s*No)?|Customer\s*ID|Client\s*ID|রেফারেন্স)\s*[:#-]?\s*(?:BILL-)?([A-Za-z0-9_-]{3,24})/i
      ) || text.match(/\b(\d{6,9})\b/);
    const ref = refMatch ? refMatch[1].trim() : '';

    return { provider, amount, trx, sender, ref };
  }

  // Safe MikroTik secret enable: ONLY writes disabled=no if secret is currently disabled.
  // Never alters profile, password, comments, firewall, queues, scripts, or other billing portals.
  async function unblockMikrotikClient(
    identifiers: string[],
    explicitCfg?: EffectiveMtConfig
  ): Promise<boolean> {
    const cleanIds = Array.from(
      new Set(
        identifiers
          .flatMap((v) => {
            const s = String(v || '').trim();
            return s.toUpperCase().startsWith('BILL-') ? [s, s.slice(5)] : [s];
          })
          .filter(Boolean)
      )
    );
    if (cleanIds.length === 0) return false;

    const cfg: EffectiveMtConfig | undefined =
      explicitCfg && explicitCfg.host && explicitCfg.pass
        ? explicitCfg
        : routerConfig.host && routerConfig.pass
        ? routerConfig
        : smsStore.mtConfig && smsStore.mtConfig.host && smsStore.mtConfig.pass
        ? smsStore.mtConfig
        : undefined;

    if (!cfg || !cfg.host || !cfg.pass) return false;

    const matchesSecret = (s: any) =>
      cleanIds.some(
        (id) =>
          String(s.name || '').trim().toLowerCase() === id.toLowerCase() ||
          String(s.comment || '').toLowerCase().includes(id.toLowerCase())
      );

    try {
      if (cfg.protocol === 'rest') {
        const secrets = await queryMikrotikRest(
          cfg.host,
          cfg.port,
          cfg.user,
          cfg.pass,
          cfg.useSsl,
          '/ppp/secret'
        );
        const list = Array.isArray(secrets) ? secrets : [];
        const found = list.find(matchesSecret);
        if (found && found['.id']) {
          const isCurrentlyDisabled =
            found.disabled === true || found.disabled === 'true' || found.disabled === 'yes';
          if (!isCurrentlyDisabled) {
            return true; // Already enabled; zero router write needed
          }
          await queryMikrotikRest(
            cfg.host,
            cfg.port,
            cfg.user,
            cfg.pass,
            cfg.useSsl,
            `/ppp/secret/${found['.id']}`,
            'PATCH',
            { disabled: false }
          );
          return true;
        }
      } else {
        const mtClient = new MikroTikApiClient();
        await mtClient.connect(cfg.host, cfg.port, cfg.useSsl, 5000);
        await mtClient.login(cfg.user, cfg.pass);
        const allSecrets = await mtClient.execute(['/ppp/secret/print']).catch(() => []);
        const found = allSecrets.find(matchesSecret);
        if (found && found['.id']) {
          const isCurrentlyDisabled = found.disabled === 'true' || found.disabled === 'yes';
          if (!isCurrentlyDisabled) {
            mtClient.close();
            return true; // Already enabled; zero router write needed
          }
          await mtClient.execute(['/ppp/secret/set', `=.id=${found['.id']}`, '=disabled=no']);
          mtClient.close();
          return true;
        }
        mtClient.close();
      }
    } catch (e: any) {
      console.warn('Auto router unblock notice:', e.message);
    }
    return false;
  }

  // Sync portal client directory, gateway token, router config, and real PGW/SMS config
  app.get('/api/sms-webhook/config', (_req, res) => {
    res.json({
      ok: true,
      gatewayKey: smsStore.gatewayKey,
      clientCount: smsStore.clients.length,
      hasRouterConfig: Boolean(
        (routerConfig.host && routerConfig.pass) ||
          (smsStore.mtConfig?.host && smsStore.mtConfig?.pass)
      ),
      safeSharedRouter: routerConfig.safeSharedRouter !== false,
      eventsCount: smsStore.events.length,
      unconsumedCount: smsStore.events.filter((e) => !e.consumed).length,
    });
  });

  app.post('/api/sms-webhook/config', (req, res) => {
    const { gatewayKey, clients, mt, pay } = req.body || {};
    if (typeof gatewayKey === 'string' && gatewayKey.trim()) {
      smsStore.gatewayKey = gatewayKey.trim();
    }
    if (Array.isArray(clients)) {
      smsStore.clients = clients
        .filter((c: any) => c && (c.id || c.user))
        .map((c: any) => ({
          id: String(c.id || '').trim(),
          user: String(c.user || '').trim(),
          name: String(c.name || '').trim(),
          mobile: normalizeBdPhone(c.mobile),
          pkg: String(c.pkg || ''),
          pkgPrice: Number(c.pkgPrice || 0),
        }));
    }
    if (mt && mt.host && mt.pass) {
      const parsedMt = {
        host: String(mt.host).trim(),
        port: Number(mt.port) || 8728,
        user: String(mt.user || 'admin').trim(),
        pass: String(mt.pass),
        protocol: (mt.protocol === 'rest' ? 'rest' : 'api') as 'api' | 'rest',
        useSsl: Boolean(mt.useSsl),
        safeSharedRouter: mt.safeSharedRouter !== false,
      };
      smsStore.mtConfig = parsedMt;
      routerConfig.host = parsedMt.host;
      routerConfig.port = parsedMt.port;
      routerConfig.user = parsedMt.user;
      routerConfig.pass = parsedMt.pass;
      routerConfig.protocol = parsedMt.protocol;
      routerConfig.useSsl = parsedMt.useSsl;
      routerConfig.safeSharedRouter = parsedMt.safeSharedRouter;
    }
    if (pay && typeof pay === 'object') {
      const pc = smsStore.paymentConfig;
      if (pay.bkash) pc.merchantNumber = String(pay.bkash).trim();
      if (pay.biller || pay.merchant) pc.billerName = String(pay.biller || pay.merchant).trim();
      if (pay.bkashAppKey !== undefined) pc.bkashAppKey = String(pay.bkashAppKey).trim();
      if (pay.bkashAppSecret !== undefined) pc.bkashAppSecret = String(pay.bkashAppSecret).trim();
      if (pay.bkashUsername !== undefined) pc.bkashUsername = String(pay.bkashUsername).trim();
      if (pay.bkashPassword !== undefined) pc.bkashPassword = String(pay.bkashPassword).trim();
      if (pay.bkashSandbox !== undefined) pc.bkashSandbox = Boolean(pay.bkashSandbox);
      if (pay.smsProvider !== undefined) pc.smsProvider = pay.smsProvider;
      if (pay.smsApiUrl !== undefined) pc.smsApiUrl = String(pay.smsApiUrl).trim();
      if (pay.smsApiKey !== undefined) pc.smsApiKey = String(pay.smsApiKey).trim();
      if (pay.smsSenderId !== undefined) pc.smsSenderId = String(pay.smsSenderId).trim();
    }
    saveSmsStore(smsStore);
    res.json({
      ok: true,
      gatewayKey: smsStore.gatewayKey,
      clientCount: smsStore.clients.length,
    });
  });

  // Fetch SMS bridge events (both pending & processed)
  app.get('/api/sms-webhook/events', (_req, res) => {
    res.json({
      ok: true,
      events: smsStore.events.slice(0, 150),
      unconsumedCount: smsStore.events.filter((e) => !e.consumed).length,
    });
  });

  // Check real SMS payment confirmation for a specific Customer Bill ID / Username
  app.get('/api/sms-webhook/client-status/:clientId', (req, res) => {
    const cid = String(req.params.clientId || '').trim().toLowerCase();
    const userQ = String(req.query.user || '').trim().toLowerCase();
    const trxQ = String(req.query.trx || '').trim().toUpperCase();
    const matchingEvents = smsStore.events.filter((ev) => {
      if (trxQ && ev.trx === trxQ) return true;
      const evCid = String(ev.matchedClientId || '').trim().toLowerCase();
      const evRef = String(ev.ref || '').trim().toLowerCase().replace(/^bill-/, '');
      return (
        (cid && (evCid === cid || evRef === cid)) ||
        (userQ && (evCid === userQ || evRef === userQ))
      );
    });
    res.json({
      ok: true,
      events: matchingEvents.slice(0, 20),
      unconsumedEvents: matchingEvents.filter((e) => !e.consumed),
    });
  });

  // Mark SMS events as consumed once Billing Portal merges them into db
  app.post('/api/sms-webhook/ack', (req, res) => {
    const ids: string[] = Array.isArray(req.body?.eventIds) ? req.body.eventIds : [];
    if (ids.length > 0) {
      const idSet = new Set(ids);
      smsStore.events = smsStore.events.map((e) =>
        idSet.has(e.id) ? { ...e, consumed: true } : e
      );
      saveSmsStore(smsStore);
    }
    res.json({ ok: true, acknowledged: ids.length });
  });

  // Shared handler for incoming bKash/Nagad merchant SMS notifications (supports POST & GET webhooks)
  const handleIncomingSmsWebhook = async (req: express.Request, res: express.Response) => {
    const src = req.method === 'GET' ? req.query : req.body || {};
    const incomingKey = String(
      req.headers['x-gateway-key'] ||
        req.query.key ||
        req.query.token ||
        src?.key ||
        src?.token ||
        ''
    ).trim();

    if (smsStore.gatewayKey && incomingKey && incomingKey !== smsStore.gatewayKey) {
      res.status(401).json({ ok: false, error: 'Invalid SMS Gateway token key' });
      return;
    }

    const rawText = String(
      src?.smsText || src?.message || src?.text || src?.sms || src?.body || ''
    ).trim();
    const parsed = rawText
      ? parseBkashSms(rawText)
      : { provider: 'bKash' as const, amount: 0, trx: '', sender: '', ref: '' };

    const trx = String(src?.trx || parsed.trx || '')
      .trim()
      .toUpperCase();
    const amount = Number(src?.amount ?? parsed.amount ?? 0);
    const sender = normalizeBdPhone(String(src?.sender || src?.from || parsed.sender || ''));
    const ref = String(src?.ref || src?.billId || parsed.ref || '')
      .trim()
      .replace(/^BILL-/i, '');
    const provider: 'bKash' | 'Nagad' | 'SMS' =
      src?.provider === 'Nagad'
        ? 'Nagad'
        : src?.provider === 'bKash'
        ? 'bKash'
        : parsed.provider;

    if (!trx || amount <= 0) {
      res.status(400).json({
        ok: false,
        error: 'Could not extract valid TrxID and Amount from SMS. Include TrxID and Tk amount.',
      });
      return;
    }

    // Prevent duplicate TrxID processing
    const duplicate = smsStore.events.find((e) => e.trx === trx);
    if (duplicate) {
      res.json({
        ok: true,
        duplicate: true,
        matched: duplicate.status === 'matched',
        routerActivated: duplicate.routerActivated,
        event: duplicate,
        message: `TrxID ${trx} already received earlier.`,
      });
      return;
    }

    // Match subscriber in persisted directory even when admin browser is closed
    const refLower = ref.toLowerCase();
    const rawLower = rawText.toLowerCase();
    const matchedClient =
      smsStore.clients.find(
        (c) =>
          (refLower &&
            (c.id.toLowerCase() === refLower || c.user.toLowerCase() === refLower)) ||
          (sender && c.mobile && c.mobile === sender)
      ) ||
      smsStore.clients.find(
        (c) =>
          (c.id && rawLower.includes(c.id.toLowerCase())) ||
          (c.user && c.user.length >= 4 && rawLower.includes(c.user.toLowerCase()))
      );

    let routerActivated = false;
    if (matchedClient) {
      routerActivated = await unblockMikrotikClient(
        [matchedClient.id, matchedClient.user],
        resolveMtConfig(req)
      );
    } else if (ref) {
      routerActivated = await unblockMikrotikClient([ref], resolveMtConfig(req));
    }

    const nowIso = new Date().toISOString();
    const newEvent: StoredSmsEvent = {
      id: 'SMS_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      receivedAt: nowIso,
      date: nowIso.slice(0, 10),
      provider,
      trx,
      amount,
      sender,
      ref: ref || matchedClient?.id || '',
      rawText: rawText || `${provider} Tk ${amount} TrxID ${trx}${ref ? ' Ref ' + ref : ''}`,
      matchedClientId: matchedClient?.id,
      matchedClientName: matchedClient?.name,
      status: matchedClient ? 'matched' : 'unmatched',
      routerActivated,
      consumed: false,
    };

    smsStore.events = [newEvent, ...smsStore.events].slice(0, 300);
    saveSmsStore(smsStore);

    res.json({
      ok: true,
      matched: Boolean(matchedClient),
      routerActivated,
      event: newEvent,
      message: matchedClient
        ? `Matched ${matchedClient.name} (${matchedClient.id}). ${
            routerActivated ? 'MikroTik line enabled immediately!' : 'Queued for portal billing sync.'
          }`
        : `Captured TrxID ${trx} (Tk ${amount}) — awaiting Bill ID match in portal.`,
    });
  };

  app.post('/api/sms-webhook', handleIncomingSmsWebhook);
  app.get('/api/sms-webhook', handleIncomingSmsWebhook);
  app.post('/api/bkash/sms-webhook', handleIncomingSmsWebhook);
  app.get('/api/bkash/sms-webhook', handleIncomingSmsWebhook);

  // ==========================================
  // 100% Real-Based bKash PGW + Real SMS OTP + Real Merchant SMS Bridge Verification
  // ==========================================
  interface ActiveOtpSession {
    paymentId: string;
    billId: string;
    user: string;
    amount: number;
    mobile: string;
    clientName: string;
    otp: string;
    attempts: number;
    createdAt: number;
    verified: boolean;
  }

  interface PendingPgwSession {
    paymentID: string;
    idToken: string;
    billId: string;
    user: string;
    amount: number;
    clientName: string;
    mobile: string;
    createdAt: number;
    completed?: boolean;
    trxID?: string;
    routerUnblocked?: boolean;
  }

  const activeOtpSessions = new Map<string, ActiveOtpSession>();
  const pendingPgwSessions = new Map<string, PendingPgwSession>();

  const isPgwConfigured = () => {
    const p = smsStore.paymentConfig;
    return Boolean(p.bkashAppKey && p.bkashAppSecret && p.bkashUsername && p.bkashPassword);
  };

  const isSmsOtpConfigured = () => {
    const p = smsStore.paymentConfig;
    return Boolean(
      p.smsProvider &&
        p.smsProvider !== 'none' &&
        p.smsApiKey &&
        (p.smsProvider !== 'custom' || p.smsApiUrl)
    );
  };

  async function sendRealSms(toMobile: string, message: string): Promise<void> {
    const p = smsStore.paymentConfig;
    const msisdn = toMobile.startsWith('88') ? toMobile : `88${toMobile}`;
    if (p.smsProvider === 'bulksmsbd') {
      const url = `https://bulksmsbd.net/api/smsapi?api_key=${encodeURIComponent(
        p.smsApiKey
      )}&type=text&number=${encodeURIComponent(msisdn)}&senderid=${encodeURIComponent(
        p.smsSenderId || 'AMENA'
      )}&message=${encodeURIComponent(message)}`;
      const r = await fetch(url);
      const txt = await r.text();
      if (!r.ok) throw new Error(`BulkSMSBD HTTP ${r.status}: ${txt}`);
      try {
        const j = JSON.parse(txt);
        if (j.response_code && Number(j.response_code) !== 202) {
          throw new Error(j.error_message || `SMS API rejected (${j.response_code})`);
        }
      } catch (e: any) {
        if (e.message && !e.message.includes('JSON')) throw e;
      }
      return;
    }

    if (p.smsProvider === 'greenweb') {
      const params = new URLSearchParams({
        token: p.smsApiKey,
        to: msisdn,
        message,
      });
      const r = await fetch('https://api.bdbulksms.net/api.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const txt = await r.text();
      if (!r.ok || txt.toLowerCase().includes('error')) {
        throw new Error(`GreenWeb SMS failed: ${txt}`);
      }
      return;
    }

    if (p.smsProvider === 'custom' && p.smsApiUrl) {
      const targetUrl = p.smsApiUrl
        .replace(/\{to\}/g, encodeURIComponent(msisdn))
        .replace(/\{message\}/g, encodeURIComponent(message))
        .replace(/\{apiKey\}/g, encodeURIComponent(p.smsApiKey || ''))
        .replace(/\{senderId\}/g, encodeURIComponent(p.smsSenderId || 'AMENA'));
      const useGet = targetUrl !== p.smsApiUrl;
      const r = await fetch(
        targetUrl,
        useGet
          ? { method: 'GET' }
          : {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(p.smsApiKey ? { Authorization: `Bearer ${p.smsApiKey}` } : {}),
              },
              body: JSON.stringify({
                to: msisdn,
                message,
                api_key: p.smsApiKey,
                sender_id: p.smsSenderId || 'AMENA',
              }),
            }
      );
      if (!r.ok) {
        const errBody = await r.text().catch(() => '');
        throw new Error(`SMS Gateway HTTP ${r.status}: ${errBody || r.statusText}`);
      }
      return;
    }

    throw new Error('No real SMS OTP provider configured.');
  }

  function getBkashBaseUrl() {
    return smsStore.paymentConfig.bkashSandbox
      ? 'https://tokenized.sandbox.bka.sh/v1.2.0-beta'
      : 'https://tokenized.pay.bka.sh/v1.2.0-beta';
  }

  async function grantBkashToken(): Promise<string> {
    const p = smsStore.paymentConfig;
    const base = getBkashBaseUrl();
    const r = await fetch(`${base}/tokenized/checkout/token/grant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        username: p.bkashUsername,
        password: p.bkashPassword,
      },
      body: JSON.stringify({
        app_key: p.bkashAppKey,
        app_secret: p.bkashAppSecret,
      }),
    });
    const data: any = await r.json();
    if (!r.ok || !data?.id_token) {
      throw new Error(data?.statusMessage || data?.msg || 'bKash token grant failed');
    }
    return data.id_token;
  }

  // Safe capabilities endpoint (never exposes secrets)
  app.get('/api/payment/capabilities', (_req, res) => {
    res.json({
      ok: true,
      pgwConfigured: isPgwConfigured(),
      pgwSandbox: Boolean(smsStore.paymentConfig.bkashSandbox),
      smsOtpConfigured: isSmsOtpConfigured(),
      smsProvider: smsStore.paymentConfig.smsProvider,
      smsBridgeActive: true,
      merchantNumber: smsStore.paymentConfig.merchantNumber,
      billerName: smsStore.paymentConfig.billerName,
    });
  });

  // 1. Start Payment: Real bKash PGW OR Real SMS OTP OR Real Merchant Reference Bridge (Zero Fake OTP!)
  app.post('/api/bkash/create-payment', async (req, res) => {
    const { billId, user, amount, mobile, clientName, callbackOrigin } = req.body || {};
    if (!billId || !amount || !mobile) {
      res.status(400).json({ ok: false, error: 'billId, amount, and mobile are required' });
      return;
    }

    const cleanMobile = normalizeBdPhone(mobile);
    if (!/^01\d{9}$/.test(cleanMobile)) {
      res.status(400).json({ ok: false, error: 'সঠিক ১১ ডিজিটের বিকাশ নম্বর দিন (01XXXXXXXXX)' });
      return;
    }

    const numAmount = Number(amount);
    if (!(numAmount > 0)) {
      res.status(400).json({ ok: false, error: 'Invalid payment amount' });
      return;
    }

    // Mode 1: Real Official bKash Tokenized Checkout API (bKash handles real SMS OTP + PIN directly)
    if (isPgwConfigured()) {
      try {
        const idToken = await grantBkashToken();
        const base = getBkashBaseUrl();
        const origin =
          String(callbackOrigin || '').trim() ||
          `${req.protocol}://${req.get('host')}`;
        const callbackURL = `${origin.replace(/\/$/, '')}/api/bkash/callback`;

        const createRes = await fetch(`${base}/tokenized/checkout/create`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: idToken,
            'X-APP-Key': smsStore.paymentConfig.bkashAppKey,
          },
          body: JSON.stringify({
            mode: '0011',
            payerReference: String(billId).trim(),
            callbackURL,
            amount: String(numAmount),
            currency: 'BDT',
            intent: 'sale',
            merchantInvoiceNumber: `${billId}-${Date.now()}`,
          }),
        });
        const data: any = await createRes.json();
        if (!createRes.ok || !data?.bkashURL || !data?.paymentID) {
          throw new Error(data?.statusMessage || 'Failed to initiate bKash PGW payment');
        }

        pendingPgwSessions.set(data.paymentID, {
          paymentID: data.paymentID,
          idToken,
          billId: String(billId).trim(),
          user: String(user || billId).trim(),
          amount: numAmount,
          clientName: clientName || `Subscriber ${billId}`,
          mobile: cleanMobile,
          createdAt: Date.now(),
        });

        res.json({
          ok: true,
          mode: 'pgw',
          paymentId: data.paymentID,
          bkashURL: data.bkashURL,
          message: 'Redirecting to official bKash Tokenized Checkout...',
        });
        return;
      } catch (err: any) {
        res.status(502).json({ ok: false, error: `bKash PGW Error: ${err.message}` });
        return;
      }
    }

    // Mode 2: Real SMS Gateway OTP (sends actual SMS to customer's mobile; NEVER returns OTP in JSON!)
    if (isSmsOtpConfigured()) {
      const otp = String(crypto.randomInt(100000, 999999));
      const paymentId = 'OTP_' + Date.now().toString(36).toUpperCase() + '_' + crypto.randomBytes(3).toString('hex').toUpperCase();
      try {
        await sendRealSms(
          cleanMobile,
          `${smsStore.paymentConfig.billerName || 'AMENA HOLDINGS'} Bill Pay OTP: ${otp}. Bill ID: ${billId}, Amount: Tk ${numAmount}. Valid 5 min.`
        );
      } catch (err: any) {
        res.status(502).json({
          ok: false,
          error: `Real SMS OTP send failed: ${err.message}`,
        });
        return;
      }

      activeOtpSessions.set(paymentId, {
        paymentId,
        billId: String(billId).trim(),
        user: String(user || billId).trim(),
        amount: numAmount,
        mobile: cleanMobile,
        clientName: clientName || `Subscriber ${billId}`,
        otp,
        attempts: 0,
        createdAt: Date.now(),
        verified: false,
      });

      res.json({
        ok: true,
        mode: 'sms-otp',
        paymentId,
        billId: String(billId).trim(),
        amount: numAmount,
        mobile: cleanMobile,
        message: `${cleanMobile} নম্বরে আসল SMS ভেরিফিকেশন কোড (OTP) পাঠানো হয়েছে।`,
      });
      return;
    }

    // Mode 3: Neither PGW nor SMS OTP API configured -> Honest Real Merchant SMS Reference Flow (NO fake OTP!)
    res.json({
      ok: true,
      mode: 'sms-bridge-ref',
      billId: String(billId).trim(),
      amount: numAmount,
      mobile: cleanMobile,
      merchantNumber: smsStore.paymentConfig.merchantNumber,
      billerName: smsStore.paymentConfig.billerName,
      message:
        'Official bKash PGW / SMS OTP API not configured. Complete real bKash Payment / Pay Bill with your Reference Bill Code and verify via live Merchant SMS Bridge.',
    });
  });

  // Official bKash PGW Callback (called by bKash server after real customer OTP + PIN confirmation)
  app.get('/api/bkash/callback', async (req, res) => {
    const paymentID = String(req.query.paymentID || '').trim();
    const status = String(req.query.status || '').trim().toLowerCase();

    if (!paymentID || status !== 'success') {
      res.redirect(`/#billing?bkashStatus=${encodeURIComponent(status || 'failed')}`);
      return;
    }

    const sess = pendingPgwSessions.get(paymentID);
    if (!sess) {
      res.redirect('/#billing?bkashStatus=expired');
      return;
    }

    try {
      const base = getBkashBaseUrl();
      const execRes = await fetch(`${base}/tokenized/checkout/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: sess.idToken,
          'X-APP-Key': smsStore.paymentConfig.bkashAppKey,
        },
        body: JSON.stringify({ paymentID }),
      });
      const data: any = await execRes.json();
      if (!execRes.ok || data?.transactionStatus !== 'Completed' || !data?.trxID) {
        res.redirect(
          `/#billing?bkashStatus=failed&msg=${encodeURIComponent(data?.statusMessage || 'Execution failed')}`
        );
        return;
      }

      const realTrxId = String(data.trxID).toUpperCase();
      const paidAmount = Number(data.amount || sess.amount);
      const routerUnblocked = await unblockMikrotikClient([sess.user, sess.billId]);

      sess.completed = true;
      sess.trxID = realTrxId;
      sess.routerUnblocked = routerUnblocked;

      const nowIso = new Date().toISOString();
      if (!smsStore.events.some((e) => e.trx === realTrxId)) {
        const pgwEvent: StoredSmsEvent = {
          id: 'PGW_' + Date.now().toString(36),
          receivedAt: nowIso,
          date: nowIso.slice(0, 10),
          provider: 'bKash',
          trx: realTrxId,
          amount: paidAmount,
          sender: data.customerMsisdn ? normalizeBdPhone(data.customerMsisdn) : sess.mobile,
          ref: sess.billId,
          rawText: `Official bKash PGW Completed TrxID ${realTrxId} Tk ${paidAmount} Ref ${sess.billId}`,
          matchedClientId: sess.billId,
          matchedClientName: sess.clientName,
          status: 'matched',
          routerActivated: routerUnblocked,
          consumed: false,
        };
        smsStore.events = [pgwEvent, ...smsStore.events].slice(0, 300);
        saveSmsStore(smsStore);
      }

      res.redirect(
        `/#billing?bkashStatus=success&paymentID=${encodeURIComponent(paymentID)}&trxID=${encodeURIComponent(
          realTrxId
        )}&billId=${encodeURIComponent(sess.billId)}&amount=${encodeURIComponent(String(paidAmount))}`
      );
    } catch (err: any) {
      res.redirect(`/#billing?bkashStatus=failed&msg=${encodeURIComponent(err.message)}`);
    }
  });

  // 2. Strictly Verify Real SMS OTP (NO regex bypass, strict 5-min expiry & attempt cap)
  app.post('/api/bkash/verify-otp', (req, res) => {
    const { paymentId, otp } = req.body || {};
    if (!paymentId || !otp) {
      res.status(400).json({ ok: false, error: 'paymentId and otp required' });
      return;
    }

    const session = activeOtpSessions.get(String(paymentId));
    if (!session) {
      res.status(404).json({ ok: false, error: 'OTP session expired or invalid. Please request a new OTP.' });
      return;
    }

    if (Date.now() - session.createdAt > 5 * 60 * 1000) {
      activeOtpSessions.delete(String(paymentId));
      res.status(410).json({ ok: false, error: 'OTP expired (5 minutes elapsed). Please request again.' });
      return;
    }

    session.attempts += 1;
    if (session.attempts > 5) {
      activeOtpSessions.delete(String(paymentId));
      res.status(429).json({ ok: false, error: 'Too many invalid OTP attempts. Start over.' });
      return;
    }

    if (String(otp).trim() !== session.otp) {
      res.status(400).json({
        ok: false,
        error: `ভুল OTP কোড। অনুগ্রহ করে ফোনে আসা ৬ ডিজিটের আসল কোড দিন (${5 - session.attempts} tries left).`,
      });
      return;
    }

    session.verified = true;
    res.json({
      ok: true,
      paymentId,
      message: 'OTP verified successfully! Now enter your real bKash TrxID or wait for Merchant SMS confirmation.',
    });
  });

  // 3. Verify Real bKash Payment against Live Merchant SMS Webhook Store (Zero Synthetic TrxID!)
  app.post('/api/bkash/verify-trx', async (req, res) => {
    const { paymentId, trxId, billId, user, amount, mobile } = req.body || {};
    const cleanTrx = String(trxId || '').trim().toUpperCase();
    const resolvedBillId = String(billId || '').trim();
    const resolvedUser = String(user || resolvedBillId).trim();

    if (paymentId) {
      const otpSess = activeOtpSessions.get(String(paymentId));
      if (!otpSess || !otpSess.verified) {
        res.status(403).json({
          ok: false,
          error: 'OTP verification has not been completed for this session.',
        });
        return;
      }
    }

    if (!cleanTrx || !/^[A-Z0-9]{6,20}$/.test(cleanTrx)) {
      res.status(400).json({
        ok: false,
        error: 'অনুগ্রহ করে বিকাশের আসল Transaction ID (TrxID) লিখুন (কমপক্ষে ৬ অক্ষর)।',
      });
      return;
    }

    // Look for a REAL SMS webhook event captured from the Merchant SIM mobile
    const matchedSms = smsStore.events.find(
      (ev) =>
        ev.trx === cleanTrx ||
        (!ev.consumed &&
          resolvedBillId &&
          (ev.matchedClientId === resolvedBillId ||
            ev.ref.replace(/^BILL-/i, '') === resolvedBillId) &&
          Number(ev.amount) >= Number(amount || 0))
    );

    if (matchedSms) {
      const cfg = resolveMtConfig(req);
      const routerUnblocked =
        matchedSms.routerActivated ||
        (await unblockMikrotikClient([resolvedUser, resolvedBillId], cfg));

      matchedSms.matchedClientId = matchedSms.matchedClientId || resolvedBillId;
      matchedSms.routerActivated = routerUnblocked;
      matchedSms.status = 'matched';
      matchedSms.consumed = true;
      saveSmsStore(smsStore);

      if (paymentId) activeOtpSessions.delete(String(paymentId));

      res.json({
        ok: true,
        verified: true,
        status: 'Paid',
        trxId: matchedSms.trx,
        amount: matchedSms.amount || Number(amount || 0),
        date: matchedSms.date || new Date().toISOString().slice(0, 10),
        time: matchedSms.receivedAt.slice(11, 19),
        routerUnblocked,
        message: `বিকাশ পেমেন্ট (${matchedSms.trx}) Merchant SMS Bridge দ্বারা যাচাই সম্পন্ন! আপনার লাইন সক্রিয় হয়েছে।`,
      });
      return;
    }

    // Not yet received in SMS Bridge -> honest Pending state (NEVER fake success!)
    if (paymentId) activeOtpSessions.delete(String(paymentId));
    res.json({
      ok: true,
      verified: false,
      status: 'Pending',
      trxId: cleanTrx,
      amount: Number(amount || 0),
      mobile: normalizeBdPhone(mobile),
      date: new Date().toISOString().slice(0, 10),
      time: new Date().toISOString().slice(11, 19),
      routerUnblocked: false,
      message: `TrxID ${cleanTrx} জমা হয়েছে (Pending)। মার্চেন্ট সিমে বিকাশ SMS আসা মাত্রই বা এডমিন যাচাই করলে লাইন অটো চালু হবে।`,
    });
  });

  // ==========================================
  // MikroTik API Protocol: All Sources Table Data (Real RouterOS Only)
  // ==========================================
  app.get('/api/mikrotik/all-sources', async (req, res) => {
    const cfg = resolveMtConfig(req);
    if (!cfg.host || !cfg.pass) {
      res.json({
        ok: false,
        isReal: false,
        error: 'MikroTik credentials are not configured.',
        activeSessions: [],
        secrets: [],
        queues: [],
        interfaces: [],
      });
      return;
    }

    try {
      if (cfg.protocol === 'rest') {
        const [actives, secrets, queues, interfaces, identity] = await Promise.all([
          queryMikrotikRest(cfg.host, cfg.port, cfg.user, cfg.pass, cfg.useSsl, '/ppp/active').catch(() => []),
          queryMikrotikRest(cfg.host, cfg.port, cfg.user, cfg.pass, cfg.useSsl, '/ppp/secret').catch(() => []),
          queryMikrotikRest(cfg.host, cfg.port, cfg.user, cfg.pass, cfg.useSsl, '/queue/simple').catch(() => []),
          queryMikrotikRest(cfg.host, cfg.port, cfg.user, cfg.pass, cfg.useSsl, '/interface').catch(() => []),
          queryMikrotikRest(cfg.host, cfg.port, cfg.user, cfg.pass, cfg.useSsl, '/system/identity').catch(() => ({
            name: 'MikroTik',
          })),
        ]);

        res.json({
          ok: true,
          isReal: true,
          identity: identity.name || 'MikroTik',
          activeSessions: (Array.isArray(actives) ? actives : []).map((x: any) => ({
            id: x['.id'],
            name: x.name,
            service: x.service || 'pppoe',
            callerId: x['caller-id'] || '',
            address: x.address || '',
            uptime: x.uptime || '',
            bytesIn: Number(x['bytes-in'] || 0),
            bytesOut: Number(x['bytes-out'] || 0),
            nasIp: cfg.host,
            nasName: identity.name || 'MikroTik',
          })),
          secrets: (Array.isArray(secrets) ? secrets : []).map((x: any) => ({
            id: x['.id'],
            name: x.name,
            password: x.password,
            profile: x.profile,
            service: x.service || 'pppoe',
            disabled: x.disabled === 'true' || x.disabled === true,
            comment: x.comment || '',
            lastLoggedOut: x['last-logged-out'] || '',
          })),
          queues: (Array.isArray(queues) ? queues : []).map((q: any) => ({
            id: q['.id'],
            name: q.name,
            target: q.target,
            maxLimit: q['max-limit'],
            bytes: q.bytes,
          })),
          interfaces: (Array.isArray(interfaces) ? interfaces : []).map((i: any) => ({
            id: i['.id'],
            name: i.name,
            type: i.type,
            running: i.running === 'true' || i.running === true,
            disabled: i.disabled === 'true' || i.disabled === true,
          })),
        });
      } else {
        const client = new MikroTikApiClient();
        await client.connect(cfg.host, cfg.port, cfg.useSsl, 5000);
        await client.login(cfg.user, cfg.pass);

        const [actives, secrets, queues, interfaces, identityRes] = await Promise.all([
          client.execute(['/ppp/active/print']).catch(() => []),
          client.execute(['/ppp/secret/print']).catch(() => []),
          client.execute(['/queue/simple/print']).catch(() => []),
          client.execute(['/interface/print']).catch(() => []),
          client.execute(['/system/identity/print']).catch(() => []),
        ]);
        client.close();
        const identityName = identityRes[0]?.name || 'MikroTik';

        res.json({
          ok: true,
          isReal: true,
          identity: identityName,
          activeSessions: actives.map((x) => ({
            id: x['.id'],
            name: x.name,
            service: x.service || 'pppoe',
            callerId: x['caller-id'] || '',
            address: x.address || '',
            uptime: x.uptime || '',
            bytesIn: Number(x['bytes-in'] || 0),
            bytesOut: Number(x['bytes-out'] || 0),
            nasIp: cfg.host,
            nasName: identityName,
          })),
          secrets: secrets.map((x) => ({
            id: x['.id'],
            name: x.name,
            password: x.password,
            profile: x.profile,
            service: x.service || 'pppoe',
            disabled: x.disabled === 'true',
            comment: x.comment || '',
            lastLoggedOut: x['last-logged-out'] || '',
          })),
          queues: queues.map((q) => ({
            id: q['.id'],
            name: q.name,
            target: q.target,
            maxLimit: q['max-limit'],
            bytes: q.bytes,
          })),
          interfaces: interfaces.map((i) => ({
            id: i['.id'],
            name: i.name,
            type: i.type,
            running: i.running === 'true',
            disabled: i.disabled === 'true',
          })),
        });
      }
    } catch (err: any) {
      res.status(502).json({
        ok: false,
        isReal: false,
        error: err.message,
        activeSessions: [],
        secrets: [],
        queues: [],
        interfaces: [],
      });
    }
  });

  // Legacy endpoints compatibility (Strictly real RouterOS data)
  app.get('/mt/health', (_req, res) => {
    res.json({
      ok: routerConfig.status === 'connected',
      version: '2.0.0',
      bridge: routerConfig.host ? 'configured' : 'unconfigured',
    });
  });

  app.post('/mt/test', async (req, res) => {
    const cfg = resolveMtConfig(req);
    if (!cfg.host || !cfg.pass) {
      res.status(400).json({ ok: false, error: 'Router credentials not configured.' });
      return;
    }
    try {
      const resource = await executeMikrotikCommand(['/system/resource/print'], cfg);
      const ident = await executeMikrotikCommand(['/system/identity/print'], cfg).catch(() => []);
      res.json({
        ok: true,
        identity: ident[0]?.name || 'MikroTik',
        version: resource[0]?.version || 'v7',
        board: resource[0]?.['board-name'] || 'RouterBOARD',
      });
    } catch (e: any) {
      res.status(502).json({ ok: false, error: e.message });
    }
  });

  // Shared-Router Safe Profiles: ONLY adds missing profiles; NEVER overwrites/deletes existing profiles of other portal
  app.post('/mt/profiles', async (req, res) => {
    const cfg = resolveMtConfig(req);
    if (!cfg.host || !cfg.pass) {
      res.status(400).json({ ok: false, error: 'Router credentials not configured.' });
      return;
    }
    const profiles = Array.isArray(req.body?.profiles) ? req.body.profiles : [];
    const created: string[] = [];
    const existing: string[] = [];

    try {
      if (cfg.protocol === 'rest') {
        const cur = await queryMikrotikRest(cfg.host, cfg.port, cfg.user, cfg.pass, cfg.useSsl, '/ppp/profile');
        const curNames = new Set((Array.isArray(cur) ? cur : []).map((p: any) => p.name));
        for (const p of profiles) {
          if (!p?.name) continue;
          if (curNames.has(p.name)) {
            existing.push(p.name);
            continue;
          }
          await queryMikrotikRest(
            cfg.host,
            cfg.port,
            cfg.user,
            cfg.pass,
            cfg.useSsl,
            '/ppp/profile',
            'PUT',
            { name: p.name, 'rate-limit': p.rate || '' }
          ).catch(() => {});
          created.push(p.name);
        }
      } else {
        const client = new MikroTikApiClient();
        await client.connect(cfg.host, cfg.port, cfg.useSsl, 6000);
        await client.login(cfg.user, cfg.pass);
        const cur = await client.execute(['/ppp/profile/print']).catch(() => []);
        const curNames = new Set(cur.map((p) => p.name));
        for (const p of profiles) {
          if (!p?.name) continue;
          if (curNames.has(p.name)) {
            existing.push(p.name);
            continue;
          }
          await client
            .execute(['/ppp/profile/add', `=name=${p.name}`, ...(p.rate ? [`=rate-limit=${p.rate}`] : [])])
            .catch(() => {});
          created.push(p.name);
        }
        client.close();
      }
      res.json({ ok: true, created, existing });
    } catch (e: any) {
      res.status(502).json({ ok: false, error: e.message });
    }
  });

  // Shared-Router Safe Sync: When safeSharedRouter is enabled (default), NEVER modifies or disables
  // pre-existing secrets managed by another billing portal (without [AMENA] tag).
  app.post('/mt/sync', async (req, res) => {
    const cfg = resolveMtConfig(req);
    if (!cfg.host || !cfg.pass) {
      res.status(400).json({ ok: false, error: 'Router credentials not configured.' });
      return;
    }
    const clients = Array.isArray(req.body?.clients) ? req.body.clients : [];
    let synced = 0;
    let skippedExisting = 0;
    try {
      const client = new MikroTikApiClient();
      await client.connect(cfg.host, cfg.port, cfg.useSsl, 6000);
      await client.login(cfg.user, cfg.pass);
      const existing = await client.execute(['/ppp/secret/print']).catch(() => []);
      const existingMap = new Map(existing.map((s) => [s.name, s]));

      for (const c of clients) {
        if (!c.user) continue;
        const found = existingMap.get(c.user);
        if (found && found['.id']) {
          const isAmenaOwned = String(found.comment || '').includes('[AMENA]');
          if (cfg.safeSharedRouter && !isAmenaOwned) {
            skippedExisting++;
            continue;
          }
          const args = [
            `=name=${c.user}`,
            `=service=pppoe`,
            `=disabled=${c.disabled ? 'yes' : 'no'}`,
          ];
          if (c.pass || c.pw) args.push(`=password=${c.pass || c.pw}`);
          if (c.profile || c.pkg) args.push(`=profile=${c.profile || c.pkg}`);
          await client.execute(['/ppp/secret/set', `=.id=${found['.id']}`, ...args]).catch(() => {});
        } else {
          const args = [
            `=name=${c.user}`,
            `=service=pppoe`,
            `=disabled=${c.disabled ? 'yes' : 'no'}`,
            `=comment=[AMENA]`,
          ];
          if (c.pass || c.pw) args.push(`=password=${c.pass || c.pw}`);
          if (c.profile || c.pkg) args.push(`=profile=${c.profile || c.pkg}`);
          await client.execute(['/ppp/secret/add', ...args]).catch(() => {});
        }
        synced++;
      }
      client.close();
      res.json({ ok: synced, synced, skippedExisting, safeMode: cfg.safeSharedRouter });
    } catch (e: any) {
      res.status(502).json({ ok: false, error: e.message });
    }
  });

  app.get('/mt/monitor', async (req, res) => {
    const cfg = resolveMtConfig(req);
    if (!cfg.host || !cfg.pass) {
      res.json({ ok: false, identity: 'Not Connected', version: '—', cpu: 0, uptime: '—', mem: 0 });
      return;
    }
    try {
      const resource = await executeMikrotikCommand(['/system/resource/print'], cfg);
      const ident = await executeMikrotikCommand(['/system/identity/print'], cfg).catch(() => []);
      const r = resource[0] || {};
      const totalMem = Number(r['total-memory'] || 1);
      const freeMem = Number(r['free-memory'] || 0);
      res.json({
        ok: true,
        identity: ident[0]?.name || 'MikroTik',
        version: r.version || 'v7',
        cpu: Number(r['cpu-load'] || 0),
        uptime: r.uptime || '0s',
        mem: Math.round(((totalMem - freeMem) / totalMem) * 100),
      });
    } catch (e: any) {
      res.status(502).json({ ok: false, error: e.message });
    }
  });

  app.get('/mt/active', async (req, res) => {
    const cfg = resolveMtConfig(req);
    if (!cfg.host || !cfg.pass) {
      res.json({ active: [] });
      return;
    }
    try {
      const activeRes = await executeMikrotikCommand(['/ppp/active/print'], cfg);
      res.json({
        active: activeRes.map((x) => ({
          id: x['.id'] || '',
          name: x.name || '',
          service: x.service || 'pppoe',
          callerId: x['caller-id'] || '',
          address: x.address || '',
          uptime: x.uptime || '',
          bytesIn: Number(x['bytes-in'] || 0),
          bytesOut: Number(x['bytes-out'] || 0),
        })),
      });
    } catch {
      res.json({ active: [] });
    }
  });

  app.get('/mt/usage', async (req, res) => {
    const cfg = resolveMtConfig(req);
    if (!cfg.host || !cfg.pass) {
      res.json({ usage: {} });
      return;
    }
    try {
      const activeRes = await executeMikrotikCommand(['/ppp/active/print'], cfg);
      const today = new Date().toISOString().slice(0, 10);
      const usage: Record<string, Record<string, [number, number]>> = {};
      activeRes.forEach((x) => {
        if (x.name) {
          usage[x.name] = {
            [today]: [
              Math.round((Number(x['bytes-out'] || 0) / (1024 * 1024)) * 100) / 100,
              Math.round((Number(x['bytes-in'] || 0) / (1024 * 1024)) * 100) / 100,
            ],
          };
        }
      });
      res.json({ usage });
    } catch {
      res.json({ usage: {} });
    }
  });

  // Mount Vite middleware in development or static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');

    // Explicit PWA manifest endpoint (no-cache, proper MIME & CORS for Android WebAPK minting)
    app.get(['/manifest.webmanifest', '/manifest.json'], (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Access-Control-Allow-Origin', '*');
      const manifestPath = path.join(distDir, 'manifest.webmanifest');
      if (fs.existsSync(manifestPath)) {
        res.sendFile(manifestPath);
        return;
      }
      res.json({
        id: '/',
        name: 'AMENA HOLDINGS ISP - Billing & MikroTik CRM',
        short_name: 'AMENA ISP',
        description: 'Real-time MikroTik RouterOS & OLT Billing Portal with bKash Auto Recharge',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#1d6fa5',
        background_color: '#0c1528',
        prefer_related_applications: false,
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      });
    });

    // Never cache service worker files so installed old APKs/PWAs always pull the latest published build
    app.get(['/sw.js', '/registerSW.js'], (req, res, next) => {
      const target = path.join(distDir, req.path.replace(/^\/+/, ''));
      if (!fs.existsSync(target)) return next();
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      res.sendFile(target);
    });

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (filePath.includes(`${path.sep}assets${path.sep}`) && !base.endsWith('.html')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (base === 'index.html' || base === 'sw.js' || base.endsWith('.webmanifest')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (/\.(png|svg|ico|webp|jpg|jpeg)$/i.test(base)) {
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
          }
        },
      })
    );

    // SPA fallback ONLY for page navigation — never return index.html for missing JS/CSS/PNG assets
    app.get('*', (req, res) => {
      if (
        req.path.startsWith('/api/') ||
        req.path.startsWith('/mt/') ||
        req.path.startsWith('/assets/') ||
        /\.[a-z0-9]{1,12}$/i.test(req.path)
      ) {
        res.status(404).end('Not Found');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, () => {
    console.log(`AMENA HOLDINGS ISP CRM & Real-Time MikroTik API Server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
