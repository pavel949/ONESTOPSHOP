import { onLog } from 'firebase/app';

// The real SDK retries a broken Listen stream with up to 60s * 1.5 jitter.
// Allow one such recovery only for this emulator transport failure. All
// application assertions, live subscriptions and normal deadlines stay intact.
export function observeListenRecovery() {
  let recoveryDeadline = 0;
  onLog(({ message }) => {
    if (!recoveryDeadline && /RESOURCE_EXHAUSTED: Received message larger than max/.test(message)) {
      recoveryDeadline = Date.now() + 95_000;
    }
  });
  return {
    deadline: (normal: number) => Math.max(normal, recoveryDeadline),
    stop: () => onLog(null),
  };
}
