import { useCallback, useEffect, useState } from 'react';

export type RouteView = 'overview' | 'action' | 'savings' | 'detail' | 'ledger' | 'insights';

export interface RouteState {
  view: RouteView;
  bucketId: string | null;
}

export function pathToRoute(pathname: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/action') return { view: 'action', bucketId: null };
  if (clean === '/savings') return { view: 'savings', bucketId: null };
  if (clean.startsWith('/savings/')) {
    const raw = decodeURIComponent(clean.slice('/savings/'.length)).trim();
    return raw ? { view: 'detail', bucketId: raw } : { view: 'savings', bucketId: null };
  }
  if (clean === '/ledger') return { view: 'ledger', bucketId: null };
  if (clean === '/insights') return { view: 'insights', bucketId: null };
  return { view: 'overview', bucketId: null };
}

export function routeToPath(view: RouteView, bucketId?: string | null): string {
  switch (view) {
    case 'action':
      return '/action';
    case 'savings':
      return '/savings';
    case 'detail':
      return bucketId ? `/savings/${encodeURIComponent(bucketId)}` : '/savings';
    case 'ledger':
      return '/ledger';
    case 'insights':
      return '/insights';
    case 'overview':
    default:
      return '/';
  }
}

export function useRoute() {
  const [route, setRoute] = useState<RouteState>(() =>
    typeof window !== 'undefined' ? pathToRoute(window.location.pathname) : { view: 'overview', bucketId: null },
  );

  useEffect(() => {
    const onPop = () => setRoute(pathToRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((view: RouteView, bucketId: string | null = null) => {
    const next: RouteState = { view, bucketId };
    setRoute(next);
    const nextPath = routeToPath(view, bucketId);
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
  }, []);

  return { route, navigate };
}
