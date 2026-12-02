import { summarizeCatalogForApi } from '../public/lib/feature-catalog.js';
import { MODEL_GAP_DATASET } from '../public/lib/model-gap-data.js';

const FRAME_ANCESTORS =
  "frame-ancestors 'self' https://aifoc.us https://*.aifoc.us http://localhost:* http://127.0.0.1:*";

export function buildDocumentCsp(): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "frame-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    FRAME_ANCESTORS
  ].join('; ');
}

export function buildProbeCsp(): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    FRAME_ANCESTORS
  ].join('; ');
}

export function sanitizeRunId(raw: string | null): string {
  const cleaned = String(raw || '0').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return cleaned || '0';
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
  if (raw.includes('iPhone') || raw.includes('iPad')) platform = 'iOS';
  else if (raw.includes('Android')) platform = 'Android';
  else if (raw.includes('Mac OS X') || raw.includes('Macintosh')) platform = 'macOS';
  else if (raw.includes('Windows')) platform = 'Windows';
  else if (raw.includes('Linux')) platform = 'Linux';

  return { raw, family, majorVersion, platform };
}

function renderProbeHtml(kind: 'allowlist' | 'control', runId: string): string {
  const title =
    kind === 'control' ? 'Connection-Allowlist Control Probe' : 'Connection-Allowlist Header Probe';
  const statusText =
    kind === 'control'
      ? 'Running control fetch without Connection-Allowlist...'
      : 'Probing Connection-Allowlist enforcement...';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
</head>
<body data-probe-kind="${kind}" data-run-id="${runId}">
  <pre id="probe-status">${statusText}</pre>
  <script type="module" src="/lib/allowlist-probe.js"></script>
</body>
</html>`;
}

function methodNotAllowed(allowed: string): Response {
  return new Response(JSON.stringify({ error: 'Method not allowed', allowed }), {
    status: 405,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Allow: allowed
    }
  });
}

export async function handleWorkerRequest(request: Request, env?: Partial<Env>): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  const method = request.method;

  if (pathname === '/api/catalog') {
    if (method !== 'GET' && method !== 'HEAD') {
      return methodNotAllowed('GET, HEAD');
    }
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    };
    if (method === 'HEAD') {
      return new Response(null, { status: 200, headers });
    }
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
            control: '/probe/control',
            noop: '/api/probe-noop',
            dataset: '/api/model-gap-dataset'
          }
        },
        null,
        2
      ),
      { status: 200, headers }
    );
  }

  if (pathname === '/api/model-gap-dataset') {
    if (method !== 'GET' && method !== 'HEAD') {
      return methodNotAllowed('GET, HEAD');
    }
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    };
    if (method === 'HEAD') {
      return new Response(null, { status: 200, headers });
    }
    return new Response(JSON.stringify(MODEL_GAP_DATASET), { status: 200, headers });
  }

  if (pathname === '/api/probe-noop') {
    if (method === 'GET' || method === 'HEAD') {
      const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      };
      if (method === 'HEAD') {
        return new Response(null, { status: 200, headers });
      }
      return new Response(
        JSON.stringify({
          reached: true,
          kind: url.searchParams.get('kind') || 'direct',
          runId: sanitizeRunId(url.searchParams.get('run')),
          note: 'Server reached over same-origin fetch.',
          timestamp: new Date().toISOString()
        }),
        { status: 200, headers }
      );
    }
    if (method === 'POST') {
      return new Response(null, {
        status: 204,
        headers: {
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        }
      });
    }
    return methodNotAllowed('GET, HEAD, POST');
  }

  if (pathname === '/probe/allowlist') {
    if (method !== 'GET' && method !== 'HEAD') {
      return methodNotAllowed('GET, HEAD');
    }
    const runId = sanitizeRunId(url.searchParams.get('run'));
    const headers = {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Connection-Allowlist': '(); report-to=gap-probe',
      'Reporting-Endpoints': `gap-probe="${url.origin}/api/probe-noop"`,
      'Content-Security-Policy': buildProbeCsp(),
      'X-Content-Type-Options': 'nosniff'
    };
    if (method === 'HEAD') {
      return new Response(null, { status: 200, headers });
    }
    return new Response(renderProbeHtml('allowlist', runId), { status: 200, headers });
  }

  if (pathname === '/probe/control') {
    if (method !== 'GET' && method !== 'HEAD') {
      return methodNotAllowed('GET, HEAD');
    }
    const runId = sanitizeRunId(url.searchParams.get('run'));
    const headers = {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': buildProbeCsp(),
      'X-Content-Type-Options': 'nosniff'
    };
    if (method === 'HEAD') {
      return new Response(null, { status: 200, headers });
    }
    return new Response(renderProbeHtml('control', runId), { status: 200, headers });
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
