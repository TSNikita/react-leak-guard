import React, { StrictMode } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { globalEngine } from '../../core/engine';
import { LeakGuardProvider } from '../useLeakGuard';
import { useSafeState } from '../useSafeState';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe('context state lifetime', () => {
  it('blocks a child setter after the child unmounts while its provider stays mounted', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const previousStrict = globalEngine.strict;
    globalEngine.strict = true;
    let setValue!: React.Dispatch<React.SetStateAction<number>>;
    function Child() {
      const [value, set] = useSafeState('Child', 0);
      setValue = set;
      return <span>{value}</span>;
    }
    function Example({ show }: { show: boolean }) {
      return (
        <StrictMode>
          <LeakGuardProvider componentName="Parent">{show && <Child />}</LeakGuardProvider>
        </StrictMode>
      );
    }
    const before = globalEngine.getReport().totalLeaks;
    const view = render(<Example show />);
    act(() => setValue(1));
    expect(view.getByText('1')).toBeDefined();
    view.rerender(<Example show={false} />);
    act(() => setValue(2));
    expect(globalEngine.getReport().totalLeaks).toBe(before + 1);
    globalEngine.strict = previousStrict;
  });
  it('leaves a sibling mounted when another child unmounts', () => {
    let setOther!: React.Dispatch<React.SetStateAction<number>>;
    function Child({ name }: { name: string }) {
      const [value, set] = useSafeState(name, 0);
      if (name === 'Other') setOther = set;
      return (
        <span>
          {name}:{value}
        </span>
      );
    }
    function Example({ show }: { show: boolean }) {
      return (
        <LeakGuardProvider componentName="Parent">
          {show && <Child name="First" />}
          <Child name="Other" />
        </LeakGuardProvider>
      );
    }
    const view = render(<Example show />);
    view.rerender(<Example show={false} />);
    act(() => setOther(3));
    expect(view.getByText('Other:3')).toBeDefined();
  });
});
