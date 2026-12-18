// Keeps a server-sent-events connection open and reports each message. `fetch` is used instead of
// EventSource because EventSource can't send the Authorization header.
// The app has the same code in tradelogix-app/src/lib/live-events.ts; keep both in step.

const FIRST_MESSAGE_MS = 10_000; // a proxy that holds messages back counts as no connection
const SILENCE_MS = 60_000; // the server pings every 25 s
const MAX_WAIT_MS = 30_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {(signal: AbortSignal) => Promise<Response>} connect
 * @param {(data: any) => void} onMessage
 * @param {() => void} onOffline called about every 30 s while there is no connection
 * @returns {() => void} closes it
 */
export function openLiveEvents(connect, onMessage, onOffline) {
  let stopped = false;
  let controller = null;

  const listen = async () => {
    controller = new AbortController();
    const { signal } = controller;
    const aborted = new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new Error('closed')));
    });
    aborted.catch(() => {});
    let received = false;
    let reader = null;
    let watchdog = setTimeout(() => controller.abort(), FIRST_MESSAGE_MS);
    try {
      const res = await Promise.race([connect(signal), aborted]);
      if (!res.ok || !res.body) return false;
      reader = res.body.getReader();
      const decoder = new TextDecoder();
      let text = '';
      for (;;) {
        const { done, value } = await Promise.race([reader.read(), aborted]);
        if (done) break;
        received = true;
        clearTimeout(watchdog);
        watchdog = setTimeout(() => controller.abort(), SILENCE_MS);
        text += decoder.decode(value, { stream: true });
        const events = text.split('\n\n');
        text = events.pop();
        for (const event of events) if (event.startsWith('data: ')) onMessage(JSON.parse(event.slice(6)));
      }
    } catch {
      // closed, offline or refused
    } finally {
      clearTimeout(watchdog);
      reader?.cancel().catch(() => {});
      controller.abort();
    }
    return received;
  };

  (async () => {
    let failures = 0;
    while (!stopped) {
      const wasConnected = await listen();
      if (stopped) return;
      failures = wasConnected ? 0 : failures + 1;
      const wait = wasConnected ? 1000 : Math.min(MAX_WAIT_MS, 1000 * 2 ** failures);
      // Spread out, so a server restart doesn't bring everyone back in the same moment
      await sleep(wait * (0.75 + Math.random() * 0.5));
      if (!stopped && !wasConnected) onOffline();
    }
  })();

  return () => {
    stopped = true;
    controller?.abort();
  };
}
