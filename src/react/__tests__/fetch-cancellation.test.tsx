import React, { useEffect } from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLeakGuard } from '../useLeakGuard';
import { useSafeFetch } from '../useSafeFetch';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useSafeFetch cancellation across response headers', () => {
  it('preserves the caller signal after fetch has returned a response', async () => {
    const caller = new AbortController();
    let requestSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: unknown, init: RequestInit) => {
        requestSignal = init.signal ?? undefined;
        return new Response('response');
      }),
    );
    let received = false;
    function Component() {
      const guard = useLeakGuard('fetch');
      const safeFetch = useSafeFetch(guard);
      useEffect(() => {
        void safeFetch('/data', { signal: caller.signal }).then(() => {
          received = true;
        });
      }, [safeFetch]);
      return null;
    }
    render(<Component />);
    await waitFor(() => expect(received).toBe(true));
    caller.abort();
    expect(requestSignal?.aborted).toBe(true);
  });
  it('honors the signal carried by a Request object', async () => {
    const caller = new AbortController();
    let signal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: unknown, init: RequestInit) => {
        signal = init.signal ?? undefined;
        return new Response('data');
      }),
    );
    let received = false;
    function Component() {
      const guard = useLeakGuard('fetch');
      const safeFetch = useSafeFetch(guard);
      useEffect(() => {
        const request = new Request('https://example.test/data', { signal: caller.signal });
        void safeFetch(request).then(() => {
          received = true;
        });
      }, [safeFetch]);
      return null;
    }
    render(<Component />);
    await waitFor(() => expect(received).toBe(true));
    caller.abort();
    expect(signal?.aborted).toBe(true);
  });
  it('aborts a response that is still being read when the component unmounts', async () => {
    let requestSignal: AbortSignal | undefined;
    let received = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: unknown, init: RequestInit) => {
        requestSignal = init.signal ?? undefined;
        return new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new Uint8Array([1]));
            },
          }),
        );
      }),
    );
    function Component() {
      const guard = useLeakGuard('fetch');
      const safeFetch = useSafeFetch(guard);
      useEffect(() => {
        void safeFetch('/stream').then(async (response) => {
          const reader = response.body?.getReader();
          await reader?.read();
          received = true;
        });
      }, [safeFetch]);
      return null;
    }
    const view = render(<Component />);
    await waitFor(() => expect(received).toBe(true));
    view.unmount();
    expect(requestSignal?.aborted).toBe(true);
  });
});

describe('useSafeFetch response compatibility', () => {
  it('preserves response metadata and supports clone and json while releasing tracking', async () => {
    const { globalEngine } = await import('../../core/engine');
    const untrack = vi.spyOn(globalEngine, 'untrackOperation');
    const original = new Response('{"ok":true}', {
      status: 201,
      statusText: 'Created',
      headers: { 'content-type': 'application/json' },
    });
    Object.defineProperty(original, 'url', { value: 'https://example.test/data' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => original),
    );
    let response: Response | undefined;
    function Component() {
      const guard = useLeakGuard('fetch');
      const safeFetch = useSafeFetch(guard);
      useEffect(() => {
        void safeFetch('/data').then((value) => {
          response = value;
        });
      }, [safeFetch]);
      return null;
    }
    render(<Component />);
    await waitFor(() => expect(response).toBeDefined());
    expect(response!.status).toBe(201);
    expect(response!.statusText).toBe('Created');
    expect(response!.url).toBe('https://example.test/data');
    expect(response!.headers.get('content-type')).toBe('application/json');
    const copy = response!.clone();
    expect(copy.url).toBe(response!.url);
    expect(await response!.json()).toEqual({ ok: true });
    expect(await copy.json()).toEqual({ ok: true });
    await waitFor(() => expect(untrack).toHaveBeenCalledTimes(1));
  });
  it('rejects an in-flight body read after unmount', async () => {
    let response: Response | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new ReadableStream({ start() {} }))),
    );
    function Component() {
      const guard = useLeakGuard('fetch');
      const safeFetch = useSafeFetch(guard);
      useEffect(() => {
        void safeFetch('/data').then((value) => {
          response = value;
        });
      }, [safeFetch]);
      return null;
    }
    const view = render(<Component />);
    await waitFor(() => expect(response).toBeDefined());
    const read = response!.body!.getReader().read();
    view.unmount();
    await expect(read).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('removes the caller abort listener after a response body completes', async () => {
    const caller = new AbortController();
    const remove = vi.spyOn(caller.signal, 'removeEventListener');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('done')),
    );
    let response: Response | undefined;
    function Component() {
      const guard = useLeakGuard('fetch');
      const safeFetch = useSafeFetch(guard);
      useEffect(() => {
        void safeFetch('/data', { signal: caller.signal }).then((value) => {
          response = value;
        });
      }, [safeFetch]);
      return null;
    }
    render(<Component />);
    await waitFor(() => expect(response).toBeDefined());
    expect(await response!.text()).toBe('done');
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
  });
});

describe('fetch stream listener cleanup', () => {
  it('removes the internal abort listener when the response body finishes', async () => {
    const remove = vi.spyOn(AbortSignal.prototype, 'removeEventListener');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('finished')),
    );
    let response: Response | undefined;
    let internalSignal: AbortSignal | undefined;
    vi.mocked(fetch).mockImplementation(async (_input, init) => {
      internalSignal = init?.signal ?? undefined;
      return new Response('finished');
    });
    function Component() {
      const guard = useLeakGuard('fetch');
      const safeFetch = useSafeFetch(guard);
      useEffect(() => {
        void safeFetch('/data').then((value) => {
          response = value;
        });
      }, [safeFetch]);
      return null;
    }
    render(<Component />);
    await waitFor(() => expect(response).toBeDefined());
    expect(await response!.text()).toBe('finished');
    expect(remove.mock.instances).toContain(internalSignal);
    expect(remove.mock.calls.some(([type]) => type === 'abort')).toBe(true);
  });
});
