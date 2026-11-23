import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import type { RecordType, StatsData, SubdomainRecord } from './types/dns';
import { dnsApi } from './utils/api';
import { DEFAULT_DOMAIN } from './utils/dnsValidation';
import { Navbar } from './components/Navbar';
import { DnsBlueprint } from './components/DnsBlueprint';
import { SubdomainForm } from './components/SubdomainForm';
import { DomainDrawer } from './components/DomainDrawer';
import { CapabilitiesBento } from './components/CapabilitiesBento';
import { SetupGuide } from './components/SetupGuide';
import { CommunityFooter } from './components/CommunityFooter';

export function App() {
  const [publicDomain, setPublicDomain] = useState(DEFAULT_DOMAIN);
  const [used, setUsed] = useState(0);
  const [limit, setLimit] = useState(2);
  const [subdomains, setSubdomains] = useState<SubdomainRecord[]>([]);
  const [reservedList, setReservedList] = useState<string[]>([]);
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);

  const [statusLoaded, setStatusLoaded] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [stats, setStats] = useState<StatsData | null>(null);

  const [captchaQuestion, setCaptchaQuestion] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(true);

  // Shared draft state connects SubdomainForm -> DnsBlueprint & SetupGuide live
  const [subdomainDraft, setSubdomainDraft] = useState('');
  const [recordType, setRecordType] = useState<RecordType>('A');
  const [targetDraft, setTargetDraft] = useState('');

  // Domain Manager drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const applyStatusData = useCallback(
    (data: {
      domain?: string;
      turnstileEnabled?: boolean;
      used?: number;
      limit?: number;
      subdomains?: SubdomainRecord[];
      reserved?: string[];
      today?: number;
      month?: number;
      total?: number;
    }) => {
      if (data.domain) setPublicDomain(data.domain);
      if (typeof data.turnstileEnabled === 'boolean') setTurnstileEnabled(data.turnstileEnabled);
      if (Number.isFinite(Number(data.used))) setUsed(Number(data.used));
      if (Number.isFinite(Number(data.limit)) && Number(data.limit) > 0) {
        setLimit(Number(data.limit));
      }
      if (Array.isArray(data.subdomains)) setSubdomains(data.subdomains);
      if (Array.isArray(data.reserved)) setReservedList(data.reserved);
      if (
        Number.isFinite(Number(data.today)) &&
        Number.isFinite(Number(data.month)) &&
        Number.isFinite(Number(data.total))
      ) {
        setStats({
          today: Number(data.today),
          month: Number(data.month),
          total: Number(data.total)
        });
      }
      setStatusLoaded(true);
      setStatusError(null);
    },
    []
  );

  const loadStatus = useCallback(async () => {
    setStatusError(null);
    try {
      const data = await dnsApi.getStatus();
      applyStatusData(data);
    } catch (err) {
      setStatusLoaded(false);
      setStatusError(err instanceof Error ? err.message : 'Gagal memuat status kuota.');
    }
  }, [applyStatusData]);

  const loadStats = useCallback(async () => {
    try {
      const data = await dnsApi.getStats();
      setStats({
        today: Number(data.today) || 0,
        month: Number(data.month) || 0,
        total: Number(data.total) || 0
      });
    } catch {
      // Keep last known stats on transient errors
    }
  }, []);

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    try {
      const data = await dnsApi.getCaptcha();
      setCaptchaQuestion(data.question || '');
      setCaptchaToken(data.token || '');
    } catch {
      setCaptchaQuestion('Gagal memuat');
      setCaptchaToken('');
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  const loadDomainsForDrawer = useCallback(async () => {
    setDrawerLoading(true);
    setDrawerError(null);
    try {
      const data = await dnsApi.getSubdomains();
      applyStatusData(data);
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Gagal memuat daftar domain.');
    } finally {
      setDrawerLoading(false);
    }
  }, [applyStatusData]);

  useEffect(() => {
    loadStatus();
    loadCaptcha();
    loadStats();

    const interval = window.setInterval(() => {
      if (!document.hidden) loadStats();
    }, 20000);

    const onVisibilityChange = () => {
      if (!document.hidden) {
        loadStats();
        loadStatus();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadStatus, loadCaptcha, loadStats]);

  const handleOpenDomains = useCallback(() => {
    setDrawerOpen(true);
    loadDomainsForDrawer();
  }, [loadDomainsForDrawer]);

  const handleSubmitCreate = useCallback(
    async (payload: {
      subdomain: string;
      recordType: RecordType;
      target: string;
      captchaToken: string;
      captchaAnswer: string;
      cfToken: string;
    }) => {
      const result = await dnsApi.createSubdomain({
        ...payload,
        domain: publicDomain
      });

      setUsed(Number(result.used));
      setLimit(Number(result.limit));
      if (result.subdomain?.name) {
        setSubdomains((prev) => [
          result.subdomain,
          ...prev.filter((item) => item.name.toLowerCase() !== result.subdomain.name.toLowerCase())
        ]);
      }
      setStatusLoaded(true);

      // Refresh authoritative stats/status in background
      loadStats();
      loadStatus();

      return {
        subdomain: result.subdomain,
        message: result.message,
        warning: result.warning
      };
    },
    [publicDomain, loadStats, loadStatus]
  );

  const handleSyncCloudflare = useCallback(async () => {
    const result = await dnsApi.syncCloudflare();
    applyStatusData(result);
    loadStats();
    return result.message;
  }, [applyStatusData, loadStats]);

  const handleDeleteDomain = useCallback(
    async (name: string) => {
      const result = await dnsApi.deleteSubdomain(name);
      setSubdomains((prev) =>
        prev.filter((row) => row.name.toLowerCase() !== name.toLowerCase())
      );
      if (Number.isFinite(Number(result.used))) setUsed(Number(result.used));
      if (Number.isFinite(Number(result.limit))) setLimit(Number(result.limit));
      loadStatus();
      loadStats();
      return result.message || `${name} berhasil dihapus.`;
    },
    [loadStatus, loadStats]
  );

  const focusSubdomainInput = useCallback(() => {
    const el = document.getElementById('subdomain');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (el instanceof HTMLInputElement) el.focus();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" className="relative min-h-screen bg-[#09090b] text-[#f4f4f6]">
        {/* Architectural grid & volumetric ambient lighting backdrop */}
        <div
          aria-hidden="true"
          className="bg-volumetric-light pointer-events-none fixed inset-x-0 top-0 h-[560px]"
        />
        <div
          aria-hidden="true"
          className="bg-architectural-grid pointer-events-none fixed inset-x-0 top-0 h-[520px]"
        />

        <Navbar domainCount={subdomains.length} onOpenDomains={handleOpenDomains} />

        <main className="relative z-10 mx-auto max-w-[1160px] px-5 pt-10 pb-8 sm:px-6 lg:pt-16">
          {/* Hero Split: Proposition + Live Blueprint on Left, Provisioning Console on Right */}
          <section
            id="generator"
            className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12"
          >
            <div className="min-w-0 lg:col-span-6 lg:pt-2">
              <p className="text-xs font-medium text-zinc-400">
                <span className="text-[#f5b82e]">Gratis</span>
                <span aria-hidden="true" className="mx-2 text-zinc-600">
                  ·
                </span>
                <span>Cloudflare DNS API</span>
                <span aria-hidden="true" className="mx-2 text-zinc-600">
                  ·
                </span>
                <span>A &amp; CNAME</span>
              </p>

              <h1 className="mt-4 font-display text-[clamp(2.25rem,4.4vw,3.55rem)] leading-[1.06] font-extrabold tracking-tight text-[#f4f4f6] text-balance">
                Subdomain gratis,{' '}
                <span className="text-[#f5b82e]">aktif dalam hitungan detik.</span>
              </h1>

              <p className="mt-5 max-w-[50ch] text-[15.5px] leading-relaxed text-zinc-400">
                Amankan alamat proyekmu di{' '}
                <strong className="font-semibold text-zinc-200">.{publicDomain}</strong>. Arahkan
                langsung ke VPS, Vercel, atau GitHub Pages dengan pencatatan DNS otomatis dan
                diagnostik SSL bawaan.
              </p>

              {/* Real platform stats strip (hairline separated, tabular monospace) */}
              <div
                role="group"
                aria-label="Statistik pendaftaran subdomain"
                className="mt-7 grid max-w-md grid-cols-3 border-y border-white/[0.08] py-4"
              >
                <div className="pr-4">
                  <p
                    id="todayCount"
                    className="font-mono text-2xl font-semibold tabular-nums text-[#f5b82e]"
                  >
                    {stats ? stats.today.toLocaleString('id-ID') : '—'}
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">Hari ini</p>
                </div>
                <div className="border-x border-white/[0.08] px-4">
                  <p
                    id="monthCount"
                    className="font-mono text-2xl font-semibold tabular-nums text-[#f4f4f6]"
                  >
                    {stats ? stats.month.toLocaleString('id-ID') : '—'}
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">Bulan ini</p>
                </div>
                <div className="pl-4">
                  <p
                    id="totalCount"
                    className="font-mono text-2xl font-semibold tabular-nums text-[#f4f4f6]"
                  >
                    {stats ? stats.total.toLocaleString('id-ID') : '—'}
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">Total rilis</p>
                </div>
              </div>

              {/* Live DNS Topology & Zone Preview reacting to user input */}
              <DnsBlueprint
                subdomainDraft={subdomainDraft}
                recordType={recordType}
                targetDraft={targetDraft}
                publicDomain={publicDomain}
              />
            </div>

            {/* Right Column: Focal Provisioning Console */}
            <div className="min-w-0 lg:col-span-6">
              <SubdomainForm
                publicDomain={publicDomain}
                used={used}
                limit={limit}
                statusLoaded={statusLoaded}
                statusError={statusError}
                reservedList={reservedList}
                turnstileEnabled={turnstileEnabled}
                captchaQuestion={captchaQuestion}
                captchaToken={captchaToken}
                captchaLoading={captchaLoading}
                subdomain={subdomainDraft}
                recordType={recordType}
                target={targetDraft}
                onSubdomainChange={setSubdomainDraft}
                onRecordTypeChange={setRecordType}
                onTargetChange={setTargetDraft}
                onRefreshCaptcha={loadCaptcha}
                onRetryStatus={loadStatus}
                onOpenDomains={handleOpenDomains}
                onSubmitCreate={handleSubmitCreate}
              />
            </div>
          </section>

          <CapabilitiesBento />

          <SetupGuide subdomainDraft={subdomainDraft} publicDomain={publicDomain} />

          <CommunityFooter publicDomain={publicDomain} limit={limit} />
        </main>

        <DomainDrawer
          open={drawerOpen}
          used={used}
          limit={limit}
          subdomains={subdomains}
          loading={drawerLoading}
          error={drawerError}
          onClose={() => setDrawerOpen(false)}
          onRefresh={loadDomainsForDrawer}
          onSync={handleSyncCloudflare}
          onDelete={handleDeleteDomain}
          onCreateNew={focusSubdomainInput}
        />
      </div>
    </MotionConfig>
  );
}

export default App;
