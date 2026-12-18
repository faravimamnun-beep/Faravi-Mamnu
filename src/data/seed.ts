import { DatabaseState, Zone, PackagePlan } from '../types';

export const DEFAULT_BRAND_LOGO = '/assets/aistudio/icon-512_fe851f50.png';

export const LF = DEFAULT_BRAND_LOGO;

export const LM = DEFAULT_BRAND_LOGO;

export const STORAGE_KEY_LIVE = 'amena_crm_live';

export function parseUptimeToMinutes(uptime?: string): number {
  if (!uptime) return 0;
  let totalMinutes = 0;
  const weeks = uptime.match(/(\d+)\s*w/i);
  const days = uptime.match(/(\d+)\s*d/i);
  const hours = uptime.match(/(\d+)\s*h/i);
  const mins = uptime.match(/(\d+)\s*m/i);
  const secs = uptime.match(/(\d+)\s*s/i);
  if (weeks) totalMinutes += Number(weeks[1]) * 7 * 24 * 60;
  if (days) totalMinutes += Number(days[1]) * 24 * 60;
  if (hours) totalMinutes += Number(hours[1]) * 60;
  if (mins) totalMinutes += Number(mins[1]);
  if (secs && totalMinutes === 0 && Number(secs[1]) > 0) totalMinutes += 1;
  return totalMinutes;
}

export const iso = (d: Date) =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0');

export const T0 = iso(new Date());

export const addDays = (s: string, n: number) => {
  const d = new Date(s + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return iso(d);
};

export const tk = (n: number | string | undefined | null) =>
  'Tk ' + (+n! || 0).toLocaleString('en-IN');

const OUI_VENDORS: Record<string, string> = {
  '80:9F:E4': 'Tenda',
  'C8:3A:35': 'Tenda',
  'D8:32:14': 'Tenda',
  '04:95:E6': 'Tenda',
  '50:0F:F5': 'Tenda',
  'E8:65:D4': 'Tenda',
  'B4:EE:2B': 'TP-Link',
  '70:4F:57': 'TP-Link',
  'D8:47:32': 'TP-Link',
  '90:9A:4A': 'TP-Link',
  'B0:BE:76': 'TP-Link',
  '14:EB:B6': 'TP-Link',
  'AC:84:C6': 'TP-Link',
  'F4:F2:6D': 'TP-Link',
  '50:C7:BF': 'TP-Link',
  'C0:25:E9': 'TP-Link',
  'E4:95:6E': 'Netis',
  '04:8D:38': 'Netis',
  'D4:CA:6D': 'MikroTik',
  '4C:5E:0C': 'MikroTik',
  '6C:3B:6B': 'MikroTik',
  'CC:2D:E0': 'MikroTik',
  '74:4D:28': 'MikroTik',
  'DC:2C:6E': 'MikroTik',
  '48:A9:8A': 'MikroTik',
  '08:55:31': 'MikroTik',
  '2C:C8:1B': 'MikroTik',
  'B8:69:F4': 'MikroTik',
  'C4:AD:34': 'MikroTik',
  'E4:8D:8C': 'MikroTik',
  '00:0C:42': 'MikroTik',
  '90:2B:34': 'Mercusys',
  '30:B4:9E': 'Mercusys',
  '40:3F:8C': 'Mercusys',
  'C0:06:C3': 'Mercusys',
  '00:1C:F0': 'D-Link',
  'B0:C5:54': 'D-Link',
  'C8:D3:A3': 'D-Link',
  '1C:7E:E5': 'D-Link',
  '04:D4:C4': 'ASUS',
  '2C:FD:A1': 'ASUS',
  '70:8B:CD': 'ASUS',
  '00:E0:FC': 'Huawei',
  '48:46:FB': 'Huawei',
  '70:72:3C': 'Huawei',
  '84:DB:AC': 'Huawei',
  '94:04:9C': 'Cudy',
  'B0:DF:C1': 'Ruijie',
  '58:69:6C': 'Ruijie',
  '78:44:76': 'Totolink',
  '04:5E:A4': 'Totolink',
  '64:09:80': 'Xiaomi',
  '28:6C:07': 'Xiaomi',
  '74:83:C2': 'Ubiquiti',
  'F0:9F:C2': 'Ubiquiti',
  '00:1D:AA': 'DrayTek',
  '00:22:93': 'ZTE',
  '68:DB:54': 'VSOL',
  '00:E0:4C': 'Realtek / ONU',
  '00:0A:EB': 'TP-Link',
};

export function detectRouterVendor(mac?: string): string {
  if (!mac) return '—';
  const normalized = mac.trim().toUpperCase().replace(/-/g, ':');
  const prefix = normalized.slice(0, 8);
  if (OUI_VENDORS[prefix]) return OUI_VENDORS[prefix];
  return 'Generic CPE Router';
}

export function getPortalMode(): 'live' | 'demo' {
  return 'live';
}

export function setPortalMode(_mode: 'live' | 'demo') {
  try {
    localStorage.removeItem('amena_crm_demo');
    localStorage.removeItem('amena_crm_portal_mode');
  } catch {}
}

export function seedLiveDatabase(): DatabaseState {
  const Z: Zone[] = [
    'SomayBazar_Juri',
    'Juri Sadar',
    'Goalbari',
    'Fultola',
    'Sagarnal',
  ].map((n, i) => ({ id: 'z' + i, name: n, upazila: 'Juri', note: 'Operational' }));

  const PK: PackagePlan[] = [
    [20, 525],
    [30, 600],
    [40, 700],
    [50, 800],
    [70, 900],
    [100, 1200],
  ].map(([speed, price]) => ({
    id: 'p' + speed,
    name: speed + ' Mbps',
    speed,
    price,
  }));

  return {
    isLivePortal: true,
    admin: {
      id: 'admin',
      user: 'admin',
      pass: 'admin123',
      name: 'AMENA Admin',
      email: 'admin@amenaholdings.com',
      mobile: '01759668152',
      address: 'Juri Central Office, Moulvibazar, Sylhet',
      extra: [],
    },
    set: {
      logo: DEFAULT_BRAND_LOGO,
      companyName: 'AMENA HOLDINGS (ISP)',
      mt: {
        host: '192.168.88.1',
        port: '8728',
        user: 'admin',
        pass: '',
        auto: 'Yes',
        key: 'amena-secret-key-2026',
        protocol: 'api',
        useSsl: false,
        safeSharedRouter: true,
      },
      pay: {
        bkash: '01339562083',
        nagad: '01759668152',
        merchant: 'AMENA HOLDINGS (ISP)',
        prefix: 'AMN',
        due: '10',
        auto: 'Yes',
        phone: '01759668152',
        phone2: '01785795980',
        wa: '01339562083',
        email: 'support@amenaholdings.com',
        help: 'help@amenaholdings.com',
        biller: 'AMENA HOLDINGS',
        smsGatewayKey: 'amena-sms-2026',
        bkashAppKey: '',
        bkashAppSecret: '',
        bkashUsername: '',
        bkashPassword: '',
        bkashSandbox: false,
        smsProvider: 'none',
        smsApiUrl: '',
        smsApiKey: '',
        smsSenderId: '',
      },
    },
    Z,
    PK,
    RS: [],
    CL: [],
    TX: [],
    PO: [],
    OL: [],
    ON: [],
    SP: [],
    FB: [],
    CR: [],
    TK: [],
    EM: [],
    DP: ['NOC & Network', 'Field Operations', 'Accounts & Billing', 'Customer Support'].map((n, i) => ({
      id: 'd' + i,
      name: n,
    })),
    RL: [
      { id: 'rl0', name: 'NOC Engineer', perm: 'MikroTik, OLT, Network, All' },
      { id: 'rl1', name: 'Billing Officer', perm: 'Billing, Topup, Accounts, Reports' },
    ],
    AT: [],
    PY: [],
    MG: [],
    LG: [],
    PAY: [],
    BK: [],
    ACT: [],
    USG: {},
    USG_MIN: {},
  };
}

export function seedDatabase(): DatabaseState {
  return seedLiveDatabase();
}

export function normalizeClients(db: DatabaseState) {
  if (!db || !db.CL) return;
  db.CL.forEach((c) => {
    c.st = c.exp >= T0 ? 'Active' : 'Expired';
    if (c.st === 'Expired') {
      c.conn = 'Offline';
    }
  });
}

export function loadDatabase(_mode?: 'live' | 'demo'): DatabaseState {
  try {
    // Permanently purge legacy demo sandbox keys from browser storage
    localStorage.removeItem('amena_crm_demo');
    localStorage.removeItem('amena_crm_portal_mode');
  } catch {}

  try {
    const raw = localStorage.getItem(STORAGE_KEY_LIVE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.CL) && parsed.PK && parsed.set) {
        parsed.isLivePortal = true;
        parsed.admin = Object.assign(
          {
            id: 'admin',
            user: 'admin',
            pass: 'admin123',
            name: 'AMENA Admin',
            email: 'admin@amenaholdings.com',
            mobile: '01759668152',
            address: 'Juri Central Office, Moulvibazar, Sylhet',
            extra: [],
          },
          parsed.admin || {}
        );
        parsed.Z = parsed.Z || [];
        parsed.RS = parsed.RS || [];
        parsed.EM = parsed.EM || [];
        parsed.TX = parsed.TX || [];
        parsed.PO = parsed.PO || [];
        parsed.TK = parsed.TK || [];
        parsed.DP = parsed.DP || [];
        parsed.RL = parsed.RL || [];
        parsed.AT = parsed.AT || [];
        parsed.PY = parsed.PY || [];
        parsed.MG = parsed.MG || [];
        parsed.LG = parsed.LG || [];
        parsed.PAY = parsed.PAY || [];
        parsed.BK = parsed.BK || [];
        parsed.OL = parsed.OL || [];
        parsed.ON = parsed.ON || [];
        parsed.SP = parsed.SP || [];
        parsed.FB = parsed.FB || [];
        parsed.CR = parsed.CR || [];
        parsed.ACT = parsed.ACT || [];
        parsed.USG = parsed.USG || {};
        parsed.USG_MIN = parsed.USG_MIN || {};
        if (
          !parsed.set.logo ||
          parsed.set.logo.startsWith('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAQ4AAAD6') ||
          parsed.set.logo.startsWith('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAHg')
        ) {
          parsed.set.logo = DEFAULT_BRAND_LOGO;
        }
        parsed.set.pay = Object.assign(
          {
            bkash: '01339562083',
            nagad: '01759668152',
            merchant: 'AMENA HOLDINGS (ISP)',
            prefix: 'AMN',
            due: '10',
            auto: 'Yes',
            phone: '01759668152',
            phone2: '01785795980',
            wa: '01339562083',
            email: 'support@amenaholdings.com',
            help: 'help@amenaholdings.com',
            biller: 'AMENA HOLDINGS',
            smsGatewayKey: 'amena-sms-2026',
          },
          parsed.set?.pay || {}
        );
        parsed.set.mt = Object.assign(
          {
            host: '192.168.88.1',
            port: '8728',
            user: 'admin',
            pass: '',
            auto: 'Yes',
            key: 'amena-secret-key-2026',
            protocol: 'api',
            useSsl: false,
            safeSharedRouter: true,
          },
          parsed.set?.mt || {}
        );
        normalizeClients(parsed);
        return parsed;
      }
    }
  } catch (e) {
    console.error('Failed to load DB from localStorage:', e);
  }

  const db = seedLiveDatabase();
  normalizeClients(db);
  saveDatabase(db);
  return db;
}

export function saveDatabase(db: DatabaseState, _mode?: 'live' | 'demo') {
  try {
    localStorage.setItem(STORAGE_KEY_LIVE, JSON.stringify({ ...db, isLivePortal: true }));
  } catch (e) {
    console.error('Failed to save DB to localStorage:', e);
  }
}

export const generateId = (prefix: string) => {
  if (prefix === 'CL') {
    return String(Math.floor(1000000 + Math.random() * 8999999));
  }
  return prefix.toLowerCase() + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
};
