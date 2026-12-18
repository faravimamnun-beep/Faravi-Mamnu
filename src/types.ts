export type UserRole = 'admin' | 'emp' | 'rs' | 'cl';

export type PortalMode = 'live' | 'demo';

export interface AuthSession {
  type: UserRole;
  id: string;
}

export interface Client {
  id: string;
  name: string;
  mobile: string;
  email: string;
  address: string;
  nid: string;
  zone: string;
  pkg: string;
  rs: string;
  ownerName?: string;
  clientType?: 'Retail' | 'Corporate' | 'Reseller';
  exp: string;
  bal: number;
  conn: 'Online' | 'Offline';
  user: string;
  pw: string;
  cr: string;
  st?: 'Active' | 'Expired';
  ip?: string;
  up?: string;
  callerId?: string;
  macLocked?: boolean;
  routerVendor?: string;
  lastLogout?: string;
  connPort?: string;
  nasIp?: string;
  nasName?: string;
  oltName?: string;
  oltIp?: string;
  onuPort?: string;
  onuMac?: string;
  onuPower?: string;
  onuTemp?: string;
  onuDistance?: string;
  onuUpSince?: string;
  onuLastUpdate?: string;
  onuModel?: string;
  rxBytes?: number;
  txBytes?: number;
  sessionMinutes?: number;
}

export interface Zone {
  id: string;
  name: string;
  upazila: string;
  note: string;
}

export interface PackagePlan {
  id: string;
  name: string;
  speed: number;
  price: number;
}

export interface POP {
  id: string;
  name: string;
  zone: string;
  mobile: string;
  bal: number;
}

export interface Reseller {
  id: string;
  name: string;
  mobile: string;
  email: string;
  address: string;
  zone: string;
  bal: number;
  comm: number;
  user: string;
  pass: string;
  extra?: Array<{ l: string; v: string }>;
}

export interface Transaction {
  id: string;
  date: string;
  type: 'Renewal' | 'Client Top-up' | 'Reseller Recharge' | string;
  who: string;
  wid: string; // client or reseller id
  rs: string; // 'admin' or reseller id
  amount: number;
  note: string;
}

export interface OLT {
  id: string;
  name: string;
  ip: string;
  port?: string;
  pop: string;
  ports: number;
  status: 'Up' | 'Down';
  loc: string;
  model?: string;
  ponCount?: number;
  username?: string;
  password?: string;
  protocol?: 'https' | 'http' | 'snmp';
  firmware?: string;
  detectedFirmware?: string;
  serial?: string;
  hardwareVersion?: string;
  macAddress?: string;
  cpu?: string;
  memory?: string;
  uptime?: string;
  lastChecked?: string;
  lastError?: string;
}

export interface ONU {
  id: string;
  mac: string;
  cl: string; // client id
  olt: string; // olt id
  port: string; // e.g. PON1
  rx: string; // e.g. -19.4 dBm
  status: 'Online' | 'Offline' | 'LOS';
}

export interface Splitter {
  id: string;
  name: string;
  ratio: string; // '1:2' | '1:4' | '1:8' | '1:16'
  olt: string;
  loc: string;
}

export interface FiberDistance {
  id: string;
  from: string;
  to: string;
  dist: number;
  type: 'Single mode' | 'Drop';
}

export interface CoreColor {
  id: string;
  cable: string;
  core: number;
  color: string;
  use: string;
}

export interface SupportTicket {
  id: string;
  subject: string;
  cl: string; // client id
  pr: 'Low' | 'Medium' | 'High';
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  note: string;
  reply?: string;
  date: string;
  rs?: string;
}

export interface Employee {
  id: string;
  name: string;
  mobile: string;
  role: string;
  dept: string;
  salary: number;
  user: string;
  pass: string;
}

export interface Department {
  id: string;
  name: string;
}

export interface RolePermission {
  id: string;
  name: string;
  perm: string;
}

export interface Attendance {
  id: string;
  date: string;
  emp: string;
  status: 'Present' | 'Absent' | 'Late' | 'Leave';
}

export interface Payroll {
  id: string;
  month: string;
  emp: string;
  amount: number;
  status: 'Paid' | 'Unpaid';
}

export interface MigrationRecord {
  id: string;
  date: string;
  cl: string;
  from: string;
  to: string;
}

export interface LoginLog {
  id: string;
  time: string;
  user: string;
  type: string;
  result: 'Success' | 'Failed';
}

export interface ClientPayment {
  id: string;
  date: string;
  cl: string;
  amount: number;
  method: string;
  trx: string;
  sender: string;
  ref?: string;
  status: 'Pending' | 'Paid' | 'Rejected';
}

export interface BkashStatement {
  id: string;
  date: string;
  trx: string;
  amount: number;
  ref: string;
  status: 'Unclaimed' | 'Claimed';
}

export interface MikroTikConnectionConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  protocol: 'api' | 'rest';
  useSsl: boolean;
  status?: 'connected' | 'disconnected' | 'connecting' | 'error';
  lastTested?: string;
  error?: string;
}

export interface AppSettings {
  logo?: string;
  companyName?: string;
  mt: {
    host: string;
    port: string;
    user: string;
    pass: string;
    auto: string;
    key?: string;
    protocol?: 'api' | 'rest';
    useSsl?: boolean;
    safeSharedRouter?: boolean;
  };
  pay: {
    bkash: string;
    nagad: string;
    merchant: string;
    biller: string;
    prefix: string;
    due: string;
    auto: 'Yes' | 'No';
    phone: string;
    phone2: string;
    wa: string;
    email: string;
    help: string;
    smsGatewayKey?: string;
    // Real Official bKash Tokenized Checkout PGW Credentials
    bkashAppKey?: string;
    bkashAppSecret?: string;
    bkashUsername?: string;
    bkashPassword?: string;
    bkashSandbox?: boolean;
    // Real SMS OTP Gateway (BulkSMSBD / GreenWeb / Custom HTTPS)
    smsProvider?: 'none' | 'bulksmsbd' | 'greenweb' | 'custom';
    smsApiUrl?: string;
    smsApiKey?: string;
    smsSenderId?: string;
  };
}

export interface AdminUser {
  id: string;
  user: string;
  pass: string;
  name: string;
  email: string;
  mobile: string;
  address: string;
  extra?: Array<{ l: string; v: string }>;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  date: string;
  category: 'payment' | 'client' | 'ticket' | 'migration' | 'mikrotik' | 'system';
  action: string;
  actor: string;
  targetId?: string;
  targetName?: string;
  details: string;
  amount?: number;
}

export interface DatabaseState {
  admin: AdminUser;
  set: AppSettings;
  Z: Zone[];
  PK: PackagePlan[];
  PO: POP[];
  RS: Reseller[];
  CL: Client[];
  TX: Transaction[];
  OL: OLT[];
  ON: ONU[];
  SP: Splitter[];
  FB: FiberDistance[];
  CR: CoreColor[];
  TK: SupportTicket[];
  EM: Employee[];
  DP: Department[];
  RL: RolePermission[];
  AT: Attendance[];
  PY: Payroll[];
  MG: MigrationRecord[];
  LG: LoginLog[];
  PAY: ClientPayment[];
  BK: BkashStatement[];
  ACT?: ActivityLog[];
  USG?: Record<string, Record<string, [number, number]>>;
  USG_MIN?: Record<string, Record<string, number>>;
  isLivePortal?: boolean;
}

export interface SmsWebhookEvent {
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

export interface MikroTikStats {
  identity: string;
  version: string;
  board?: string;
  cpu: number;
  uptime: string;
  mem: number;
  active: number;
  at: string;
  voltage?: number;
  temperature?: number;
  interfacesCount?: number;
  realConnected?: boolean;
}

export interface MikroTikActiveSession {
  id: string;
  name: string; // PPPoE username
  service: string;
  callerId: string; // MAC address
  address: string; // IP
  uptime: string;
  bytesIn: number;
  bytesOut: number;
  rate?: string;
}

export interface MikroTikSecret {
  name: string;
  password?: string;
  profile?: string;
  service?: string;
  disabled: boolean;
  comment?: string;
  lastLoggedOut?: string;
}
