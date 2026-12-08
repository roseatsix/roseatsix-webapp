import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useIsDesktop } from './useIsDesktop';

/** A desktop-only page; on a phone, go to its phone counterpart (keeping the query). */
export function WideOnly({ wide, phone }: { wide: ReactNode; phone: string }) {
  const desktop = useIsDesktop();
  const { search } = useLocation();
  return desktop ? <>{wide}</> : <Navigate to={`${phone}${search}`} replace />;
}
