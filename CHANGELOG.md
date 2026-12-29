# Changelog

## 2.0.0

This major release changes lifecycle behavior. Review and test upgrades in your application.

- `useSafeFetch` respects the caller's abort signal and tracks the response body until completion or cancellation. Responses with bodies use a wrapped stream; consume or cancel unused bodies, and verify integrations that rely on native `Response` details.
- Context-mode `useSafeState` follows the child component's lifetime rather than only the provider's lifetime.
- `useSafeWebSocket` and `useSafeWorker` return `null` while replacing a resource after parameters change.
- Development diagnostics activate when `NODE_ENV` is development or test. Use `globalEngine.setMode()` before mounting to configure environments where `process` is unavailable.
- `useSafeInterval` supports `startInterval.clear(id)` to stop an interval and remove its registry entry. `window.clearInterval(id)` still stops it but does not unregister it.
- Resource cleanup continues after an operation throws, and completed timeout and event operations are unregistered.

Development and production Vite scenarios and a Next.js App Router fixture are checked in Chromium. Development tooling is validated on Node.js 20 and 22; this does not by itself establish a new runtime requirement for library consumers.
