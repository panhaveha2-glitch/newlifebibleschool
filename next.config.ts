import type {NextConfig} from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

function resolveOrigin(raw?: string): string {
  if (!raw) return '';
  try {
    return new URL(raw.trim()).origin;
  } catch {
    return '';
  }
}

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ['pdfjs-dist', 'sharp'],
  outputFileTracingIncludes: {
    '/api/admin/upload': ['./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'],
  },
  outputFileTracingExcludes: {
    '/*': [
      './.local-library/**/*',
      './public/pdfjs/**/*',
      './tmp/**/*',
      './tests/**/*',
      './test-results/**/*',
      './playwright-report/**/*',
    ],
  },
  agentRules: false,
  experimental: {
    ...(process.env.VERCEL ? {} : {cpus: 2}),
    agentUpgrade: false,
  },
  async headers() {
    const connect = resolveOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const connectSrc = connect ? `'self' ${connect}` : "'self'";
    const csp =
      "default-src 'self'; script-src 'self' 'unsafe-inline' https://telegram.org " +
      (process.env.NODE_ENV === 'development' ? "'unsafe-eval' " : '') +
      "'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src " +
      connectSrc +
      "; object-src 'none'; frame-ancestors 'self' https://web.telegram.org https://*.telegram.org; base-uri 'self'; form-action 'self'";
    const isHttpsProduction =
      process.env.NODE_ENV === 'production' &&
      (process.env.VERCEL === '1' || (process.env.APP_ORIGIN ?? '').trim().startsWith('https:'));
    return [{source: '/:path*', headers: [
      {key: 'Content-Security-Policy', value: csp},
      {key: 'X-Content-Type-Options', value: 'nosniff'},
      {key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin'},
      {key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()'},
      ...(isHttpsProduction ? [{key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains'}] : []),
    ]}];
  }
};

export default createNextIntlPlugin('./src/i18n/request.ts')(config);
