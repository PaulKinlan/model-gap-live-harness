import { summarizeCatalogForApi } from '../public/lib/feature-catalog.js';

const FRAME_ANCESTORS =
  "frame-ancestors 'self' https://aifoc.us https://*.aifoc.us http://localhost:* http://127.0.0.1:*";

export function buildDocumentCsp(): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "frame-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    FRAME_ANCESTORS
  ].join('; ');
}

export function buildProbeCsp(nonce: string): string {
  return [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "connect-src 'self'",
    "base-uri 'none'",
    FRAME_ANCESTORS
  ].join('; ');
}

export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function parseUserAgentSummary(userAgent: string | null): {
  raw: string;
  family: string;
  majorVersion: string | null;
  platform: string;
} {
  const raw = (userAgent || '').trim();
  if (!raw) {
    return { raw: 'Unknown', family: 'Unknown', majorVersion: null, platform: 'Unknown' };
  }

  let family = 'Other';
  let majorVersion: string | null = null;

  const edgeMatch = raw.match(/Edg\/(\d+)/);
  const firefoxMatch = raw.match(/Firefox\/(\d+)/);
  const chromeMatch = raw.match(/Chrome\/(\d+)/);
  const safariMatch = raw.match(/Version\/(\d+(?:\.\d+)?).*Safari\//);

  if (edgeMatch) {
    family = 'Edge';
    majorVersion = edgeMatch[1];
  } else if (firefoxMatch) {
    family = 'Firefox';
    majorVersion = firefoxMatch[1];
  } else if (chromeMatch) {
    family = 'Chromium / Chrome';
    majorVersion = chromeMatch[1];
  } else if (safariMatch) {
    family = 'Safari';
    majorVersion = safariMatch[1];
  } else if (raw.includes('curl/')) {
    const curlMatch = raw.match(/curl\/([^\s]+)/);
    family = 'curl';
    majorVersion = curlMatch?.[1] ?? null;
  }

  let platform = 'Unknown';
  if (raw.includes('Mac OS X') || raw.includes('Macintosh')) platform = 'macOS';
  else if (raw.includes('Windows')) platform = 'Windows';
  else if (raw.includes('Android')) platform = 'Android';
  else if (raw.includes('iPhone') || raw.includes('iPad')) platform = 'iOS';
  else if (raw.includes('Linux')) platform = 'Linux';

  return { raw, family, majorVersion, platform };
}

function renderAllowlistProbeHtml(nonce: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Connection-Allowlist Probe</title>
</head>
<body>
  <pre id="probe-status">Probing Connection-Allowlist enforcement...</pre>
  <script nonce="${nonce}">
    (async () => {
      const statusEl = document.getElementById('probe-status');
      const reports = [];
      let observer = null;

      try {
        if ('ReportingObserver' in window) {
          observer = new ReportingObserver((entries) => {
            for (const entry of entries) {
              if (entry.type === 'connection-allowlist') {
                reports.push({
                  type: entry.type,
                  url: entry.url,
                  body: entry.body ? {
                    url: entry.body.url ?? null,
                    disposition: entry.body.disposition ?? null,
                    connection: entry.body.connection ?? null
                  } : null
                });
              }
            }
          }, { types: ['connection-allowlist'], buffered: true });
          observer.observe();
        }
      } catch (_) {
        // ReportingObserver unsupported or rejects connection-allowlist type
      }

      const emitResult = (payload) => {
        if (statusEl) {
          statusEl.textContent = JSON.stringify(payload, null, 2);
        }
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage(payload, window.location.origin);
          }
        } catch (_) {
          // Ignore parent messaging restriction
        }
      };

      const flushReports = async () => {
        await new Promise((resolve) => setTimeout(resolve, 80));
        try {
          const taken = observer?.takeRecords?.() ?? [];
          for (const entry of taken) {
            if (entry.type === 'connection-allowlist') {
              reports.push({
                type: entry.type,
                url: entry.url,
                body: entry.body ? {
                  url: entry.body.url ?? null,
                  disposition: entry.body.disposition ?? null,
                  connection: entry.body.connection ?? null
                } : null
              });
            }
          }
        } catch (_) {
          // Ignore takeRecords error
        }
      };

      try {
        const res = await fetch('/api/probe-noop', { cache: 'no-store' });
        const body = await res.json().catch(() => null);
        await flushReports();
        emitResult({
          type: 'ALLOWLIST_PROBE_RESULT',
          enforced: false,
          status: res.status,
          reached: Boolean(body && body.reached),
          reports,
          detail: 'GET /api/probe-noop returned 200 OK; browser did not enforce Connection-Allowlist: ().',
          timestamp: new Date().toISOString()
        });
      } catch (err) {
        await flushReports();
        const message = err && typeof err === 'object' && 'message' in err ? String(err.message) : String(err);
        emitResult({
          type: 'ALLOWLIST_PROBE_RESULT',
          enforced: true,
          status: 0,
          reached: false,
          error: message,
          reports,
          detail: reports.length > 0
            ? 'Connection blocked before network egress and reported via ReportingObserver (connection-allowlist).'
            : 'fetch(/api/probe-noop) rejected before network response under Connection-Allowlist: ().',
          timestamp: new Date().toISOString()
        });
      }
    })();
  </script>
</body>
</html>`;
}

export async function handleWorkerRequest(request: Request, env?: Partial<Env>): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === '/api/catalog' && request.method === 'GET') {
    const catalog = summarizeCatalogForApi();
    const userAgentSummary = parseUserAgentSummary(request.headers.get('user-agent'));
    return new Response(
      JSON.stringify(
        {
          ...catalog,
          userAgentSummary,
          requestOrigin: url.origin,
          probeEndpoints: {
            allowlist: '/probe/allowlist',
            noop: '/api/probe-noop'
          }
        },
        null,
        2
      ),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        }
      }
    );
  }

  if (pathname === '/api/probe-noop') {
    if (request.method === 'GET') {
      return new Response(
        JSON.stringify({
          reached: true,
          note: 'Server reached; Connection-Allowlist: () was not enforced by the client runtime.',
          timestamp: new Date().toISOString()
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff'
          }
        }
      );
    }
    if (request.method === 'POST') {
      return new Response(null, {
        status: 204,
        headers: {
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        }
      });
    }
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Allow: 'GET, POST'
      }
    });
  }

  if (pathname === '/probe/allowlist' && request.method === 'GET') {
    const nonce = generateNonce();
    return new Response(renderAllowlistProbeHtml(nonce), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Connection-Allowlist': '(); report-to=gap-probe',
        'Reporting-Endpoints': `gap-probe="${url.origin}/api/probe-noop"`,
        'Content-Security-Policy': buildProbeCsp(nonce),
        'X-Content-Type-Options': 'nosniff'
      }
    });
  }

  if (pathname.startsWith('/api/') || pathname.startsWith('/probe/')) {
    return new Response(JSON.stringify({ error: 'Not found', path: pathname }), {
      status: 404,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  }

  if (env?.ASSETS) {
    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);
    headers.delete('X-Frame-Options');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (
      pathname === '/' ||
      pathname === '/index.html' ||
      pathname === '/styles.css' ||
      pathname === '/app.js' ||
      pathname.startsWith('/lib/')
    ) {
      headers.set('Cache-Control', 'no-cache');
    }
    if (pathname === '/' || pathname === '/index.html') {
      headers.set('Content-Security-Policy', buildDocumentCsp());
    }
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers
    });
  }

  return new Response('Assets binding unavailable', { status: 500 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return handleWorkerRequest(request, env);
  }
} satisfies ExportedHandler<Env>;
