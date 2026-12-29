import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { globalEngine } from '../../core/engine';
import { useLeakGuard } from '../useLeakGuard';
import { useSafeTimeout } from '../useSafeTimeout';
import { useSafeEventListener } from '../useSafeEventListener';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('resource lifecycle regressions', () => {
  it('unregisters completed and replaced timeouts', () => {
    vi.useFakeTimers();
    const untrack = vi.spyOn(globalEngine, 'untrackOperation');
    function Example({ callback }: { callback: () => void }) {
      const guard = useLeakGuard('timeout');
      useSafeTimeout(guard, callback, 100);
      return null;
    }
    const first = vi.fn();
    const second = vi.fn();
    const view = render(<Example callback={first} />);
    view.rerender(<Example callback={second} />);
    expect(untrack).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(100));
    expect(second).toHaveBeenCalledTimes(1);
    expect(untrack).toHaveBeenCalledTimes(2);
  });
  it('unregisters replaced event listeners', () => {
    const untrack = vi.spyOn(globalEngine, 'untrackOperation');
    function Example({ listener }: { listener: EventListener }) {
      const guard = useLeakGuard('event');
      useSafeEventListener(guard, window, 'resize', listener);
      return null;
    }
    const view = render(<Example listener={() => {}} />);
    view.rerender(<Example listener={() => {}} />);
    expect(untrack).toHaveBeenCalledTimes(1);
  });
});
