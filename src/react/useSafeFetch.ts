import { useCallback } from 'react';
import { globalEngine } from '../core/engine';

/** Preserve fetch metadata when replacing a response's body with a tracked stream. */
function preserveMetadata(response: Response, original: Response): Response {
  Object.defineProperties(response, {
    url: { configurable: true, value: original.url },
    redirected: { configurable: true, value: original.redirected },
    type: { configurable: true, value: original.type },
    clone: {
      configurable: true,
      value() {
        return preserveMetadata(Response.prototype.clone.call(this), original);
      },
    },
  });
  return response;
}

/**
 * Fetch associated with a registered component. Cancellation remains active until
 * the response body completes, is cancelled, or the component is unmounted.
 */
export function useSafeFetch(componentRef: object) {
  return useCallback(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const controller = new AbortController();
      const callerSignal =
        init?.signal ??
        (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined);
      const abortFromCaller = () => controller.abort(callerSignal?.reason);
      if (callerSignal?.aborted) abortFromCaller();
      else callerSignal?.addEventListener('abort', abortFromCaller, { once: true });

      const operationId = globalEngine.trackOperation(componentRef, {
        type: 'fetch',
        cleanup: () => controller.abort(),
        source: 'useSafeFetch',
      });
      let finished = false;
      let abortStream: (() => void) | undefined;
      const finish = () => {
        if (finished) return;
        finished = true;
        callerSignal?.removeEventListener('abort', abortFromCaller);
        if (abortStream) controller.signal.removeEventListener('abort', abortStream);
        if (operationId) globalEngine.untrackOperation(componentRef, operationId);
      };
      try {
        const response = await fetch(input, { ...init, signal: controller.signal });
        if (!response.body) {
          finish();
          return response;
        }
        const reader = response.body.getReader();
        const body = new ReadableStream<Uint8Array>({
          start(stream) {
            abortStream = () => {
              const reason = controller.signal.reason ?? new DOMException('Aborted', 'AbortError');
              stream.error(reason);
              void reader.cancel(reason).catch(() => {});
              finish();
            };
            if (controller.signal.aborted) abortStream();
            else controller.signal.addEventListener('abort', abortStream, { once: true });
          },
          async pull(stream) {
            try {
              const result = await reader.read();
              if (finished) return;
              if (result.done) {
                stream.close();
                finish();
              } else stream.enqueue(result.value);
            } catch (error) {
              if (finished) return;
              stream.error(error);
              finish();
            }
          },
          async cancel(reason) {
            try {
              await reader.cancel(reason);
            } finally {
              finish();
            }
          },
        });
        return preserveMetadata(
          new Response(body, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
          }),
          response,
        );
      } catch (error) {
        finish();
        throw error;
      }
    },
    [componentRef],
  );
}
