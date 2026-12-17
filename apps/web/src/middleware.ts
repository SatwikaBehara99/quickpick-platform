import { NextRequest, NextResponse } from 'next/server';
import { getConfiguredPortalMode, PORTAL_URLS } from './lib/portal';

function detectRequestPortal(req: NextRequest): 'customer' | 'merchant' | 'admin' | null {
  const configured = getConfiguredPortalMode();
  if (configured) return configured;

  const host = req.headers.get('host') ?? '';
  const portMatch = host.match(/:(\d+)$/);
  const port = portMatch?.[1];
  if (port === '3001') return 'merchant';
  if (port === '3002') return 'admin';
  return null;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname === '/favicon.ico' ||
    pathname === '/icon.svg'
  ) {
    return NextResponse.next();
  }

  const portal = detectRequestPortal(req);
  if (!portal) {
    // Unconfigured single-port mode (e.g., unified test harness): keep /merchant and /admin reachable
    return NextResponse.next();
  }

  if (portal === 'merchant') {
    if (pathname === '/') {
      return NextResponse.rewrite(new URL('/merchant', req.url));
    }
    if (pathname.startsWith('/customer') || pathname.startsWith('/admin')) {
      return NextResponse.redirect(new URL('/', req.url));
    }
    return NextResponse.next();
  }

  if (portal === 'admin') {
    if (pathname === '/') {
      return NextResponse.rewrite(new URL('/admin', req.url));
    }
    if (pathname.startsWith('/customer') || pathname.startsWith('/merchant')) {
      return NextResponse.redirect(new URL('/', req.url));
    }
    return NextResponse.next();
  }

  // Customer portal (:3000): enforce strict separation from Merchant (:3001) and Admin (:3002)
  if (pathname.startsWith('/merchant')) {
    return NextResponse.redirect(PORTAL_URLS.merchant);
  }
  if (pathname.startsWith('/admin')) {
    return NextResponse.redirect(PORTAL_URLS.admin);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'],
};

