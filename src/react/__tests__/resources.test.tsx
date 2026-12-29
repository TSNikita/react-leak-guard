import { globalEngine } from '../../core/engine';
import React, { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { LeakGuardProvider, useLeakGuard, useSafeWebSocket, useSafeWorker } from '../../index';

afterEach(() => vi.unstubAllGlobals());

describe('resource hooks', () => {
  it('exposes resources after creation and cleans them up on unmount', async () => {
    const socket = { readyState: 1, close: vi.fn() };
    const worker = { terminate: vi.fn() };
    vi.stubGlobal(
      'WebSocket',
      vi.fn(function () {
        return socket;
      }),
    );
    vi.stubGlobal(
      'Worker',
      vi.fn(function () {
        return worker;
      }),
    );
    const seen: Array<[WebSocket | null, Worker | null]> = [];
    function Component() {
      const guard = useLeakGuard('Component');
      const ws = useSafeWebSocket(guard, 'ws://localhost');
      const w = useSafeWorker(guard, '/worker.js');
      useEffect(() => {
        seen.push([ws, w]);
      }, [ws, w]);
      return <div>{ws && w ? 'ready' : 'loading'}</div>;
    }
    const view = render(<Component />);
    await waitFor(() => expect(view.getByText('ready')).toBeTruthy());
    expect(seen[0]).toEqual([null, null]);
    expect(seen.at(-1)).toEqual([socket, worker]);
    view.unmount();
    expect(socket.close).toHaveBeenCalledTimes(1);
    expect(worker.terminate).toHaveBeenCalled();
  });
});

it('keeps a context resource alive after the provider mounts', () => {
  const socket = { readyState: 1, close: vi.fn() };
  vi.stubGlobal(
    'WebSocket',
    vi.fn(function () {
      return socket;
    }),
  );
  function Child() {
    useSafeWebSocket('ws://localhost');
    return null;
  }
  const view = render(
    <LeakGuardProvider componentName="Parent">
      <Child />
    </LeakGuardProvider>,
  );
  expect(socket.close).not.toHaveBeenCalled();
  view.unmount();
  expect(socket.close).toHaveBeenCalledTimes(1);
});

describe('resource replacement', () => {
  it('does not expose a socket or worker from previous parameters and cleans up each instance', () => {
    const sockets: Array<{ readyState: number; close: ReturnType<typeof vi.fn> }> = [];
    const workers: Array<{ terminate: ReturnType<typeof vi.fn> }> = [];
    vi.stubGlobal(
      'WebSocket',
      vi.fn(function () {
        const instance = { readyState: 1, close: vi.fn() };
        sockets.push(instance);
        return instance;
      }),
    );
    vi.stubGlobal(
      'Worker',
      vi.fn(function () {
        const instance = { terminate: vi.fn() };
        workers.push(instance);
        return instance;
      }),
    );
    const renders: Array<{ url: string; socket: WebSocket | null; worker: Worker | null }> = [];
    function Component({ url }: { url: string }) {
      const guard = useLeakGuard('resources');
      const socket = useSafeWebSocket(guard, `ws://localhost/${url}`);
      const worker = useSafeWorker(guard, `/${url}.js`);
      renders.push({ url, socket, worker });
      return null;
    }
    const view = render(
      <React.StrictMode>
        <Component url="one" />
      </React.StrictMode>,
    );
    const oldSocket = sockets.at(-1);
    const oldWorker = workers.at(-1);
    view.rerender(
      <React.StrictMode>
        <Component url="two" />
      </React.StrictMode>,
    );
    const changed = renders.filter((render) => render.url === 'two');
    expect(changed.length).toBeGreaterThan(0);
    expect(
      changed.every((render) => render.socket !== oldSocket && render.worker !== oldWorker),
    ).toBe(true);
    view.unmount();
    expect(sockets.every((socket) => socket.close.mock.calls.length === 1)).toBe(true);
    expect(workers.every((worker) => worker.terminate.mock.calls.length === 1)).toBe(true);
  });
  it('unregisters a worker if its termination throws', () => {
    const untrack = vi.spyOn(globalEngine, 'untrackOperation');
    vi.stubGlobal(
      'Worker',
      vi.fn(function () {
        return {
          terminate: vi.fn(() => {
            throw new Error('terminate failed');
          }),
        };
      }),
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Child() {
      useSafeWorker('/worker.js');
      return null;
    }
    function App({ show }: { show: boolean }) {
      return <LeakGuardProvider componentName="Parent">{show && <Child />}</LeakGuardProvider>;
    }
    const view = render(<App show />);
    expect(() => view.rerender(<App show={false} />)).toThrow('terminate failed');
    expect(untrack).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
  it('unregisters resources when their own cleanup throws', () => {
    const untrack = vi.spyOn(globalEngine, 'untrackOperation');
    const error = new Error('close failed');
    vi.stubGlobal(
      'WebSocket',
      vi.fn(function () {
        return {
          readyState: 1,
          close: vi.fn(() => {
            throw error;
          }),
        };
      }),
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Child() {
      useSafeWebSocket('ws://localhost');
      return null;
    }
    function App({ show }: { show: boolean }) {
      return <LeakGuardProvider componentName="Parent">{show && <Child />}</LeakGuardProvider>;
    }
    const view = render(<App show />);
    expect(() => view.rerender(<App show={false} />)).toThrow('close failed');
    expect(untrack).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});
