import { useMemo } from 'react';
import type { TokenView } from '@hp/shared';

/** Splits a clinic's tokens into the queue (in service first, then by number) and finished ones. */
export function useTokenTabs(tokens: TokenView[]) {
  return useMemo(() => {
    const inService = tokens.filter((t) => t.status === 'IN_CONSULT' || t.status === 'CALLED');
    const queued = tokens.filter((t) => t.status === 'WAITING' || t.status === 'BOOKED').sort((a, b) => a.tokenNo - b.tokenNo);
    return {
      queue: [...inService, ...queued],
      done: tokens.filter((t) => t.status === 'DONE' || t.status === 'NO_SHOW' || t.status === 'CANCELLED'),
      all: tokens,
    };
  }, [tokens]);
}
