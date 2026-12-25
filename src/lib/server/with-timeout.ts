import { ApiError } from "@/lib/server/http";

/** Rejects with a 504 once the time is up. The work itself is not stopped, only no longer awaited. */
export async function withTimeout<T>(work: Promise<T>, timeoutMs: number, message: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ApiError(message, 504)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
