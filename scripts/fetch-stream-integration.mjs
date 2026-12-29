import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
const window = new Window({ url: 'http://localhost/' });
globalThis.window = window; globalThis.document = window.document;
const { useLeakGuard, useSafeFetch } = await import('../dist/index.mjs');
const server = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.write('first'); res.on('close', () => res.end()); });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
async function runTest(manualAbort) {
  const caller = new AbortController(); let resolveResponse, rejectResponse;
  const responsePromise = new Promise((resolve, reject) => { resolveResponse = resolve; rejectResponse = reject; });
  function Example() { const guard = useLeakGuard('http-test'); const safeFetch = useSafeFetch(guard); useEffect(() => { safeFetch(url, { signal: caller.signal }).then(resolveResponse, rejectResponse); }, [safeFetch]); return null; }
  const container = document.createElement('div'); document.body.appendChild(container); const root = createRoot(container);
  flushSync(() => root.render(React.createElement(Example)));
  try {
    const response = await responsePromise; assert.equal(response.url, url); assert.equal(response.headers.get('content-type'), 'text/plain');
    const reader = response.body.getReader(); assert.equal(new TextDecoder().decode((await reader.read()).value), 'first');
    const pending = reader.read(); if (manualAbort) caller.abort(); else flushSync(() => root.unmount());
    await assert.rejects(pending, { name: 'AbortError' });
    if (manualAbort) flushSync(() => root.unmount());
  } finally { container.remove(); }
}
try { await runTest(false); await runTest(true); console.log('Real HTTP streaming: unmount and caller cancellation passed'); }
finally { await new Promise(resolve => server.close(resolve)); window.happyDOM.abort(); }
