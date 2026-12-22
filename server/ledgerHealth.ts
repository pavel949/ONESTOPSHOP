// Bound the cost of public readiness probes and collapse concurrent requests per process.
export function createLedgerProbe(readFlag: () => Promise<boolean>, ttlMs = 5000, timeoutMs = 2500) {
  let until = 0;
  let cached = false;
  let checking: Promise<boolean> | undefined;
  return function ready(): Promise<boolean> {
    if (checking) return checking;
    if (Date.now() < until) return Promise.resolve(cached);
    let timer: ReturnType<typeof setTimeout>;
    checking = Promise.race([
      Promise.resolve().then(readFlag),
      new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), timeoutMs); }),
    ]).catch(() => false).then(ok => {
      cached = ok === true;
      until = Date.now() + ttlMs;
      return cached;
    }).finally(() => {
      clearTimeout(timer);
      checking = undefined;
    });
    return checking;
  };
}
