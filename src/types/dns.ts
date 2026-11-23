export type RecordType = 'A' | 'CNAME';

export interface SubdomainRecord {
  name: string;
  type: RecordType | string;
  target: string;
  cloudflareId: string | null;
  createdAt: string | null;
}

export interface StatsData {
  today: number;
  month: number;
  total: number;
}

export interface StatusResponse extends StatsData {
  success: boolean;
  domain?: string;
  turnstileEnabled?: boolean;
  used: number;
  limit: number;
  remaining: number;
  subdomains: SubdomainRecord[];
  reserved?: string[];
  message?: string;
}

export interface CaptchaResponse {
  success: boolean;
  question: string;
  token: string;
  message?: string;
}

export interface CreateResponse {
  success: boolean;
  message: string;
  subdomain: SubdomainRecord;
  warning: string | null;
  used: number;
  limit: number;
  remaining: number;
  cloudflareId: string | null;
}

export interface DeleteResponse {
  success: boolean;
  message: string;
  removed: string;
  used: number;
  limit: number;
  remaining: number;
}

export interface SyncResponse extends StatsData {
  success: boolean;
  removed: number;
  message: string;
  used: number;
  limit: number;
  remaining: number;
  subdomains: SubdomainRecord[];
}

export type DomainCheckStatus =
  | 'active'
  | 'pending'
  | 'dns_mismatch'
  | 'dead_target'
  | 'vercel_not_configured'
  | 'protected'
  | 'server_error'
  | 'unreachable'
  | 'no_certificate';

export interface DomainCheckResult {
  name: string;
  type: string;
  target: string;
  dns: {
    cname: string | null;
    addresses: string[];
  };
  http: {
    status: number | null;
    server: string | null;
    error?: string;
    certificate?: { cn: string; issuer: string } | null;
  } | null;
  status: DomainCheckStatus;
  title: string;
  message: string;
  hint: string;
  checkedAt: string;
}

export interface CheckResponse {
  success: boolean;
  check: DomainCheckResult;
  message?: string;
}
