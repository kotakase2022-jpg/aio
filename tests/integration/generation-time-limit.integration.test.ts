import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { sampleArticleResult, sampleFormPayload } from "../fixtures/article";
import { restoreProcessEnv, snapshotProcessEnv } from "../helpers/env";
import type { ArticleDraft, ArticleFormPayload, GenerationJob } from "@/types/aio";

// Only the upload is replaced: the OpenAI client, the image step, the job runner and the draft
// store are the real ones, with a clock that moves only when a test moves it.
vi.mock("@/lib/server/storage", () => ({
  storeAsset: vi.fn(),
  deleteStoredAssets: vi.fn(async () => undefined),
}));
// after() works only while Next.js handles a request.
vi.mock("next/server", () => ({ after: vi.fn() }));

const SECOND = 1000;
const TIME_LIMIT_REASON = "制限時間内に画像の作成が終わりませんでした。";
const processEnvSnapshot = snapshotProcessEnv();
let tempDir = "";

type PendingRequest = { signal: AbortSignal; answer: (body: unknown) => void };
const textRequests: PendingRequest[] = [];
const imageRequests: PendingRequest[] = [];

beforeEach(async () => {
  tempDir = await mkdtemp(path.join(os.tmpdir(), "aio-time-limit-"));
  Object.assign(process.env, {
    AIO_LOCAL_DATA_DIR: tempDir,
    NEXT_PUBLIC_SUPABASE_URL: "",
    SUPABASE_SERVICE_ROLE_KEY: "",
    SUPABASE_GATEWAY_TOKEN: "",
    VERCEL: "",
    OPENAI_API_KEY: "test-key",
    OPENAI_MAX_RETRIES: "2",
    OPENAI_RETRY_BASE_DELAY_MS: "0",
  });
  textRequests.length = 0;
  imageRequests.length = 0;
  vi.clearAllMocks();
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.stubGlobal("fetch", vi.fn(answerOnlyWhenTold));
  const { storeAsset } = await import("@/lib/server/storage");
  vi.mocked(storeAsset).mockImplementation(async ({ filename }) => ({
    url: `https://assets.example.com/${filename}`,
    path: `generated/${filename}`,
    mode: "supabase" as const,
  }));
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await rm(tempDir, { recursive: true, force: true });
  restoreProcessEnv(processEnvSnapshot);
});

describe("time limit of an article generation", () => {
  test("images that never finish do not cost the article: it is saved without them", async () => {
    const { job, run } = await startJob({ imageCount: 2 });
    await finishText(140 * SECOND);
    await until(() => imageRequests.length === 2);

    await vi.advanceTimersByTimeAsync(129 * SECOND);
    expect(imageRequests.some((request) => request.signal.aborted)).toBe(false);
    await vi.advanceTimersByTimeAsync(1 * SECOND);
    await finished(run);

    const completed = await readJob(job.id);
    expect(completed.status).toBe("completed");
    expect(completed.steps.map((step) => step.status)).toEqual(completed.steps.map(() => "done"));
    const detail = completed.steps.find((step) => step.id === "images")?.detail;
    expect(detail).toContain("画像生成は全て失敗しました");
    expect(detail).toContain(`featured: ${TIME_LIMIT_REASON}`);
    expect(detail).toContain(`inline-1: ${TIME_LIMIT_REASON}`);
    expect(detail).toContain("「画像のみ再作成」から再試行できます");
    const draft = await readDraft(completed.draftId!);
    expect(draft.editedTitle).toBe(sampleArticleResult.selected_title);
    expect(draft.images).toEqual([]);
    // The prompts stay with the article, so 「画像のみ再作成」 can make the images later.
    expect(draft.aiResult.image_prompts).toHaveLength(2);
    // Both requests are ended, and none is sent again.
    expect(imageRequests.map((request) => request.signal.aborted)).toEqual([true, true]);
  });

  test("an image that finished in time stays in the article when another one does not", async () => {
    const { job, run } = await startJob({ imageCount: 2 });
    await finishText(100 * SECOND);
    await until(() => imageRequests.length === 2);
    await vi.advanceTimersByTimeAsync(80 * SECOND);
    imageRequests[0].answer(imageAnswer());

    await vi.advanceTimersByTimeAsync(90 * SECOND);
    await finished(run);

    const completed = await readJob(job.id);
    expect(completed.status).toBe("completed");
    const detail = completed.steps.find((step) => step.id === "images")?.detail;
    expect(detail).toBe(
      `1枚を反映・1枚失敗（inline-1: ${TIME_LIMIT_REASON}）。失敗分は「画像のみ再作成」から再試行できます。`,
    );
    const draft = await readDraft(completed.draftId!);
    expect(draft.images.map((image) => image.slot)).toEqual(["featured"]);
    expect(draft.editedBodyHtml).toContain("https://assets.example.com/featured.png");
  });

  test("an image that is ready just before the limit still gets the time to be stored", async () => {
    const { storeAsset } = await import("@/lib/server/storage");
    vi.mocked(storeAsset).mockImplementation(uploadThatTakes(9 * SECOND));
    const { job, run } = await startJob({ imageCount: 1 });
    await finishText(100 * SECOND);
    await until(() => imageRequests.length === 1);
    await vi.advanceTimersByTimeAsync(169 * SECOND);
    imageRequests[0].answer(imageAnswer());
    await until(() => vi.mocked(storeAsset).mock.calls.length === 1);
    await vi.advanceTimersByTimeAsync(9 * SECOND);
    await finished(run);

    const completed = await readJob(job.id);
    expect(completed.steps.find((step) => step.id === "images")?.detail).toBe("1枚を反映");
    expect((await readDraft(completed.draftId!)).images.map((image) => image.slot)).toEqual(["featured"]);
  });

  test("an upload that hangs is given up 20 seconds before the server limit", async () => {
    const { storeAsset } = await import("@/lib/server/storage");
    vi.mocked(storeAsset).mockImplementation(() => new Promise(() => undefined));
    const { job, run } = await startJob({ imageCount: 1 });
    await finishText(100 * SECOND);
    await until(() => imageRequests.length === 1);
    await vi.advanceTimersByTimeAsync(165 * SECOND);
    imageRequests[0].answer(imageAnswer());
    await until(() => vi.mocked(storeAsset).mock.calls.length === 1);
    await vi.advanceTimersByTimeAsync(15 * SECOND);
    await finished(run);

    const completed = await readJob(job.id);
    expect(completed.status).toBe("completed");
    expect(completed.steps.find((step) => step.id === "images")?.detail).toContain(TIME_LIMIT_REASON);
    expect((await readDraft(completed.draftId!)).images).toEqual([]);
  });

  test("an image that is stored after it was given up is deleted, because no article has it", async () => {
    const { after } = await import("next/server");
    const { deleteStoredAssets, storeAsset } = await import("@/lib/server/storage");
    vi.mocked(storeAsset).mockImplementation(uploadThatTakes(20 * SECOND));
    const { job, run } = await startJob({ imageCount: 1 });
    await finishText(100 * SECOND);
    await until(() => imageRequests.length === 1);
    await vi.advanceTimersByTimeAsync(165 * SECOND);
    imageRequests[0].answer(imageAnswer());
    await until(() => vi.mocked(storeAsset).mock.calls.length === 1);
    await vi.advanceTimersByTimeAsync(15 * SECOND);
    await finished(run);

    // The article does not wait for it.
    expect((await readJob(job.id)).status).toBe("completed");
    expect(deleteStoredAssets).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5 * SECOND);
    expect(deleteStoredAssets).toHaveBeenCalledExactlyOnceWith(["generated/featured.png"]);
    // Nothing else keeps the server running for the upload once the job is done.
    expect(after).toHaveBeenCalledExactlyOnceWith(expect.any(Promise));
  });

  test("no image is paid for when the text leaves too little time", async () => {
    const { job, run } = await startJob({ imageCount: 2 });
    await finishText(215 * SECOND);
    await finished(run);

    expect(imageRequests).toHaveLength(0);
    const completed = await readJob(job.id);
    expect(completed.status).toBe("completed");
    expect(completed.steps.find((step) => step.id === "images")?.detail).toContain(TIME_LIMIT_REASON);
    expect((await readDraft(completed.draftId!)).editedTitle).toBe(sampleArticleResult.selected_title);
  });

  test("a text that never finishes ends the job inside the limit, with a message that does not blame the input", async () => {
    const { job, run } = await startJob({ imageCount: 1 });
    await until(() => textRequests.length === 1);
    await vi.advanceTimersByTimeAsync(269 * SECOND);
    expect(textRequests[0].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1 * SECOND);
    await finished(run);

    const failed = await readJob(job.id);
    expect(failed.status).toBe("failed");
    expect(failed.error).toContain("記事生成が制限時間を超えたため停止しました");
    expect(failed.error).toContain("入力内容の誤りではありません");
    expect(failed.error).toContain("もう一度「AIによる記事作成」を実行してください");
    expect(failed.error).not.toContain("入力内容を確認し");
    expect(failed.steps.find((step) => step.id === "generate_body")).toMatchObject({
      status: "error",
      detail: failed.error,
    });
    expect(textRequests).toHaveLength(1);
    expect(imageRequests).toHaveLength(0);
  });

  test("the text and the images end 30 seconds before the server limit, which leaves time to save", async () => {
    const jobs = await import("@/lib/server/generation-jobs");
    const { maxDuration } = await import("@/app/api/generation-jobs/route");
    const job = await jobs.createGenerationJob({ inputPayload: sampleFormPayload });

    const deadline = jobs.generationWorkDeadlineAt(job) - Date.parse(job.createdAt);
    expect(maxDuration * SECOND - deadline).toBeGreaterThanOrEqual(30 * SECOND);
  });
});

describe("time limit of 画像のみ再作成", () => {
  test("keeps the image that finished and answers before the server cuts the request off", async () => {
    const draft = await saveArticleWithoutImages();
    const { POST, maxDuration } = await import("@/app/api/generate-image/route");
    const startedAt = Date.now();
    const response = POST(regenerationRequest(draft, ["featured", "inline-1"]));
    await until(() => imageRequests.length === 2);
    await vi.advanceTimersByTimeAsync(60 * SECOND);
    imageRequests[0].answer(imageAnswer());
    await vi.advanceTimersByTimeAsync(90 * SECOND);

    const answered = await finished(response);
    expect(Date.now() - startedAt).toBeLessThanOrEqual((maxDuration - 20) * SECOND);
    expect(answered.status).toBe(200);
    const json = (await answered.json()) as { draft: ArticleDraft; failures: unknown[] };
    expect(json.failures).toEqual([{ slot: "inline-1", error: TIME_LIMIT_REASON }]);
    expect(json.draft.images.map((image) => image.slot)).toEqual(["featured"]);
    expect((await readDraft(draft.id)).images.map((image) => image.slot)).toEqual(["featured"]);
  });

  test("reports the time limit when no image finished, and leaves the article as it was", async () => {
    const draft = await saveArticleWithoutImages();
    const { POST } = await import("@/app/api/generate-image/route");
    const response = POST(regenerationRequest(draft, ["featured"]));
    await until(() => imageRequests.length === 1);
    await vi.advanceTimersByTimeAsync(150 * SECOND);

    const answered = await finished(response);
    expect(answered.status).toBe(504);
    expect(await answered.json()).toMatchObject({ ok: false, error: TIME_LIMIT_REASON });
    expect(imageRequests).toHaveLength(1);
    expect(await readDraft(draft.id)).toEqual(draft);
  });
});

async function startJob({ imageCount }: { imageCount: ArticleFormPayload["imageCount"] }) {
  const { createGenerationJob } = await import("@/lib/server/generation-jobs");
  const { runArticleGenerationJob } = await import("@/lib/server/article-generation-job-runner");
  const job = await createGenerationJob({
    inputPayload: {
      ...sampleFormPayload,
      references: [{ id: "manual", text: "Manual evidence" }],
      imageCount,
    },
  });
  return { job, run: runArticleGenerationJob(job.id) };
}

/** Lets the text take this long, then answers it with an article that asks for two images. */
async function finishText(durationMs: number) {
  await until(() => textRequests.length === 1);
  await vi.advanceTimersByTimeAsync(durationMs);
  textRequests[0].answer({
    output_text: JSON.stringify({
      ...sampleArticleResult,
      image_prompts: [
        ...sampleArticleResult.image_prompts,
        { slot: "inline-1", purpose: "Inline image", prompt: "Workflow visual", alt_text: "Workflow" },
      ],
    }),
  });
}

function uploadThatTakes(durationMs: number) {
  return async ({ filename }: { filename: string }) => {
    await new Promise((resolve) => setTimeout(resolve, durationMs));
    return { url: `https://assets.example.com/${filename}`, path: `generated/${filename}`, mode: "supabase" as const };
  };
}

function imageAnswer() {
  return { data: [{ b64_json: Buffer.from("image").toString("base64") }] };
}

async function saveArticleWithoutImages() {
  const { createSampleDraft } = await import("../fixtures/article");
  const { saveDraft } = await import("@/lib/server/drafts");
  const draft = createSampleDraft({ images: [] });
  await saveDraft(draft);
  return draft;
}

function regenerationRequest(draft: ArticleDraft, slots: string[]) {
  return new Request("http://localhost/api/generate-image", {
    method: "POST",
    body: JSON.stringify({
      draft,
      requests: slots.map((slot) => ({ slot, prompt: `Editorial visual for ${slot}`, altText: slot })),
    }),
  });
}

async function readJob(id: string): Promise<GenerationJob> {
  const { getGenerationJob } = await import("@/lib/server/generation-jobs");
  return (await getGenerationJob(id))!;
}

async function readDraft(id: string): Promise<ArticleDraft> {
  const { getDraft } = await import("@/lib/server/drafts");
  return (await getDraft(id))!;
}

/** Stands in for OpenAI: a request is answered by the test, or ends when the client gives it up. */
function answerOnlyWhenTold(url: string, init: RequestInit) {
  const signal = init.signal!;
  return new Promise<Response>((resolve, reject) => {
    const requests = url.endsWith("/images/generations") ? imageRequests : textRequests;
    requests.push({ signal, answer: (body) => resolve(Response.json(body)) });
    signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
  });
}

/** Waits in real time, because the stores read and write real files while the clock stands still. */
async function until(condition: () => boolean) {
  const startedAt = performance.now();
  while (!condition()) {
    if (performance.now() - startedAt > 3000) throw new Error("The expected request was never made.");
    await new Promise((resolve) => setImmediate(resolve));
  }
}

async function finished<T>(work: Promise<T>): Promise<T> {
  let done = false;
  void work.then(() => (done = true), () => (done = true));
  await until(() => done).catch(() => {
    throw new Error("Still running although the time limit has passed.");
  });
  return work;
}
