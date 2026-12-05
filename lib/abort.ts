import { addAbortListener } from "node:events";

/** Bounds the caller's wait for operations that lack AbortSignal support. */
export async function untilAborted<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  let subscription: ReturnType<typeof addAbortListener> | undefined;
  const aborted = new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    else subscription = addAbortListener(signal, () => reject(signal.reason));
  });
  try {
    return await Promise.race([operation, aborted]);
  } finally {
    subscription?.[Symbol.dispose]();
  }
}
