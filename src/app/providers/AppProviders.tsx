import type { ReactNode } from 'react';
import { IdentityProvider } from '../../platform/identity/IdentityProvider';

export function AppProviders({ children }: { children: ReactNode }) {
  return <IdentityProvider>{children}</IdentityProvider>;
}
