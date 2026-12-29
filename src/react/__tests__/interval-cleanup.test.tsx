import React, { useEffect } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { globalEngine } from '../../core/engine';
import { useLeakGuard } from '../useLeakGuard';
import { useSafeInterval, type SafeIntervalStarter } from '../useSafeInterval';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('safe interval cleanup', () => {
  it('stops manually and unregisters without repeating cleanup on unmount', () => {
    vi.useFakeTimers();
    const tick = vi.fn();
    const untrack = vi.spyOn(globalEngine, 'untrackOperation');
    let start!: SafeIntervalStarter;
    let id = 0;
    function Component() {
      const guard = useLeakGuard('interval');
      start = useSafeInterval(guard);
      useEffect(() => {
        id = start(tick, 100);
      }, [start]);
      return null;
    }
    const view = render(<Component />);
    act(() => vi.advanceTimersByTime(100));
    expect(tick).toHaveBeenCalledTimes(1);
    start.clear(id);
    start.clear(id);
    expect(untrack).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(300));
    expect(tick).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(untrack).toHaveBeenCalledTimes(1);
  });
  it('stops a registered interval at unmount without manual cleanup', () => {
    vi.useFakeTimers();
    const tick = vi.fn();
    function Component() {
      const guard = useLeakGuard('interval');
      const start = useSafeInterval(guard);
      useEffect(() => {
        start(tick, 100);
      }, [start]);
      return null;
    }
    const view = render(<Component />);
    view.unmount();
    act(() => vi.advanceTimersByTime(300));
    expect(tick).not.toHaveBeenCalled();
  });
  it('preserves legacy clearInterval compatibility', () => {
    vi.useFakeTimers();
    const tick = vi.fn();
    let id = 0;
    function Component() {
      const guard = useLeakGuard('interval');
      const start = useSafeInterval(guard);
      useEffect(() => {
        id = start(tick, 100);
      }, [start]);
      return null;
    }
    render(<Component />);
    window.clearInterval(id);
    act(() => vi.advanceTimersByTime(200));
    expect(tick).not.toHaveBeenCalled();
  });
});
