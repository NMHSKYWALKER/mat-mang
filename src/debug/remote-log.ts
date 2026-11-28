// Dev only: sends this device's errors and key events to the dev server's terminal, so a
// phone on USB (or Wi-Fi) reports what happened without opening its DevTools.
// Compiled out of production builds (import.meta.hot is undefined there).

type Level = 'info' | 'warn' | 'error';

export function rlog(message: string, level: Level = 'info'): void {
  import.meta.hot?.send('mm:log', { level, message: String(message).slice(0, 2000) });
}

export function installRemoteLog(): void {
  if (!import.meta.hot) return;
  for (const level of ['warn', 'error'] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      rlog(args.map((a) => (a instanceof Error ? `${a.message}\n${a.stack ?? ''}` : typeof a === 'string' ? a : safeJson(a))).join(' '), level);
    };
  }
  window.addEventListener('error', (e) => rlog(`${e.message} @ ${e.filename}:${e.lineno}`, 'error'));
  window.addEventListener('unhandledrejection', (e) => rlog(`unhandled rejection: ${String(e.reason)}`, 'error'));
  const describe = () =>
    `${window.innerWidth}×${window.innerHeight} css px · dpr ${devicePixelRatio.toFixed(2)} · ${screen.orientation?.type ?? '?'}` +
    `${document.fullscreenElement ? ' · fullscreen' : ''}`;
  rlog(`hello from ${navigator.userAgent} · ${describe()}`);
  addEventListener('resize', debounce(() => rlog(`resized: ${describe()}`), 400));
}

function safeJson(v: unknown): string {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

function debounce(fn: () => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(t);
    t = setTimeout(fn, ms);
  };
}
