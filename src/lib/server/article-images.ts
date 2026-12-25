import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { truncatePromptLine } from "@/lib/prompt-text";
import { ApiError } from "@/lib/server/http";
import { generateImageBase64 } from "@/lib/server/openai";
import { deleteStoredAssets, storeAsset } from "@/lib/server/storage";
import { withTimeout } from "@/lib/server/with-timeout";
import type {
  ArticleFormPayload,
  ArticleGenerationResult,
  ArticleImage,
  ImagePrompt,
} from "@/types/aio";

const IMAGE_TIME_LIMIT_MESSAGE = "制限時間内に画像の作成が終わりませんでした。";
// An image that is ready just before the deadline still gets this long to be stored.
const IMAGE_STORE_GRACE_MS = 10_000;

export type ArticleImageFailure = {
  slot: "featured" | "inline-1" | "inline-2";
  prompt: string;
  altText: string;
  error: unknown;
};

export async function createGeneratedArticleImage({
  prompt,
  slot,
  altText,
  signal,
  deadlineAt,
}: {
  prompt: string;
  slot: "featured" | "inline-1" | "inline-2";
  altText?: string;
  signal?: AbortSignal;
  /** An image that is not ready by then is given up, so the caller can still save its article. */
  deadlineAt: number;
}) {
  throwIfImageRequestAborted(signal);
  const finalPrompt = buildProductionImagePrompt(prompt, slot);
  const imageBase64 = await generateImageBase64(finalPrompt, {
    deadline: { at: deadlineAt, message: IMAGE_TIME_LIMIT_MESSAGE },
  });
  throwIfImageRequestAborted(signal);
  const upload = storeAsset({
    buffer: Buffer.from(imageBase64, "base64"),
    contentType: "image/png",
    filename: `${slot}.png`,
    folder: "generated",
  });
  const stored = await withTimeout(
    upload,
    deadlineAt + IMAGE_STORE_GRACE_MS - Date.now(),
    IMAGE_TIME_LIMIT_MESSAGE,
  ).catch((error: unknown) => {
    // An upload that was given up goes on. If it succeeds after all, no article has its image, so
    // it is deleted. after() keeps the server running for this once the article is saved.
    after(upload.then(({ path }) => deleteStoredAssets([path]), () => undefined));
    throw error;
  });

  return {
    id: randomUUID(),
    slot,
    url: stored.url,
    path: stored.path,
    prompt: finalPrompt,
    altText: altText ?? "",
    source: "generated",
  } satisfies ArticleImage;
}

function throwIfImageRequestAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new ApiError(
      "画像生成が中断されました。通信状態を確認して、もう一度実行してください。",
      499,
    );
  }
}

export async function createArticleImagesForDraft(
  article: ArticleGenerationResult,
  form: ArticleFormPayload,
  options: {
    deadlineAt: number;
    onImageFailure?: (failure: ArticleImageFailure) => void;
  },
) {
  const imageCount = normalizeImageCount(form.imageCount);
  if (imageCount === 0) {
    return [];
  }

  if (form.visualTone.mode === "upload" && form.visualTone.uploadedImageUrl) {
    return [
      {
        id: randomUUID(),
        slot: "featured" as const,
        url: form.visualTone.uploadedImageUrl,
        path: form.visualTone.uploadedImagePath,
        prompt: form.visualTone.uploadedImageName || "Uploaded article image",
        altText: article.selected_title,
        source: "uploaded" as const,
      },
    ];
  }

  const toneText =
    form.visualTone.mode === "custom" ? form.visualTone.custom : form.visualTone.preset;
  const prompts = normalizePromptsForImageCreation(article, imageCount).map((prompt) => ({
    ...prompt,
    prompt: buildArticleImagePrompt(prompt.prompt, toneText, article),
  }));

  const results = await Promise.allSettled(
    prompts.map((prompt) =>
      createGeneratedArticleImage({
        prompt: prompt.prompt,
        slot: prompt.slot,
        altText: prompt.alt_text,
        deadlineAt: options.deadlineAt,
      }),
    ),
  );

  return results.flatMap((result, index) => {
    if (result.status === "fulfilled") {
      return [result.value];
    }

    options.onImageFailure?.({
      slot: prompts[index].slot,
      prompt: prompts[index].prompt,
      altText: prompts[index].alt_text,
      error: result.reason,
    });
    return [];
  });
}

function normalizePromptsForImageCreation(
  article: ArticleGenerationResult,
  imageCount: number,
): ImagePrompt[] {
  const slots = ["featured", "inline-1", "inline-2"] as const;
  const requestedSlots = slots.slice(0, imageCount);

  return requestedSlots.map((slot, index) => {
    const existing = article.image_prompts.find((prompt) => prompt.slot === slot);
    if (existing) {
      return existing;
    }

    return {
      slot,
      purpose:
        slot === "featured" ? "Article featured image" : "Article body explanatory image",
      prompt: fallbackImagePrompt(article, slot, index),
      alt_text: `${article.selected_title} - ${
        slot === "featured" ? "featured image" : "explanatory image"
      }`,
    };
  });
}

function fallbackImagePrompt(
  article: Pick<ArticleGenerationResult, "selected_title" | "headings" | "key_takeaways">,
  slot: "featured" | "inline-1" | "inline-2",
  index: number,
) {
  const heading =
    article.headings[index]?.text ?? article.headings[0]?.text ?? article.selected_title;
  const takeaway = article.key_takeaways[index] ?? article.key_takeaways[0] ?? "";
  const role = slot === "featured" ? "hero editorial visual" : "inline explanatory visual";

  return [
    `${role} for ${article.selected_title}`,
    `Focus topic: ${heading}`,
    takeaway ? `Concrete takeaway: ${takeaway}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildProductionImagePrompt(
  prompt: string,
  slot: "featured" | "inline-1" | "inline-2",
) {
  const slotDirection =
    slot === "featured"
      ? "Create a 3:2 landscape hero image with one strong focal concept and enough clean negative space for an article header."
      : "Create a 3:2 landscape inline explanatory visual: one clean concept, diagram-like composition, simple abstract cards, arrows, or icons without readable labels.";

  return [
    prompt.trim(),
    "",
    "Production quality requirements:",
    slotDirection,
    "The image must look like a premium Japanese editorial visual appropriate for the article audience and the user's requested tone.",
    "Use a refined editorial composition, crisp geometry, coherent perspective, balanced margins, subtle depth, and polished lighting.",
    "Prefer a clean white or light-gray base with restrained accent colors that match the requested tone. Avoid cheap stock-photo aesthetics.",
    "Do not include readable text, random letters, logos, watermarks, fake UI screenshots, cluttered charts, distorted hands, or unnecessary faces.",
    "Avoid dark blurry abstract backgrounds, neon overload, cartoon clip-art, and generic AI-art poster styling unless explicitly requested.",
  ].join("\n");
}

function buildArticleImagePrompt(
  basePrompt: string,
  toneText: string | undefined,
  article: Pick<ArticleGenerationResult, "article_summary" | "headings" | "key_takeaways">,
) {
  return [
    basePrompt,
    "",
    `Visual tone from user: ${toneText || "clean Japanese editorial style appropriate for the article audience"}`,
    `Article summary anchor: ${truncatePromptLine(article.article_summary, 220)}`,
    `Key takeaways to visualize: ${article.key_takeaways.slice(0, 3).map((item) => truncatePromptLine(item, 80)).join(" / ")}`,
    `Relevant headings: ${article.headings.slice(0, 4).map((heading) => truncatePromptLine(heading.text, 80)).join(" / ")}`,
    "Create a premium 3:2 landscape editorial visual for the Japanese article and its intended audience.",
    "Use a refined editorial composition that follows the requested tone, with clean geometry, subtle depth, balanced margins, and a clear focal concept.",
    "Make the visual article-specific: show the concrete workflow, decision points, evidence/source checks, or comparison axes implied by the article anchors.",
    "Avoid text-heavy layouts, readable text, random letters, logos, watermarks, fake UI screenshots, cluttered charts, unnecessary people, and cheap stock-photo aesthetics.",
  ].join("\n");
}

function normalizeImageCount(value: unknown) {
  const parsed = Number(value);
  return [0, 1, 2, 3].includes(parsed) ? parsed : 2;
}
