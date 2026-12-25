import { ApiError } from "@/lib/server/http";

type OpenAIResponse = {
  output_text?: string;
  output?: Array<{
    type?: string;
    result?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
  error?: { message?: string; code?: string };
};

type OpenAIImageResponse = {
  data?: Array<{ b64_json?: string; revised_prompt?: string; url?: string }>;
  error?: { message?: string; code?: string };
};

const OPENAI_BASE_URL = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
const DEFAULT_OPENAI_TIMEOUT_MS = 105_000;
const DEFAULT_OPENAI_MAX_RETRIES = 2;
const DEFAULT_OPENAI_RETRY_BASE_DELAY_MS = 750;
// An article or a high-quality image takes one to two minutes, so a request that starts with less
// time than this would be paid for and then given up.
const MIN_TIME_FOR_OPENAI_REQUEST_MS = 60_000;

/** When the answer must have arrived, and what the editor is told if it has not. */
export type OpenAIDeadline = { at: number; message: string };

type OpenAIRequestLimits = {
  /** Limit of each attempt. */
  timeoutMs?: number;
  /** Limit of all attempts together. It replaces timeoutMs. */
  deadline?: OpenAIDeadline;
};

export function getTextModel() {
  return cleanEnvValue(process.env.OPENAI_TEXT_MODEL) || "gpt-5.5";
}

export function getImageModel() {
  const configured = cleanEnvValue(process.env.OPENAI_IMAGE_MODEL);
  if (/^gpt-image-/.test(configured)) {
    return configured;
  }

  return "gpt-image-2";
}

function getOpenAIKey() {
  const apiKey = cleanEnvValue(process.env.OPENAI_API_KEY);
  if (!apiKey) {
    throw new ApiError(
      "OpenAI APIキーがサーバー側に設定されていません。",
      500,
      "OPENAI_API_KEYを.env.localまたはVercel Environment Variablesに設定してください。",
    );
  }
  return apiKey;
}

function cleanEnvValue(value: string | undefined) {
  return (value ?? "")
    .replace(/\uFEFF/g, "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

async function callResponsesApi(
  body: Record<string, unknown>,
  limits: OpenAIRequestLimits = {},
) {
  return callOpenAIJson<OpenAIResponse>("/responses", body, limits);
}

async function callOpenAIJson<T extends { error?: { message?: string; code?: string } }>(
  path: string,
  body: Record<string, unknown>,
  { timeoutMs = DEFAULT_OPENAI_TIMEOUT_MS, deadline }: OpenAIRequestLimits = {},
) {
  const maxRetries = getRetryCount();
  const apiKey = getOpenAIKey();
  const hasTimeForRequest = (delayMs = 0) =>
    !deadline || deadline.at - Date.now() - delayMs >= MIN_TIME_FOR_OPENAI_REQUEST_MS;
  const waitForNextAttempt = async (attempt: number, delayMs: number) => {
    if (attempt >= maxRetries || !hasTimeForRequest(delayMs)) return false;
    await wait(delayMs);
    // The wait can take longer than planned.
    return hasTimeForRequest();
  };

  if (deadline && !hasTimeForRequest()) {
    throw new ApiError(deadline.message, 504);
  }

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    let timedOut = false;
    // With a deadline a slow request may use all the time left: no second one would fit after it.
    const timer = setTimeout(
      () => {
        timedOut = true;
        controller.abort();
      },
      deadline ? deadline.at - Date.now() : timeoutMs,
    );

    let response: Response;
    let json: T;
    try {
      response = await fetch(`${OPENAI_BASE_URL}${path}`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      // Fetch resolves at headers; the deadline must also cover a stalled body.
      json = (await response.json().catch((error: unknown) => {
        if (error instanceof SyntaxError) return {};
        throw error;
      })) as T;
    } catch (error) {
      if (deadline && timedOut) {
        throw new ApiError(deadline.message, 504);
      }

      if (await waitForNextAttempt(attempt, getRetryDelayMs(attempt))) {
        continue;
      }

      const openAIError = formatOpenAITransportError(error);
      throw new ApiError(openAIError.message, openAIError.status, openAIError.detail);
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const delayMs = getRetryDelayMs(attempt, response.headers.get("retry-after"));
      if (
        isRetryableOpenAIStatus(response.status, json.error) &&
        (await waitForNextAttempt(attempt, delayMs))
      ) {
        continue;
      }

      const openAIError = formatOpenAIError(response.status, json.error);
      throw new ApiError(
        openAIError.message,
        response.status,
        openAIError.detail,
      );
    }

    return json;
  }

  throw new ApiError("OpenAI APIへのリクエストに失敗しました。時間をおいて再実行してください。", 502);
}

export async function createStructuredResponse<T>({
  model = getTextModel(),
  instructions,
  input,
  schemaName,
  schema,
  tools,
  timeoutMs,
  deadline,
  maxOutputTokens,
}: {
  model?: string;
  instructions: string;
  input: string;
  schemaName: string;
  schema: Record<string, unknown>;
  tools?: Array<Record<string, unknown>>;
  maxOutputTokens?: number;
} & OpenAIRequestLimits): Promise<T> {
  const json = await callResponsesApi({
    store: false,
    model,
    instructions,
    input,
    tools,
    max_output_tokens: maxOutputTokens,
    text: {
      format: {
        type: "json_schema",
        name: schemaName,
        strict: true,
        schema,
      },
    },
  }, { timeoutMs, deadline });

  const text = extractOutputText(json);
  if (!text) {
    throw new ApiError(
      "OpenAIの応答に構造化された出力が含まれていません。入力量を減らして再実行してください。",
      502,
    );
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(
      "OpenAIの応答JSONを解析できませんでした。入力量を減らして再実行してください。",
      502,
      text.slice(0, 500),
    );
  }
}

export async function generateImageBase64(
  prompt: string,
  { deadline }: Pick<OpenAIRequestLimits, "deadline"> = {},
) {
  const json = await callOpenAIJson<OpenAIImageResponse>("/images/generations", {
    model: getImageModel(),
    prompt,
    n: 1,
    size: cleanEnvValue(process.env.OPENAI_IMAGE_SIZE) || "1536x1024",
    quality: cleanEnvValue(process.env.OPENAI_IMAGE_QUALITY) || "high",
    output_format: "png",
    background: "opaque",
  }, { timeoutMs: 150_000, deadline });

  const image = json.data?.find((item) => item.b64_json);
  if (!image?.b64_json) {
    throw new ApiError(
      "OpenAI画像生成の応答に画像データが含まれていません。画像枚数や指示を減らして再実行してください。",
      502,
    );
  }

  return image.b64_json;
}

function formatOpenAIError(
  status: number,
  error: { message?: string; code?: string } | undefined,
) {
  const code = cleanEnvValue(error?.code);
  const rawMessage = cleanEnvValue(error?.message);
  const combined = `${code} ${rawMessage}`;
  const detail = [code, rawMessage].filter(Boolean).join(" / ") || undefined;

  if (status === 401 || /invalid.*key|incorrect.*api.*key|unauthorized/i.test(combined)) {
    return {
      message:
        "OpenAI APIキーが無効、または未承認です。Vercel Environment Variablesまたは.env.localのOPENAI_API_KEYを確認してください。",
      detail,
    };
  }

  if (
    code === "insufficient_quota" ||
    code === "billing_hard_limit_reached" ||
    /insufficient[_\s-]*quota|billing[_\s-]*hard[_\s-]*limit|current quota|billing/i.test(combined)
  ) {
    return {
      message:
        "OpenAIの請求枠または利用上限に達しています。OpenAI PlatformのBilling/Usageと、このアプリで使っているAPIキーのプロジェクトを確認してください。",
      detail,
    };
  }

  if (status === 429 || /rate|quota|limit/i.test(combined)) {
    return {
      message:
        "OpenAIのレート制限に達しました。少し時間をおくか、画像枚数・入力量を減らして再実行してください。",
      detail,
    };
  }

  if (status >= 500) {
    return {
      message:
        "OpenAI側で一時的なエラーが発生しました。数分後に再実行してください。繰り返す場合は入力量を減らしてください。",
      detail,
    };
  }

  if (status === 400) {
    return {
      message:
        "OpenAIへのリクエスト内容が不正です。入力テキスト、添付ファイル、画像生成指示を短くして再実行してください。",
      detail,
    };
  }

  return {
    message: "OpenAI APIへのリクエストに失敗しました。時間をおいて再実行してください。",
    detail,
  };
}

function formatOpenAITransportError(error: unknown) {
  const rawMessage =
    error instanceof Error ? cleanEnvValue(error.message) : cleanEnvValue(String(error));
  const detail = rawMessage || undefined;

  if (error instanceof Error && error.name === "AbortError") {
    return {
      status: 504,
      message:
        "OpenAI APIの応答がタイムアウトしました。入力量を減らすか、時間をおいて再実行してください。",
      detail,
    };
  }

  return {
    status: 502,
    message:
      "OpenAI APIへの接続に失敗しました。ネットワーク状態を確認し、時間をおいて再実行してください。",
    detail,
  };
}

function isRetryableOpenAIStatus(
  status: number,
  error: { message?: string; code?: string } | undefined,
) {
  const code = cleanEnvValue(error?.code);
  if (code === "insufficient_quota" || code === "billing_hard_limit_reached") {
    return false;
  }

  return status === 408 || status === 429 || status >= 500;
}

function getRetryCount() {
  const configured = Number(cleanEnvValue(process.env.OPENAI_MAX_RETRIES));
  if (Number.isFinite(configured) && configured >= 0) {
    return Math.min(Math.floor(configured), 4);
  }

  return DEFAULT_OPENAI_MAX_RETRIES;
}

function getRetryDelayMs(attempt: number, retryAfterHeader?: string | null) {
  const retryAfterValue = cleanEnvValue(retryAfterHeader ?? undefined);
  const retryAfter = retryAfterValue ? Number(retryAfterValue) : Number.NaN;
  if (Number.isFinite(retryAfter) && retryAfter >= 0) {
    return Math.min(retryAfter * 1000, 10_000);
  }

  const configured = Number(cleanEnvValue(process.env.OPENAI_RETRY_BASE_DELAY_MS));
  const baseDelay =
    Number.isFinite(configured) && configured >= 0
      ? configured
      : DEFAULT_OPENAI_RETRY_BASE_DELAY_MS;

  return Math.min(baseDelay * (attempt + 1), 10_000);
}

function wait(ms: number) {
  if (ms <= 0) {
    return Promise.resolve();
  }

  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractOutputText(json: OpenAIResponse) {
  if (typeof json.output_text === "string") {
    return json.output_text;
  }

  for (const item of json.output ?? []) {
    for (const content of item.content ?? []) {
      if (content.type === "output_text" && typeof content.text === "string") {
        return content.text;
      }
    }
  }

  return "";
}
