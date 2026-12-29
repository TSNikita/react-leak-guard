import { useCallback, useMemo, useRef } from 'react';
import { globalEngine } from '../core/engine';

/** A callable interval starter with an explicit registry-aware stop method. */
export type SafeIntervalStarter = ((fn: () => void, ms: number) => number) & {
  clear: (id: number) => void;
};

export function useSafeInterval(componentRef: object): SafeIntervalStarter {
  const operations = useRef(new Map<number, string>()).current;
  const clear = useCallback(
    (id: number) => {
      window.clearInterval(id);
      const operationId = operations.get(id);
      if (operationId) {
        operations.delete(id);
        globalEngine.untrackOperation(componentRef, operationId);
      }
    },
    [componentRef, operations],
  );
  const start = useCallback(
    (fn: () => void, ms: number): number => {
      const id = window.setInterval(fn, ms);
      const operationId = globalEngine.trackOperation(componentRef, {
        type: 'interval',
        cleanup: () => clear(id),
        source: new Error().stack?.split('\n')[2]?.trim() || 'unknown',
      });
      if (operationId) operations.set(id, operationId);
      return id;
    },
    [clear, componentRef, operations],
  );
  return useMemo(() => Object.assign(start, { clear }), [start, clear]);
}
