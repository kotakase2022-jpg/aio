import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  createStructuredResponse,
  generateImageBase64,
  getImageModel,
  getTextModel,
} from "@/lib/server/openai";

describe("OpenAI server wrapper", () => {
  beforeEach(() => {
    process.env.OPENAI_API_KEY = "test-key";
    process.env.OPENAI_TEXT_MODEL = " gpt-5.5 ";
    process.env.OPENAI_IMAGE_MODEL = "gpt-image-2";
    process.env.OPENAI_RETRY_BASE_DELAY_MS = "0";
    process.env.OPENAI_MAX_RETRIES = "2";
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test("normalizes configured model names", () => {
    expect(getTextModel()).toBe("gpt-5.5");
    expect(getImageModel()).toBe("gpt-image-2");

    process.env.OPENAI_IMAGE_MODEL = "not-an-image-model";
    expect(getImageModel()).toBe("gpt-image-2");
  });

  test("keeps the timeout active until the response body finishes", async () => {
    vi.useFakeTimers();
    process.env.OPENAI_MAX_RETRIES = "0";
    let requestSignal: AbortSignal | null | undefined;
    let bodyController: ReadableStreamDefaultController<Uint8Array>;
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options: RequestInit) => {
      requestSignal = options.signal;
      return new Response(new ReadableStream<Uint8Array>({
        start(controller) {
          bodyController = controller;
          requestSignal?.addEventListener("abort", () => {
            controller.error(new DOMException("Timed out reading body", "AbortError"));
          }, { once: true });
        },
      }));
    }));
    const result = createStructuredResponse({
      instructions: "Return JSON", input: "test", schemaName: "timeout_schema",
      schema: { type: "object" }, timeoutMs: 100,
    }).catch((error: unknown) => error);
    try {
      await vi.advanceTimersByTimeAsync(100);
      expect(requestSignal?.aborted).toBe(true);
      expect(await result).toMatchObject({ status: 504 });
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      bodyController!.error(new Error("Test cleanup"));
      await result;
    }
  });

  describe("with a deadline", () => {
    const message = "制限時間内に終わりませんでした。";

    function answerAfter(ms: number, response: () => Response) {
      return (_url: string, { signal }: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          setTimeout(() => resolve(response()), ms);
          signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
        });
    }
    const image = () => Response.json({ data: [{ b64_json: "aW1hZ2U=" }] });
    const serverError = () => Response.json({ error: { message: "overloaded", code: "server_error" } }, { status: 500 });
    const rateLimit = () =>
      Response.json({ error: { message: "slow down", code: "rate_limit" } }, { status: 429, headers: { "retry-after": "10" } });

    test("a request may use all the time that is left, and ends exactly then", async () => {
      vi.useFakeTimers();
      vi.stubGlobal("fetch", vi.fn(answerAfter(600_000, image)));
      let outcome: unknown;
      void generateImageBase64("prompt", { deadline: { at: Date.now() + 200_000, message } }).catch((error: unknown) => {
        outcome = error;
      });

      // Without a deadline this attempt would end after 150 s and a hopeless second one would start.
      await vi.advanceTimersByTimeAsync(199_999);
      expect(outcome).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      expect(outcome).toMatchObject({ status: 504, message });
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    test("an answer that arrives before the deadline is used", async () => {
      vi.useFakeTimers();
      vi.stubGlobal("fetch", vi.fn(answerAfter(199_000, image)));
      const result = generateImageBase64("prompt", { deadline: { at: Date.now() + 200_000, message } });
      await vi.advanceTimersByTimeAsync(199_000);
      await expect(result).resolves.toBe("aW1hZ2U=");
    });

    test("no request is sent when less than a minute is left", async () => {
      vi.useFakeTimers();
      vi.stubGlobal("fetch", vi.fn(answerAfter(1_000, image)));
      await expect(
        generateImageBase64("prompt", { deadline: { at: Date.now() + 59_999, message } }),
      ).rejects.toMatchObject({ status: 504, message });
      expect(fetch).not.toHaveBeenCalled();
    });

    test("a failed request is repeated while a minute is left, and not later", async () => {
      vi.useFakeTimers();
      vi.stubGlobal("fetch", vi.fn()
        .mockImplementationOnce(answerAfter(100_000, serverError))
        .mockImplementationOnce(answerAfter(50_000, image)));
      const repeated = generateImageBase64("prompt", { deadline: { at: Date.now() + 160_000, message } });
      await vi.advanceTimersByTimeAsync(150_000);
      await expect(repeated).resolves.toBe("aW1hZ2U=");
      expect(fetch).toHaveBeenCalledTimes(2);

      vi.stubGlobal("fetch", vi.fn(answerAfter(100_001, serverError)));
      const notRepeated = generateImageBase64("prompt", { deadline: { at: Date.now() + 160_000, message } })
        .catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(160_000);
      // The cause is reported, not the time limit: the server failed before the time was up.
      expect(await notRepeated).toMatchObject({
        status: 500,
        message: expect.stringContaining("OpenAI側で一時的なエラー"),
      });
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    test("the wait that a rate limit asks for counts against the time that is left", async () => {
      vi.useFakeTimers();
      vi.stubGlobal("fetch", vi.fn(answerAfter(95_000, rateLimit)));
      const result = generateImageBase64("prompt", { deadline: { at: Date.now() + 160_000, message } })
        .catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(160_000);
      expect(await result).toMatchObject({ status: 429, message: expect.stringContaining("レート制限") });
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    test.each([
      { name: "a rate limit", fail: async () => rateLimit(), status: 429 },
      { name: "a lost connection", fail: async () => { throw new TypeError("fetch failed"); }, status: 502 },
    ])("a wait after $name that ends too late is not followed by a request", async ({ fail, status }) => {
      process.env.OPENAI_RETRY_BASE_DELAY_MS = "10000";
      vi.useFakeTimers();
      vi.stubGlobal("fetch", vi.fn(fail));
      const result = generateImageBase64("prompt", { deadline: { at: Date.now() + 75_000, message } })
        .catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(9_999);
      // A busy or suspended server: the clock is 10 s further when the timer of the wait fires.
      vi.setSystemTime(Date.now() + 10_000);
      await vi.advanceTimersByTimeAsync(1);
      expect(await result).toMatchObject({ status });
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    test("a structured text response follows the same deadline", async () => {
      vi.useFakeTimers();
      vi.stubGlobal("fetch", vi.fn(answerAfter(600_000, image)));
      const result = createStructuredResponse({
        instructions: "Return JSON.", input: "{}", schemaName: "deadline_schema", schema: { type: "object" },
        timeoutMs: 1_000, deadline: { at: Date.now() + 90_000, message },
      }).catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(90_000);
      expect(await result).toMatchObject({ status: 504, message });
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });

  test("fails with Japanese setup guidance when OPENAI_API_KEY is missing", async () => {
    delete process.env.OPENAI_API_KEY;
    vi.stubGlobal("fetch", vi.fn());

    await expect(generateImageBase64("prompt")).rejects.toMatchObject({
      status: 500,
      message: "OpenAI APIキーがサーバー側に設定されていません。",
      detail: "OPENAI_API_KEYを.env.localまたはVercel Environment Variablesに設定してください。",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  test("parses structured response output_text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          output_text: JSON.stringify({ value: "ok" }),
        }),
      ),
    );

    await expect(
      createStructuredResponse<{ value: string }>({
        instructions: "Return JSON.",
        input: "{}",
        schemaName: "test_schema",
        schema: { type: "object" },
      }),
    ).resolves.toEqual({ value: "ok" });
  });

  test("fails clearly when OpenAI returns invalid JSON or API errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ output_text: "not-json" })));

    await expect(
      createStructuredResponse({
        instructions: "Return JSON.",
        input: "{}",
        schemaName: "test_schema",
        schema: { type: "object" },
      }),
    ).rejects.toMatchObject({
      status: 502,
      message:
        "OpenAIの応答JSONを解析できませんでした。入力量を減らして再実行してください。",
      detail: "not-json",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { message: "quota exceeded", code: "rate_limit" } }, { status: 429 }),
      ),
    );

    await expect(generateImageBase64("prompt")).rejects.toMatchObject({
      status: 429,
      message:
        "OpenAIのレート制限に達しました。少し時間をおくか、画像枚数・入力量を減らして再実行してください。",
      detail: "rate_limit / quota exceeded",
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test("maps missing structured output to Japanese recovery guidance", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ output: [] })));

    await expect(
      createStructuredResponse({
        instructions: "Return JSON.",
        input: "{}",
        schemaName: "test_schema",
        schema: { type: "object" },
      }),
    ).rejects.toMatchObject({
      status: 502,
      message:
        "OpenAIの応答に構造化された出力が含まれていません。入力量を減らして再実行してください。",
    });
  });

  test("retries transient OpenAI rate limits before returning a structured response", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json(
            { error: { message: "try again shortly", code: "rate_limit" } },
            { status: 429 },
          ),
        )
        .mockResolvedValueOnce(
          Response.json(
            { error: { message: "temporary overload", code: "server_error" } },
            { status: 500 },
          ),
        )
        .mockResolvedValueOnce(
          Response.json({ output_text: JSON.stringify({ value: "recovered" }) }),
        ),
    );

    await expect(
      createStructuredResponse<{ value: string }>({
        instructions: "Return JSON.",
        input: "{}",
        schemaName: "retry_schema",
        schema: { type: "object" },
      }),
    ).resolves.toEqual({ value: "recovered" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test("uses configured backoff when retryable OpenAI errors omit Retry-After", async () => {
    process.env.OPENAI_RETRY_BASE_DELAY_MS = "25";
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json(
            { error: { message: "try again shortly", code: "rate_limit" } },
            { status: 429 },
          ),
        )
        .mockResolvedValueOnce(
          Response.json({ output_text: JSON.stringify({ value: "recovered" }) }),
        ),
    );

    const result = createStructuredResponse<{ value: string }>({
      instructions: "Return JSON.",
      input: "{}",
      schemaName: "retry_schema",
      schema: { type: "object" },
    });

    await vi.advanceTimersByTimeAsync(24);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toEqual({ value: "recovered" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test("retries transient OpenAI network failures before returning a structured response", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValueOnce(new Error("fetch failed"))
        .mockRejectedValueOnce(new DOMException("The operation was aborted.", "AbortError"))
        .mockResolvedValueOnce(
          Response.json({ output_text: JSON.stringify({ value: "recovered" }) }),
        ),
    );

    await expect(
      createStructuredResponse<{ value: string }>({
        instructions: "Return JSON.",
        input: "{}",
        schemaName: "network_retry_schema",
        schema: { type: "object" },
      }),
    ).resolves.toEqual({ value: "recovered" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test("maps exhausted OpenAI network failures to Japanese recovery guidance", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("socket hang up");
    }));

    await expect(generateImageBase64("prompt")).rejects.toMatchObject({
      status: 502,
      message:
        "OpenAI APIへの接続に失敗しました。ネットワーク状態を確認し、時間をおいて再実行してください。",
      detail: "socket hang up",
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test("maps exhausted OpenAI timeouts to Japanese recovery guidance", async () => {
    process.env.OPENAI_MAX_RETRIES = "1";
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new DOMException("The operation was aborted.", "AbortError");
    }));

    await expect(generateImageBase64("prompt")).rejects.toMatchObject({
      status: 504,
      message:
        "OpenAI APIの応答がタイムアウトしました。入力量を減らすか、時間をおいて再実行してください。",
      detail: "The operation was aborted.",
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test("does not retry OpenAI insufficient quota errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          {
            error: {
              message: "You exceeded your current quota.",
              code: "insufficient_quota",
            },
          },
          { status: 429 },
        ),
      ),
    );

    await expect(generateImageBase64("prompt")).rejects.toMatchObject({
      status: 429,
      message:
        "OpenAIの請求枠または利用上限に達しています。OpenAI PlatformのBilling/Usageと、このアプリで使っているAPIキーのプロジェクトを確認してください。",
      detail: "insufficient_quota / You exceeded your current quota.",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("maps OpenAI billing hard-limit errors to project billing guidance", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          {
            error: {
              message: "Billing hard limit has been reached.",
              code: "billing_hard_limit_reached",
            },
          },
          { status: 429 },
        ),
      ),
    );

    await expect(generateImageBase64("prompt")).rejects.toMatchObject({
      status: 429,
      message:
        "OpenAIの請求枠または利用上限に達しています。OpenAI PlatformのBilling/Usageと、このアプリで使っているAPIキーのプロジェクトを確認してください。",
      detail: "billing_hard_limit_reached / Billing hard limit has been reached.",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test.each([
    [
      401,
      "invalid_api_key",
      "Incorrect API key provided",
      "OpenAI APIキーが無効、または未承認です。",
    ],
    [
      400,
      "invalid_request_error",
      "Input is too long",
      "OpenAIへのリクエスト内容が不正です。",
    ],
    [
      500,
      "server_error",
      "Temporary upstream failure",
      "OpenAI側で一時的なエラーが発生しました。",
    ],
  ])(
    "maps OpenAI HTTP %i errors to Japanese recovery messages",
    async (status, code, message, expectedMessage) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          Response.json({ error: { message, code } }, { status }),
        ),
      );

      await expect(generateImageBase64("prompt")).rejects.toMatchObject({
        status,
        message: expect.stringContaining(expectedMessage),
        detail: `${code} / ${message}`,
      });
    },
  );

  test("maps uncommon OpenAI HTTP errors to Japanese fallback guidance", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { message: "unexpected upstream response", code: "teapot" } },
          { status: 418 },
        ),
      ),
    );

    await expect(generateImageBase64("prompt")).rejects.toMatchObject({
      status: 418,
      message: "OpenAI APIへのリクエストに失敗しました。時間をおいて再実行してください。",
      detail: "teapot / unexpected upstream response",
    });
  });

  test("returns generated image base64 when present", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ data: [{ b64_json: "aW1hZ2U=" }] })),
    );

    await expect(generateImageBase64("prompt")).resolves.toBe("aW1hZ2U=");
  });

  test("maps image responses without base64 data to Japanese recovery guidance", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ data: [{ url: "https://example.test/image.png" }] }),
      ),
    );

    await expect(generateImageBase64("prompt")).rejects.toMatchObject({
      status: 502,
      message:
        "OpenAI画像生成の応答に画像データが含まれていません。画像枚数や指示を減らして再実行してください。",
    });
  });
});
