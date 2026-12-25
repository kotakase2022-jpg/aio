import { randomUUID } from "node:crypto";
import { ApiError } from "@/lib/server/http";
import { generateAioArticle } from "@/lib/server/article-generation";
import {
  createArticleImagesForDraft,
  type ArticleImageFailure,
} from "@/lib/server/article-images";
import { fetchUrlContent } from "@/lib/server/content";
import { saveDraft } from "@/lib/server/drafts";
import {
  assertGenerationJobActive,
  assertGenerationJobWithinDeadline,
  DRAFT_SAVED_STEP_DETAIL,
  GENERATION_TIME_LIMIT_MESSAGE,
  generationWorkDeadlineAt,
  getGenerationJob,
  updateGenerationJob,
  updateGenerationStep,
} from "@/lib/server/generation-jobs";
import type {
  AttachedFileInput,
  ArticleDraft,
  ArticleFormPayload,
  ArticleImage,
  FetchResult,
  KeyValueInput,
} from "@/types/aio";

export async function runArticleGenerationJob(jobId: string) {
  try {
    await updateGenerationJob(jobId, (job) =>
      job.status === "canceled"
        ? job
        : {
            ...job,
            status: "running",
            startedAt: job.startedAt ?? new Date().toISOString(),
          },
    );
    await assertGenerationJobActive(jobId);
    await updateGenerationStep(jobId, "fetch_refs", "running");
    const job = await requireJob(jobId);
    const fetchedReferences = await fetchInputs(
      job.inputPayload.references,
      job.inputPayload.referenceFiles ?? [],
    );
    await updateGenerationJob(jobId, (current) => ({
      ...current,
      fetchedReferences,
    }));
    await updateGenerationStep(
      jobId,
      "fetch_refs",
      "done",
      summarizeFetch(fetchedReferences, "参照URL"),
    );

    await assertGenerationJobActive(jobId);
    await updateGenerationStep(jobId, "fetch_competitors", "running");
    const fetchedCompetitors = await fetchInputs(
      job.inputPayload.competitors,
      job.inputPayload.competitorFiles ?? [],
    );
    await updateGenerationJob(jobId, (current) => ({
      ...current,
      fetchedCompetitors,
    }));
    await updateGenerationStep(
      jobId,
      "fetch_competitors",
      "done",
      summarizeFetch(fetchedCompetitors, "競合URL"),
    );

    await assertGenerationJobActive(jobId);
    await updateGenerationStep(jobId, "merge_research", "running");
    await updateGenerationStep(
      jobId,
      "merge_research",
      "done",
      job.competitorResearch ? "AI競合調査結果を統合" : "競合調査なしで続行",
    );

    await assertGenerationJobActive(jobId);
    await updateGenerationStep(jobId, "generate_outline", "running");
    await updateGenerationStep(jobId, "generate_body", "running");
    await updateGenerationStep(jobId, "generate_meta", "running");
    await updateGenerationStep(jobId, "image_prompts", "running");
    const freshJob = await requireJob(jobId);
    const deadlineAt = generationWorkDeadlineAt(freshJob);
    const article = await generateAioArticle(
      {
        form: freshJob.inputPayload as unknown as Record<string, unknown>,
        fetchedReferences: freshJob.fetchedReferences as unknown as Array<Record<string, unknown>>,
        fetchedCompetitors: freshJob.fetchedCompetitors as unknown as Array<Record<string, unknown>>,
        competitorResearch:
          freshJob.competitorResearch as unknown as Record<string, unknown> | null | undefined,
      },
      { deadline: { at: deadlineAt, message: GENERATION_TIME_LIMIT_MESSAGE } },
    );
    await updateGenerationStep(jobId, "generate_outline", "done");
    await updateGenerationStep(jobId, "generate_body", "done");
    await updateGenerationStep(jobId, "generate_meta", "done");
    await updateGenerationStep(jobId, "image_prompts", "done");

    await assertGenerationJobActive(jobId);
    await updateGenerationStep(jobId, "images", "running");
    const imageFailures: ArticleImageFailure[] = [];
    const images = await createArticleImagesForDraft(article, freshJob.inputPayload, {
      deadlineAt,
      onImageFailure: (failure) => {
        imageFailures.push(failure);
      },
    });
    await updateGenerationStep(
      jobId,
      "images",
      "done",
      summarizeImageGeneration(images, imageFailures),
    );

    const activeJob = await assertGenerationJobActive(jobId);
    await updateGenerationStep(jobId, "save", "running");
    const now = new Date().toISOString();
    const bodyWithImages = injectImages(article.body_html, images);
    const nextDraft: ArticleDraft = {
      id: randomUUID(),
      inputPayload: stripRuntimeOnlyInput(freshJob.inputPayload),
      fetchedReferences: freshJob.fetchedReferences,
      fetchedCompetitors: freshJob.fetchedCompetitors,
      competitorResearch: freshJob.competitorResearch ?? undefined,
      aiResult: article,
      editedTitle: article.selected_title,
      editedSlug: article.suggested_slug,
      editedMetaDescription: article.meta_description,
      editedBodyHtml: bodyWithImages,
      faqItems: article.faq_items,
      tags: article.tags,
      categories: article.categories,
      images,
      author: freshJob.inputPayload.author,
      status: "draft",
      createdAt: now,
      updatedAt: now,
    };
    // Checked again with no I/O in between: a late step write must not let a save start after
    // the deadline.
    assertGenerationJobWithinDeadline(activeJob);
    await saveDraft(nextDraft);
    // Clients stop polling once they see "completed", so the completed status and the
    // finished save step must become visible in the same write.
    await updateGenerationJob(jobId, (current) => ({
      ...current,
      status: "completed",
      draft: nextDraft,
      draftId: nextDraft.id,
      completedAt: new Date().toISOString(),
      steps: current.steps.map((step) =>
        step.id === "save" ? { ...step, status: "done", detail: DRAFT_SAVED_STEP_DETAIL } : step,
      ),
    }));
  } catch (error) {
    const current = await getGenerationJob(jobId);
    if (current?.status === "canceled") {
      return;
    }

    const message = error instanceof Error ? error.message : "記事生成に失敗しました。";
    await updateGenerationJob(jobId, (job) => ({
      ...job,
      status: "failed",
      error: message,
      completedAt: new Date().toISOString(),
      steps: job.steps.map((step) =>
        step.status === "running" ? { ...step, status: "error", detail: message } : step,
      ),
    })).catch(() => undefined);
  }
}

async function requireJob(jobId: string) {
  const job = await getGenerationJob(jobId);
  if (!job) {
    throw new ApiError(
      "生成ジョブが見つかりません。",
      404,
      "古い生成状態をクリアし、もう一度「AIによる記事作成」を実行してください。",
    );
  }

  return job;
}

async function fetchInputs(inputs: KeyValueInput[], files: AttachedFileInput[] = []) {
  const urls = inputs.map((item) => item.url?.trim()).filter(Boolean) as string[];
  const results: FetchResult[] = [];

  for (const url of urls) {
    try {
      results.push(await fetchUrlContent(url));
    } catch (error) {
      results.push({
        url,
        ok: false,
        reason: error instanceof Error ? error.message : "URL本文抽出に失敗しました。",
        sourceType: "url",
      });
    }
  }

  for (const item of inputs) {
    if (item.text?.trim()) {
      results.push({
        url: "manual-text",
        title: "手動入力テキスト",
        text: item.text.trim(),
        ok: true,
        evidenceUsable: true,
        pageKind: "unknown",
        sourceType: "manual",
      });
    }
  }

  for (const file of files) {
    if (file.ok && file.text?.trim()) {
      results.push({
        url: `file:${file.name}`,
        title: file.name,
        text: file.text.trim(),
        ok: true,
        evidenceUsable: true,
        pageKind: "unknown",
        sourceType: "file",
        fileName: file.name,
        fileType: file.type,
      });
      continue;
    }

    if (!file.ok) {
      results.push({
        url: `file:${file.name}`,
        title: file.name,
        ok: false,
        reason: file.error || "添付ファイルを解析できませんでした。",
        sourceType: "file",
        fileName: file.name,
        fileType: file.type,
      });
    }
  }

  return results;
}

function summarizeFetch(results: FetchResult[], label: string) {
  const urlResults = results.filter(
    (result) => result.sourceType === "url" || /^https?:\/\//i.test(result.url),
  );
  const failed = urlResults.filter((result) => !result.ok);
  const needsManualSupport = urlResults.filter(
    (result) => result.ok && result.evidenceUsable === false,
  );
  const usable = urlResults.length - failed.length - needsManualSupport.length;
  if (urlResults.length === 0) return `${label}なし`;
  return [
    `${usable}件を記事根拠として取得`,
    needsManualSupport.length > 0 ? `${needsManualSupport.length}件は手動補足が必要` : "",
    failed.length > 0 ? `${failed.length}件失敗` : "",
  ]
    .filter(Boolean)
    .join("・");
}

function injectImages(html: string, images: ArticleImage[]) {
  let output = html;
  const featured = images.find((image) => image.slot === "featured");
  const inline = images.filter((image) => image.slot !== "featured");

  if (featured) {
    output = `${imageFigure(featured)}\n${output}`;
  }

  inline.forEach((image) => {
    output += `\n${imageFigure(image)}`;
  });

  return output;
}

function imageFigure(image: ArticleImage) {
  return `<figure data-image-slot="${image.slot}" data-image-id="${image.id}"><img src="${escapeHtml(
    image.url,
  )}" alt="${escapeHtml(image.altText)}" /><figcaption>${escapeHtml(
    image.altText,
  )}</figcaption></figure>`;
}

function stripRuntimeOnlyInput(input: ArticleFormPayload): ArticleFormPayload {
  const rest = { ...input };
  delete rest.regenerationInstruction;
  return rest;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "画像生成に失敗しました。";
}

function summarizeImageGeneration(images: ArticleImage[], failures: ArticleImageFailure[]) {
  if (failures.length === 0) {
    return `${images.length}枚を反映`;
  }

  const failureSummary = failures
    .map((failure) => `${failure.slot}: ${errorMessage(failure.error)}`)
    .join(" / ");

  if (images.length === 0) {
    return `画像生成は全て失敗しました（${failureSummary}）。画像プロンプトは保存済みのため、ドラフトの「画像のみ再作成」から再試行できます。`;
  }

  return `${images.length}枚を反映・${failures.length}枚失敗（${failureSummary}）。失敗分は「画像のみ再作成」から再試行できます。`;
}
