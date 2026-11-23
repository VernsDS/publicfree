const PUBLIC_DOMAIN = String(process.env.PUBLIC_DOMAIN || 'publicfree.web.id')
    .trim()
    .toLowerCase();

const parsedLimit = Number.parseInt(process.env.MAX_SUBDOMAINS_PER_IP, 10);
const MAX_SUBDOMAINS = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 2;

const CF_API_BASE = 'https://api.cloudflare.com/client/v4';
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const VERCEL_LEGACY_TARGETS = new Set([
    'cname.vercel-dns.com',
    'cname.vercel-dns-017.com'
]);

const RESERVED_SUBDOMAINS = new Set(
    (
        'www www2 api api2 admin administrator adminpanel owner root system host hosting vps server ' +
        'publicfree free subdomain mail email webmail mailer smtp smtp1 pop pop3 imap imap1 ' +
        'ns ns1 ns2 ns3 ns4 dns dns1 dns2 mx mx1 mx2 autodiscover autoconfig postmaster hostmaster webmaster abuse ' +
        'cpanel whm panel webdisk cpcalendars cpcontacts login signin signup register auth sso oauth account accounts ' +
        'user users member members profile id my secure security ' +
        'ftp sftp ssh vpn proxy gateway router ' +
        'dev devops staging stage test testing demo beta alpha sandbox preview prod production ' +
        'app apps portal dashboard console support help status billing invoice payment payments pay checkout cart ' +
        'shop store blog docs wiki news newsletter promo ads analytics stats ' +
        'cdn static assets img images media files file download downloads upload storage backup ' +
        'db database mysql postgres postgresql redis mongo mongodb elastic kibana grafana prometheus metrics monitor monitoring ' +
        'git gitlab github gitea svn registry docker kubernetes k8s ' +
        'cloudflare vercel netlify heroku aws azure gcp google ' +
        'internal intranet corp company hr finance legal noc ops'
    ).split(/\s+/)
);

const isLocalPreviewMode = () => !process.env.MONGODB_URI && !process.env.VERCEL;

const hasCloudflareConfig = () =>
    Boolean(process.env.CF_API_TOKEN && process.env.CF_ZONE_PUBLICFREE);

module.exports = {
    PUBLIC_DOMAIN,
    MAX_SUBDOMAINS,
    CF_API_BASE,
    TURNSTILE_VERIFY_URL,
    VERCEL_LEGACY_TARGETS,
    RESERVED_SUBDOMAINS,
    isLocalPreviewMode,
    hasCloudflareConfig
};
