import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { globalEngine, useLeakGuard, useSafeInterval, useSafeEventListener, useSafeFetch, useSafeTimeout, useSafeWebSocket, useSafeWorker } from '../../src/index.ts';

globalEngine.setMode(import.meta.env.DEV ? 'development' : 'production');
window.events = { interval: 0, resize: 0, worker: 0, socket: false, fetchStarted: false, fetchAborted: false, timeout: 0 };
const onTimeout = () => window.events.timeout++;
function App() {
  const guard = useLeakGuard('BrowserTest');
  const start = useSafeInterval(guard);
  const safeFetch = useSafeFetch(guard);
  const socket = useSafeWebSocket(guard, `ws://${location.host}`);
  const worker = useSafeWorker(guard, '/worker.js');
  useSafeEventListener(guard, window, 'resize', () => window.events.resize++);
  useSafeTimeout(guard, onTimeout, 1500);
  useEffect(() => { const id = start(() => window.events.interval++, 25); return () => start.clear(id); }, [start]);
  useEffect(() => { safeFetch('/stream').then(async response => { const reader = response.body.getReader(); await reader.read(); window.events.fetchStarted = true; await reader.read(); }).catch(error => { if (error.name === 'AbortError') window.events.fetchAborted = true; }); }, [safeFetch]);
  useEffect(() => { if (!socket) return; const handler = () => { window.events.socket = true; }; socket.addEventListener('message', handler); return () => socket.removeEventListener('message', handler); }, [socket]);
  useEffect(() => { if (!worker) return; const handler = () => window.events.worker++; worker.addEventListener('message', handler); return () => worker.removeEventListener('message', handler); }, [worker]);
  return null;
}
const root = createRoot(document.getElementById('root'));
window.mountApp = () => root.render(<App />);
window.unmountApp = () => root.render(null);
window.mode = globalEngine.mode;
