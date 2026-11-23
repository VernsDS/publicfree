import type {
  CaptchaResponse,
  CheckResponse,
  CreateResponse,
  DeleteResponse,
  RecordType,
  StatsData,
  StatusResponse,
  SyncResponse
} from '../types/dns';

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 25000);

  try {
    const response = await fetch(path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {})
      },
      signal: controller.signal,
      cache: 'no-store'
    });

    const raw = await response.text();
    let data: (T & { success?: boolean; message?: string }) | null = null;
    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }
    }

    if (!data || typeof data !== 'object') {
      throw new Error(
        response.ok ? 'Respons server tidak valid.' : `Server mengirim error (${response.status}).`
      );
    }

    if (!response.ok || data.success === false) {
      throw new Error(data.message || `Permintaan gagal (${response.status}).`);
    }

    return data;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Permintaan timeout. Periksa koneksi lalu coba lagi.');
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

export const dnsApi = {
  getStatus: () => apiFetch<StatusResponse>('/api/status'),
  getStats: () => apiFetch<StatsData & { success: boolean }>('/api/stats'),
  getCaptcha: () => apiFetch<CaptchaResponse>('/api/captcha'),
  getSubdomains: () => apiFetch<StatusResponse>('/api/subdomains'),
  syncCloudflare: () => apiFetch<SyncResponse>('/api/sync', { method: 'POST' }),
  checkSubdomain: (name: string) =>
    apiFetch<CheckResponse>(`/api/subdomains/${encodeURIComponent(name)}/check`),
  deleteSubdomain: (name: string) =>
    apiFetch<DeleteResponse>(`/api/subdomains/${encodeURIComponent(name)}`, {
      method: 'DELETE'
    }),
  createSubdomain: (payload: {
    subdomain: string;
    domain: string;
    recordType: RecordType;
    target: string;
    captchaToken: string;
    captchaAnswer: string;
    cfToken: string;
  }) =>
    apiFetch<CreateResponse>('/api/create', {
      method: 'POST',
      body: JSON.stringify(payload)
    })
};
