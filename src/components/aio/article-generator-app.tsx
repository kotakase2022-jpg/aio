"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileText,
  Loader2,
  Maximize2,
  Plus,
  RefreshCcw,
  Save,
  Send,
  Sparkles,
  StopCircle,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  evaluateArticleQuality,
  type ArticleQualityEvaluation,
} from "@/lib/article-quality";
import { formatJaDateTime } from "@/lib/date";
import {
  findSourceNameMentions,
  formatSourceLabel,
  SOURCE_LINK_LABEL,
  SOURCE_SECTION_HEADING,
  updateDeclaredSourceLabel,
} from "@/lib/article-sources";
import {
  buildDraftArticleHtml,
  collectDraftSourceList,
  FAQ_SECTION_HEADING,
  type DraftSourceListItem,
} from "@/lib/draft-html";
import { evaluateFaqQuality } from "@/lib/faq-quality";
import {
  formatGenerationRequirementMessage,
  getMissingGenerationRequirements,
  hasUsablePrimaryInformation,
  hasUsableReferenceInput,
  hasUsableVisualTone,
} from "@/lib/generation-requirements";
import { evaluateImageAltQuality } from "@/lib/image-alt-quality";
import { evaluateMetaDescriptionQuality } from "@/lib/meta-description-quality";
import { truncatePromptLine } from "@/lib/prompt-text";
import {
  primaryInformationOptions,
  primaryInformationTypesForRestore,
  type PrimaryInformationType,
} from "@/lib/primary-information";
import { qualityCheckEditGuidance } from "@/lib/quality-edit-guidance";
import { qualityRegenerationAction } from "@/lib/quality-regeneration-action";
import { evaluateTitleQuality } from "@/lib/title-quality";
import {
  ARTICLE_ATTACHMENT_ACCEPT,
  ARTICLE_IMAGE_ACCEPT,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_LABEL,
} from "@/lib/upload-policy";
import { cn, joinCsv, splitCsv } from "@/lib/utils";
import { STANDARD_WORDPRESS_POST_TYPE } from "@/lib/wordpress-post-types";
import type {
  AttachedFileInput,
  ArticleStructure,
  ArticleElementMode,
  ArticleDraft,
  ArticleFormPayload,
  ArticleGenerationResult,
  ArticleImage,
  AudienceType,
  AuthorInput,
  CompetitorResearchResult,
  FetchResult,
  FaqItem,
  GenerationJob,
  GenerationLogPage,
  GenerationLogSummary,
  GenerationStep,
  ImageCount,
  KeyTakeawaysMode,
  KeyValueInput,
  ThemeCandidate,
  ThemeCandidateResult,
  VisualToneInput,
  WordCount,
  WordpressConnection,
  WordpressPostType,
} from "@/types/aio";

const activeGenerationJobStorageKey = "aio-active-generation-job-id";
// When this browser started (or first lost track of) the stored job.
const activeGenerationJobStartedAtStorageKey = "aio-active-generation-job-started-at";
// The generation worker stops after 300 s and the server fails a stuck job after 6 minutes, so
// beyond this a stored job can no longer be generating, even if its status cannot be read.
const generationJobMaxRuntimeMs = 7 * 60 * 1000;
const generationLogPageSize = 20;
const generationLogRefreshLimit = 100;
// Saves normally finish within seconds; after this the result is reported as unconfirmed.
const draftSubmissionTimeoutMs = 60_000;
const generationPollTimeoutMs = 20_000;
const generationPollUnconfirmedAttempts = 4;
const lastClosingTextStorageKey = "aio-last-closing-text";
const lastAuthorStorageKey = "aio-last-author";
// The 投稿先 last chosen for a WordPress site, so the next visit to that site selects it again.
const wordpressPostTypeStoragePrefix = "aio-wordpress-post-type:";
const generatedImageSlotOrder = ["featured", "inline-1", "inline-2"] as const;

function getGeneratedImageSlots(images: ArticleImage[]) {
  return new Set(
    images
      .filter((image) => image.source === "generated")
      .map((image) => image.slot),
  );
}

function getMissingGeneratedImagePrompts(
  imagePrompts: ArticleGenerationResult["image_prompts"],
  images: ArticleImage[],
  requestedImageCount?: ImageCount,
) {
  const expectedPrompts =
    typeof requestedImageCount === "number"
      ? imagePrompts.filter((prompt) =>
          generatedImageSlotOrder.slice(0, requestedImageCount).includes(prompt.slot),
        )
      : imagePrompts;
  const generatedImageSlots = getGeneratedImageSlots(images);
  return expectedPrompts.filter((prompt) => !generatedImageSlots.has(prompt.slot));
}

const tonePresets = [
  "シンプルなBtoBホワイトペーパー風",
  "金融機関向けの信頼感あるトーン",
  "SaaSプロダクト紹介風",
  "コンサルティング資料風",
  "近未来的なAI/テクノロジー風",
  "温かみのある中小企業支援風",
  "ミニマルな図解・インフォグラフィック風",
];

const imageCountOptions: ImageCount[] = [0, 1, 2, 3];
const wordCountOptions: WordCount[] = [1000, 2000, 3000, 4000, 5000, 6000];

type InputWizardStepId =
  | "references"
  | "competitors"
  | "theme"
  | "primary-info"
  | "visual-tone"
  | "word-count";

const inputWizardSteps: Array<{
  id: InputWizardStepId;
  label: string;
  required: boolean;
}> = [
  { id: "references", label: "参照情報", required: true },
  { id: "competitors", label: "競合情報", required: false },
  { id: "theme", label: "テーマ・結び・執筆者", required: false },
  { id: "primary-info", label: "AIOのための一次情報", required: true },
  { id: "visual-tone", label: "画像トーン", required: true },
  { id: "word-count", label: "文字数", required: false },
];

const generationSteps: GenerationStep[] = [
  { id: "fetch_refs", label: "参照URL本文抽出", status: "pending" },
  { id: "fetch_competitors", label: "競合URL本文抽出", status: "pending" },
  { id: "merge_research", label: "競合調査統合", status: "pending" },
  { id: "generate_outline", label: "記事構成案生成", status: "pending" },
  { id: "generate_body", label: "AIO本文生成", status: "pending" },
  { id: "generate_meta", label: "タイトル・メタ・FAQ生成", status: "pending" },
  { id: "image_prompts", label: "画像プロンプト生成", status: "pending" },
  { id: "images", label: "画像生成または反映", status: "pending" },
  { id: "save", label: "ドラフト保存", status: "pending" },
];

type ApiResult<T> = T & { ok: boolean; error?: string; detail?: string };

const blankInput = (): KeyValueInput => ({ id: crypto.randomUUID(), url: "", text: "" });

export function ArticleGeneratorApp() {
  const [references, setReferences] = useState<KeyValueInput[]>([blankInput()]);
  const [competitors, setCompetitors] = useState<KeyValueInput[]>([blankInput()]);
  const [referenceFiles, setReferenceFiles] = useState<AttachedFileInput[]>([]);
  const [competitorFiles, setCompetitorFiles] = useState<AttachedFileInput[]>([]);
  const [theme, setTheme] = useState("");
  const [audienceType, setAudienceType] = useState<AudienceType>("auto");
  const [articleStructure, setArticleStructure] = useState<ArticleStructure>("auto");
  const [structureInstruction, setStructureInstruction] = useState("");
  const [tableMode, setTableMode] = useState<ArticleElementMode>("auto");
  const [supplementalFaqMode, setSupplementalFaqMode] = useState<ArticleElementMode>("auto");
  const [keyTakeawaysMode, setKeyTakeawaysMode] = useState<KeyTakeawaysMode>("none");
  const [primaryInfoTypes, setPrimaryInfoTypes] = useState<PrimaryInformationType[]>([]);
  const [primaryInfo, setPrimaryInfo] = useState("");
  const [closingText, setClosingText] = useState("");
  const [closingReuseChecked, setClosingReuseChecked] = useState(false);
  const [closingReuseMessage, setClosingReuseMessage] = useState("");
  const [author, setAuthor] = useState<AuthorInput>({});
  const [authorReuseChecked, setAuthorReuseChecked] = useState(false);
  const [authorReuseMessage, setAuthorReuseMessage] = useState("");
  const [visualTone, setVisualTone] = useState<VisualToneInput>({
    mode: "preset",
    preset: tonePresets[0],
  });
  const [imageCount, setImageCount] = useState<ImageCount>(2);
  const [wordCount, setWordCount] = useState<WordCount>(3000);
  const [competitorResearch, setCompetitorResearch] =
    useState<CompetitorResearchResult | null>(null);
  const [competitorJson, setCompetitorJson] = useState("");
  const [competitorJsonError, setCompetitorJsonError] = useState("");
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchProgress, setResearchProgress] = useState(0);
  const [themeCandidateLoading, setThemeCandidateLoading] = useState(false);
  const [themeCandidates, setThemeCandidates] = useState<ThemeCandidateResult | null>(null);
  const [themeCandidateError, setThemeCandidateError] = useState("");
  const [themeCandidateApplyMessage, setThemeCandidateApplyMessage] = useState("");
  const [themeCandidateAppliedIndex, setThemeCandidateAppliedIndex] = useState<number | null>(null);
  const [referenceFileUploading, setReferenceFileUploading] = useState(false);
  const [competitorFileUploading, setCompetitorFileUploading] = useState(false);
  const [steps, setSteps] = useState<GenerationStep[]>(generationSteps);
  const [activeError, setActiveError] = useState("");
  const [fetchedReferences, setFetchedReferences] = useState<FetchResult[]>([]);
  const [fetchedCompetitors, setFetchedCompetitors] = useState<FetchResult[]>([]);
  const [draft, setDraft] = useState<ArticleDraft | null>(null);
  const [tab, setTab] = useState<"preview" | "edit">("preview");
  const [activeGenerationJobId, setActiveGenerationJobId] = useState<string | null>(null);
  const [generationResumeChecked, setGenerationResumeChecked] = useState(false);
  const [generationLogs, setGenerationLogs] = useState<GenerationLogSummary[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsExpanded, setLogsExpanded] = useState(false);
  const [logsError, setLogsError] = useState("");
  const [logsNextCursor, setLogsNextCursor] = useState<string | null>(null);
  const [logsComplete, setLogsComplete] = useState(true);
  const [logsLoadingMore, setLogsLoadingMore] = useState(false);
  const [logsMoreError, setLogsMoreError] = useState("");
  // A stored job whose outcome could not be confirmed; the primary button re-checks it.
  const [unconfirmedJobPending, setUnconfirmedJobPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftActionMessage, setDraftActionMessage] = useState("");
  const [draftActionError, setDraftActionError] = useState("");
  const [posting, setPosting] = useState(false);
  const [imageRegenerating, setImageRegenerating] = useState(false);
  const [imageRegenerationDialogOpen, setImageRegenerationDialogOpen] = useState(false);
  const [imageRegenerationInstruction, setImageRegenerationInstruction] = useState("");
  const [imageRegenerationProgress, setImageRegenerationProgress] = useState(0);
  const [articleRegenerationDialogOpen, setArticleRegenerationDialogOpen] = useState(false);
  const [articleRegenerationInstruction, setArticleRegenerationInstruction] = useState("");
  const [singleImageDialogOpen, setSingleImageDialogOpen] = useState(false);
  const [singleImageTarget, setSingleImageTarget] = useState<ArticleImage | null>(null);
  const [singleImageInstruction, setSingleImageInstruction] = useState("");
  const [singleImageRegenerating, setSingleImageRegenerating] = useState(false);
  const [singleImageProgress, setSingleImageProgress] = useState(0);
  const [connection, setConnection] = useState<WordpressConnection | null>(null);
  const [isFullscreenPreviewOpen, setFullscreenPreviewOpen] = useState(false);
  const [wpConnectionError, setWpConnectionError] = useState("");
  const [wpConnectionMessage, setWpConnectionMessage] = useState("");
  const [wpPostMessage, setWpPostMessage] = useState("");
  // Shown under the post button: the page-top message is out of sight while posting.
  const [wpPostError, setWpPostError] = useState("");
  // The article the post message or error is about: another article opened from the logs must not
  // show it as its own result.
  const [wpPostDraftId, setWpPostDraftId] = useState("");
  const wpPostErrorRef = useRef<HTMLDivElement>(null);
  const wpPostMessageRef = useRef<HTMLDivElement>(null);
  const [wpForm, setWpForm] = useState({
    siteUrl: "",
    username: "",
    applicationPassword: "",
    status: "draft" as "draft" | "publish",
    postType: "",
  });
  const [wpPostTypes, setWpPostTypes] = useState<WordpressPostType[]>([]);
  const [wpPostTypesLoading, setWpPostTypesLoading] = useState(false);
  const [wpPostTypesError, setWpPostTypesError] = useState("");
  const wpPostTypesRequestRef = useRef(0);
  const [activeInputStep, setActiveInputStep] =
    useState<InputWizardStepId>("references");
  const [inputWizardMessage, setInputWizardMessage] = useState("");
  const generationPollingRef = useRef<string | null>(null);
  const generationPollRunRef = useRef(0);
  const generationResumeStartedRef = useRef(false);
  const generationLogOpenRequestRef = useRef(0);
  const generationLogsRequestRef = useRef(0);
  const loadedGenerationLogCountRef = useRef(0);
  const draftSubmissionInFlightRef = useRef(false);
  // Set while the primary button re-checks a previous job whose outcome was unconfirmed.
  const unconfirmedJobRecheckRef = useRef(false);
  const logsLoadingMoreRef = useRef(false);
  // The range a refresh still owes the editor (a superseded older page included) until one completes.
  const requestedLogRangeRef = useRef(0);
  const formRestoreVersionRef = useRef(0);
  const competitorResearchRequestRef = useRef(0);
  const themeCandidateRequestRef = useRef(0);
  const themeCandidateApplyTimerRef = useRef<number | null>(null);
  const inputWizardPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (inputWizardPanelRef.current) {
      inputWizardPanelRef.current.scrollTop = 0;
    }
  }, [activeInputStep]);

  useEffect(() => {
    loadedGenerationLogCountRef.current = generationLogs.length;
  }, [generationLogs]);

  const formPayload: ArticleFormPayload = useMemo(
    () => ({
      references,
      competitors,
      referenceFiles,
      competitorFiles,
      theme,
      audienceType,
      articleStructure,
      structureInstruction,
      tableMode,
      supplementalFaqMode,
      keyTakeawaysMode,
      primaryInfoTypes,
      primaryInfo,
      closingText,
      author,
      visualTone,
      imageCount,
      wordCount,
    }),
    [
      author,
      articleStructure,
      structureInstruction,
      tableMode,
      supplementalFaqMode,
      keyTakeawaysMode,
      audienceType,
      closingText,
      competitorFiles,
      competitors,
      imageCount,
      primaryInfo,
      primaryInfoTypes,
      referenceFiles,
      references,
      theme,
      visualTone,
      wordCount,
    ],
  );

  const missingGenerationRequirements = useMemo(
    () =>
      getMissingGenerationRequirements({
        references,
        referenceFiles,
        primaryInfoTypes,
        primaryInfo,
        visualTone,
      }),
    [primaryInfo, primaryInfoTypes, referenceFiles, references, visualTone],
  );
  const canGenerate = missingGenerationRequirements.length === 0;
  const generateRequirementMessage = useMemo(
    () => formatGenerationRequirementMessage(missingGenerationRequirements),
    [missingGenerationRequirements],
  );

  const isGenerating = Boolean(activeGenerationJobId);
  const draftMutationPending = saving || posting || imageRegenerating || singleImageRegenerating;
  const draftEditingLocked = draftMutationPending || isGenerating;

  useEffect(() => {
    if (generationResumeStartedRef.current) return;
    generationResumeStartedRef.current = true;

    void loadGenerationLogs();

    const storedJobId = window.localStorage.getItem(activeGenerationJobStorageKey);
    if (storedJobId) {
      void pollGenerationJob(storedJobId, true);
    } else {
      window.queueMicrotask(() => setGenerationResumeChecked(true));
    }

    // Run once on mount to resume a server-side job that may outlive the tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      competitorResearchRequestRef.current += 1;
      themeCandidateRequestRef.current += 1;
      if (themeCandidateApplyTimerRef.current) {
        window.clearTimeout(themeCandidateApplyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!researchLoading) return;

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsedRatio = (Date.now() - startedAt) / 30000;
      const nextProgress = Math.min(92, 8 + elapsedRatio * 84);
      setResearchProgress((current) => Math.max(current, Math.round(nextProgress)));
    }, 500);

    return () => window.clearInterval(timer);
  }, [researchLoading]);

  useEffect(() => {
    if (!isFullscreenPreviewOpen) return;

    const originalOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFullscreenPreviewOpen(false);
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [isFullscreenPreviewOpen]);

  useEffect(() => {
    if (!imageRegenerating) return;

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsedRatio = (Date.now() - startedAt) / 60000;
      const nextProgress = Math.min(92, 10 + elapsedRatio * 82);
      setImageRegenerationProgress((current) =>
        Math.max(current, Math.round(nextProgress)),
      );
    }, 700);

    return () => window.clearInterval(timer);
  }, [imageRegenerating]);

  useEffect(() => {
    if (!singleImageRegenerating) return;

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsedRatio = (Date.now() - startedAt) / 60000;
      const nextProgress = Math.min(92, 10 + elapsedRatio * 82);
      setSingleImageProgress((current) => Math.max(current, Math.round(nextProgress)));
    }, 700);

    return () => window.clearInterval(timer);
  }, [singleImageRegenerating]);

  async function runCompetitorResearch() {
    const requestId = competitorResearchRequestRef.current + 1;
    competitorResearchRequestRef.current = requestId;
    setResearchLoading(true);
    setResearchProgress(8);
    setActiveError("");
    try {
      const result = await apiPost<{ result: CompetitorResearchResult }>(
        "/api/competitor-research",
        {
          references,
          competitors,
          referenceFiles,
          competitorFiles,
          theme,
          keywords: theme,
        },
      );
      if (competitorResearchRequestRef.current !== requestId) return;
      setCompetitorResearch(result.result);
      setCompetitorJson(JSON.stringify(result.result, null, 2));
      setCompetitorJsonError("");
      setResearchProgress(100);
    } catch (error) {
      if (competitorResearchRequestRef.current !== requestId) return;
      setResearchProgress(0);
      setActiveError(readError(error));
    } finally {
      if (competitorResearchRequestRef.current === requestId) {
        setResearchLoading(false);
      }
    }
  }

  async function generateThemeCandidates() {
    const requestId = themeCandidateRequestRef.current + 1;
    themeCandidateRequestRef.current = requestId;
    setThemeCandidateLoading(true);
    setThemeCandidateError("");
    setThemeCandidateApplyMessage("");
    setThemeCandidateAppliedIndex(null);
    setActiveError("");
    try {
      const editableResearch = parseCompetitorResearch();
      const result = await apiPost<{ result: ThemeCandidateResult }>("/api/theme-candidates", {
        references,
        competitors,
        referenceFiles,
        competitorFiles,
        competitorResearch: editableResearch,
        currentTheme: theme,
        primaryInfoTypes,
        primaryInfo,
      });
      if (themeCandidateRequestRef.current !== requestId) return;
      setThemeCandidates(result.result);
    } catch (error) {
      if (themeCandidateRequestRef.current !== requestId) return;
      setThemeCandidateError(readError(error));
    } finally {
      if (themeCandidateRequestRef.current === requestId) {
        setThemeCandidateLoading(false);
      }
    }
  }

  async function generateArticle(regenerationInstruction = "") {
    if (draftMutationPending) return;
    if (recheckUnconfirmedGenerationJob()) return;
    if (!canGenerate) {
      setActiveError(
        formatGenerationRequirementMessage(missingGenerationRequirements) ||
          "必須項目を入力してください。",
      );
      return;
    }

    const trimmedRegenerationInstruction = regenerationInstruction.trim();
    const previousDraft = draft;
    const isRegeneration = Boolean(trimmedRegenerationInstruction && previousDraft);
    const effectiveFormPayload = trimmedRegenerationInstruction
      ? {
          ...formPayload,
          regenerationInstruction: trimmedRegenerationInstruction,
        }
      : formPayload;
    let editableResearch: CompetitorResearchResult | null;
    try {
      editableResearch = parseCompetitorResearch();
    } catch (error) {
      setActiveError(readError(error));
      return;
    }

    generationLogOpenRequestRef.current += 1;
    setActiveError("");
    setDraft(isRegeneration ? previousDraft : null);
    setTab("preview");
    setSteps(generationSteps);
    setFetchedReferences([]);
    setFetchedCompetitors([]);
    persistReusableInputs(effectiveFormPayload);

    try {
      updateStep("fetch_refs", "running", "サーバー側ジョブを開始しています");
      const started = await apiPost<{ job: GenerationJob }>("/api/generation-jobs", {
        form: effectiveFormPayload,
        competitorResearch: editableResearch,
      });

      setActiveGenerationJobId(started.job.id);
      generationPollingRef.current = started.job.id;
      window.localStorage.setItem(activeGenerationJobStorageKey, started.job.id);
      window.localStorage.setItem(activeGenerationJobStartedAtStorageKey, String(Date.now()));
      applyGenerationJob(started.job);
      await pollGenerationJob(started.job.id);
    } catch (error) {
      if (isRegeneration && previousDraft) {
        setDraft(previousDraft);
      }
      // A start request whose response was lost may still have created a job; retrying
      // blindly could create a second article.
      const message =
        error instanceof ApiOutcomeUnknownError
          ? `記事作成の開始結果を確認できませんでした（${error.message}）。記事作成が始まっている可能性があるため、もう一度実行する前に生成ログの「更新」で確認してください。`
          : readError(error);
      setActiveError(message);
      markRunningAsError(message);
      if (error instanceof ApiOutcomeUnknownError) {
        void loadGenerationLogs();
      }
    }
  }

  async function stopGeneration() {
    const jobId = activeGenerationJobId;
    if (jobId) {
      try {
        await apiPost<{ job: GenerationJob }>(`/api/generation-jobs/${jobId}/cancel`, {});
      } catch (error) {
        setActiveError(`記事作成の停止に失敗しました。${readError(error)}`);
        void loadGenerationLogs();
        return;
      }
      generationPollingRef.current = null;
      setActiveGenerationJobId(null);
      window.localStorage.removeItem(activeGenerationJobStorageKey);
      window.localStorage.removeItem(activeGenerationJobStartedAtStorageKey);
      setActiveError("記事作成を停止しました。");
      markRunningAsError("ユーザー操作により停止しました。");
      void loadGenerationLogs();
      return;
    }

    setActiveError("記事作成を停止しました。");
    markRunningAsError("ユーザー操作により停止しました。");
  }

  /**
   * The previous job's outcome is still unconfirmed and it may still be running on the server,
   * so check it again instead of starting a second, paid generation.
   */
  function recheckUnconfirmedGenerationJob() {
    const unconfirmedJobId = window.localStorage.getItem(activeGenerationJobStorageKey);
    if (!unconfirmedJobId || generationPollingRef.current) return false;
    setActiveError(
      "前回の記事作成の状況をまだ確認できていないため、新しい記事作成は始めずに状況を確認しています。完了・失敗・停止を確認できたら、もう一度実行できます。",
    );
    unconfirmedJobRecheckRef.current = true;
    void pollGenerationJob(unconfirmedJobId);
    return true;
  }

  function handlePrimaryArticleButton() {
    if (isGenerating) {
      stopGeneration();
      return;
    }
    if (recheckUnconfirmedGenerationJob()) return;

    if (draft) {
      setArticleRegenerationInstruction("");
      setArticleRegenerationDialogOpen(true);
      return;
    }

    void generateArticle();
  }

  async function startArticleRegeneration() {
    setArticleRegenerationDialogOpen(false);
    await generateArticle(articleRegenerationInstruction);
  }

  async function pollGenerationJob(jobId: string, restoreInputsOnFirstPoll = false) {
    const pollRunId = generationPollRunRef.current + 1;
    generationPollRunRef.current = pollRunId;
    generationLogOpenRequestRef.current += 1;
    generationPollingRef.current = jobId;
    setActiveGenerationJobId(jobId);
    let shouldRestoreInputs = restoreInputsOnFirstPoll;
    let unconfirmedPolls = 0;

    try {
      while (
        generationPollingRef.current === jobId &&
        generationPollRunRef.current === pollRunId
      ) {
        let result: { job: GenerationJob };
        try {
          result = await apiGet<{ job: GenerationJob }>(`/api/generation-jobs/${jobId}`, {
            timeoutMs: generationPollTimeoutMs,
          });
          unconfirmedPolls = 0;
        } catch (error) {
          // The job keeps running on the server; a dropped or failed status read is retried, not a
          // failure. A temporary storage error (5xx) says nothing about the job either.
          unconfirmedPolls += 1;
          const transient =
            error instanceof ApiOutcomeUnknownError || (error instanceof ApiHttpError && error.status >= 500);
          if (!transient || unconfirmedPolls >= generationPollUnconfirmedAttempts) {
            throw error;
          }
          await delay(1800);
          continue;
        }
        if (
          generationPollingRef.current !== jobId ||
          generationPollRunRef.current !== pollRunId
        ) {
          return;
        }
        applyGenerationJob(result.job, shouldRestoreInputs);
        if (shouldRestoreInputs) {
          setGenerationResumeChecked(true);
        }
        shouldRestoreInputs = false;

        if (result.job.status === "completed") {
          finishGenerationPolling(jobId);
          if (unconfirmedJobRecheckRef.current) {
            unconfirmedJobRecheckRef.current = false;
            setActiveError("前回の記事作成は完了していました。作成された記事を表示しています。新しく作成する場合は、もう一度実行してください。");
          }
          if (result.job.draft) {
            setDraft(result.job.draft);
            setTab("preview");
          }
          void loadGenerationLogs();
          return;
        }

        if (result.job.status === "failed" || result.job.status === "canceled") {
          finishGenerationPolling(jobId);
          unconfirmedJobRecheckRef.current = false;
          setActiveError(result.job.error || "記事生成に失敗しました。");
          void loadGenerationLogs();
          return;
        }

        await delay(1800);
      }
    } catch (error) {
      if (
        generationPollingRef.current !== jobId ||
        generationPollRunRef.current !== pollRunId
      ) {
        return;
      }

      if (shouldRestoreInputs) {
        setGenerationResumeChecked(true);
      }
      const wasManualRecheck = unconfirmedJobRecheckRef.current;
      unconfirmedJobRecheckRef.current = false;
      if (wasManualRecheck && error instanceof ApiHttpError && error.status >= 500) {
        // The server keeps failing to read this job even on the editor's re-check. While the job
        // could still be generating, keep it: releasing it would allow a concurrent second run.
        if (!generationJobPastMaxRuntime()) {
          finishGenerationPolling(jobId, { keepResumeKey: true });
          const message = `前回の記事作成の状況をサーバーから読み込めませんでした（${readError(error)}）。前回の記事作成がまだ続いている可能性があるため、新しい記事作成は始めていません。数分待ってから、もう一度ボタンを押して確認してください。`;
          setActiveError(message);
          markRunningAsError(message);
          void loadGenerationLogs();
          return;
        }
        // Past the maximum run time the job can no longer be generating. Release the stored ID
        // so the editor is not locked out, and say how to avoid a second article.
        finishGenerationPolling(jobId);
        const message = `前回の記事作成の状況をサーバーから読み込めませんでした（${readError(error)}）。前回の記事がすでに作成されていないか、生成ログの「更新」で確認してから、必要な場合だけもう一度実行してください。`;
        setActiveError(message);
        markRunningAsError(message);
        void loadGenerationLogs();
        return;
      }
      if (isUnresolvedJobStatusError(error)) {
        // Neither success nor failure is known. Keep the stored job ID so a reload resumes the
        // status check, and replace the running spinners with an explicit unconfirmed state.
        finishGenerationPolling(jobId, { keepResumeKey: true });
        setActiveError(
          `記事作成の状況を確認できませんでした（${readError(error)}）。記事作成はサーバー側で続いている可能性があります。記事作成のボタンを押すか、ページを再読み込みすると、新しい記事作成は始めずに状況の確認を再開します。完了した記事は生成ログからも開けます。`,
        );
        markRunningAsError("通信が途切れたため状況を確認できません。再読み込みで確認を再開できます。");
        void loadGenerationLogs();
        return;
      }
      finishGenerationPolling(jobId);
      setActiveError(readError(error));
      markRunningAsError(readError(error));
      void loadGenerationLogs();
    }
  }

  /** Whether the stored job started long enough ago that it can no longer be generating. */
  function generationJobPastMaxRuntime() {
    const startedAt = Number(window.localStorage.getItem(activeGenerationJobStartedAtStorageKey));
    if (!Number.isFinite(startedAt) || startedAt <= 0) {
      // Unknown (stored before this record existed): start counting from now, conservatively.
      window.localStorage.setItem(activeGenerationJobStartedAtStorageKey, String(Date.now()));
      return false;
    }
    return Date.now() - startedAt >= generationJobMaxRuntimeMs;
  }

  function finishGenerationPolling(jobId: string, { keepResumeKey = false } = {}) {
    if (generationPollingRef.current === jobId) {
      generationPollingRef.current = null;
    }
    setUnconfirmedJobPending(keepResumeKey);
    setActiveGenerationJobId((current) => (current === jobId ? null : current));
    if (!keepResumeKey && window.localStorage.getItem(activeGenerationJobStorageKey) === jobId) {
      window.localStorage.removeItem(activeGenerationJobStorageKey);
      window.localStorage.removeItem(activeGenerationJobStartedAtStorageKey);
    }
  }

  function applyGenerationJob(
    job: GenerationJob,
    restoreInputs = false,
    replaceDraft = false,
  ) {
    setSteps(mergeJobSteps(job.steps));
    setFetchedReferences(job.fetchedReferences ?? []);
    setFetchedCompetitors(job.fetchedCompetitors ?? []);
    if (restoreInputs) {
      restoreFormFromGenerationJob(job, replaceDraft);
    }

    const hydratedDraft = hydrateDraftFromGenerationJob(job);
    if (hydratedDraft || replaceDraft) {
      setDraft(hydratedDraft);
    }
  }

  function restoreFormFromGenerationJob(job: GenerationJob, guideLegacyCategory = false) {
    const input = job.inputPayload;
    const restoredResearch = job.draft?.competitorResearch ?? job.competitorResearch ?? null;
    const restoredPrimaryInfoTypes = primaryInformationTypesForRestore(input.primaryInfoTypes);

    formRestoreVersionRef.current += 1;
    competitorResearchRequestRef.current += 1;
    themeCandidateRequestRef.current += 1;
    setReferenceFileUploading(false);
    setCompetitorFileUploading(false);
    setResearchLoading(false);
    setResearchProgress(0);
    setThemeCandidateLoading(false);
    setThemeCandidates(null);
    setThemeCandidateError("");
    setThemeCandidateApplyMessage("");
    setThemeCandidateAppliedIndex(null);
    if (themeCandidateApplyTimerRef.current) {
      window.clearTimeout(themeCandidateApplyTimerRef.current);
      themeCandidateApplyTimerRef.current = null;
    }

    setReferences(input.references?.length ? input.references : [blankInput()]);
    setCompetitors(input.competitors?.length ? input.competitors : [blankInput()]);
    setReferenceFiles(input.referenceFiles ?? []);
    setCompetitorFiles(input.competitorFiles ?? []);
    setTheme(input.theme ?? "");
    setAudienceType(input.audienceType ?? "auto");
    setArticleStructure(input.articleStructure ?? "auto");
    setStructureInstruction(input.structureInstruction ?? "");
    setTableMode(input.tableMode ?? "auto");
    setSupplementalFaqMode(input.supplementalFaqMode ?? "auto");
    setKeyTakeawaysMode(input.keyTakeawaysMode === "on" ? "on" : "none");
    setPrimaryInfoTypes(restoredPrimaryInfoTypes);
    setPrimaryInfo(input.primaryInfo ?? "");
    setClosingText(input.closingText ?? "");
    setAuthor(input.author ?? {});
    setVisualTone(
      input.visualTone ?? {
        mode: "preset",
        preset: tonePresets[0],
      },
    );
    setImageCount(input.imageCount ?? 2);
    setWordCount(input.wordCount ?? 3000);
    setCompetitorResearch(restoredResearch);
    setCompetitorJson(restoredResearch ? JSON.stringify(restoredResearch, null, 2) : "");
    setCompetitorJsonError("");
    if (guideLegacyCategory && input.primaryInfo?.trim() && restoredPrimaryInfoTypes.length === 0) {
      setActiveInputStep("primary-info");
      setInputWizardMessage(
        "この生成ログには一次情報の種類が保存されていません。内容に合う種類を1つ以上選択してください。",
      );
    } else {
      setInputWizardMessage("");
    }
  }

  function mergeJobSteps(jobSteps: GenerationStep[]) {
    return generationSteps.map((baseStep) => {
      const jobStep = jobSteps.find((step) => step.id === baseStep.id);
      return jobStep ? { ...baseStep, ...jobStep, label: jobStep.label || baseStep.label } : baseStep;
    });
  }

  async function loadGenerationLogs() {
    const requestId = generationLogsRequestRef.current + 1;
    generationLogsRequestRef.current = requestId;
    // Refresh the range already shown, so an older log opened from a later page stays listed
    // with its new save/WordPress state instead of falling back to the first page. Each request
    // stays within the API page cap; a longer range is read page by page before replacing it.
    // A refresh supersedes an older page still loading; include that page in the range so the
    // rows the editor asked for are not dropped.
    const pendingOlderPage = logsLoadingMoreRef.current ? generationLogPageSize : 0;
    logsLoadingMoreRef.current = false;
    // A refresh started before an earlier one finished inherits the range that one still owed.
    const targetCount = Math.max(
      loadedGenerationLogCountRef.current + pendingOlderPage,
      requestedLogRangeRef.current,
      generationLogPageSize,
    );
    requestedLogRangeRef.current = targetCount;
    setLogsLoading(true);
    setLogsLoadingMore(false);
    setLogsError("");
    setLogsMoreError("");
    try {
      const logs: GenerationLogSummary[] = [];
      const listed = new Set<string>();
      let cursor: string | null = null;
      let complete = true;
      for (let pageIndex = 0; pageIndex < 20; pageIndex += 1) {
        const limit = Math.min(targetCount - logs.length, generationLogRefreshLimit);
        const params = new URLSearchParams();
        if (cursor) params.set("cursor", cursor);
        if (cursor || limit !== generationLogPageSize) params.set("limit", String(limit));
        const query = params.toString();
        const result: GenerationLogPage = await apiGet<GenerationLogPage>(
          query ? `/api/generation-logs?${query}` : "/api/generation-logs",
        );
        if (generationLogsRequestRef.current !== requestId) return;
        for (const log of result.logs) {
          if (listed.has(log.id)) continue;
          listed.add(log.id);
          logs.push(log);
        }
        cursor = result.nextCursor ?? null;
        complete = complete && result.complete !== false;
        if (!cursor || logs.length >= targetCount || result.logs.length === 0) break;
      }
      requestedLogRangeRef.current = 0;
      setGenerationLogs(logs);
      setLogsNextCursor(cursor);
      setLogsComplete(complete);
    } catch (error) {
      if (generationLogsRequestRef.current !== requestId) return;
      setLogsError(readError(error));
    } finally {
      if (generationLogsRequestRef.current === requestId) {
        setLogsLoading(false);
      }
    }
  }

  async function loadMoreGenerationLogs() {
    const cursor = logsNextCursor;
    if (!cursor || logsLoading || logsLoadingMore) return;
    const requestId = generationLogsRequestRef.current + 1;
    generationLogsRequestRef.current = requestId;
    logsLoadingMoreRef.current = true;
    setLogsLoadingMore(true);
    setLogsMoreError("");
    try {
      const result = await apiGet<GenerationLogPage>(
        `/api/generation-logs?cursor=${encodeURIComponent(cursor)}`,
      );
      if (generationLogsRequestRef.current !== requestId) return;
      setGenerationLogs((current) => {
        const listed = new Set(current.map((log) => log.id));
        return [...current, ...result.logs.filter((log) => !listed.has(log.id))];
      });
      setLogsNextCursor(result.nextCursor ?? null);
      setLogsComplete((current) => current && result.complete !== false);
    } catch (error) {
      if (generationLogsRequestRef.current !== requestId) return;
      setLogsMoreError(readError(error));
    } finally {
      if (generationLogsRequestRef.current === requestId) {
        logsLoadingMoreRef.current = false;
        setLogsLoadingMore(false);
      }
    }
  }

  async function openGenerationLog(jobId: string) {
    setActiveError("");
    if (draftMutationPending) {
      setActiveError("保存・投稿・画像再作成が完了してから生成ログを開いてください。");
      return;
    }
    if (activeGenerationJobId) {
      setActiveError("記事生成中は生成ログを開けません。生成完了後にもう一度お試しください。");
      return;
    }
    const requestId = generationLogOpenRequestRef.current + 1;
    generationLogOpenRequestRef.current = requestId;
    try {
      const result = await apiGet<{ job: GenerationJob }>(`/api/generation-jobs/${jobId}`);
      if (
        generationLogOpenRequestRef.current !== requestId ||
        generationPollingRef.current
      ) {
        return;
      }
      const hydratedDraft = hydrateDraftFromGenerationJob(result.job);
      applyGenerationJob(result.job, true, true);
      if (hydratedDraft) {
        setTab("preview");
      }
    } catch (error) {
      if (generationLogOpenRequestRef.current !== requestId) return;
      setActiveError(readError(error));
    }
  }

  async function saveCurrentDraft() {
    // The ref closes the gap between a second click and React disabling the button.
    if (!draft || draftEditingLocked || draftSubmissionInFlightRef.current) return;
    const validationMessage = validateDraftForSubmission(draft);
    if (validationMessage) {
      setActiveError("");
      setDraftActionMessage("");
      setDraftActionError(validationMessage);
      setTab("edit");
      return;
    }
    draftSubmissionInFlightRef.current = true;
    setSaving(true);
    generationLogOpenRequestRef.current += 1;
    setActiveError("");
    setDraftActionMessage("");
    setDraftActionError("");
    try {
      const saved = await apiPost<{ draft: ArticleDraft; warnings?: string[] }>(
        "/api/save-draft",
        { draft: prepareDraftForSave(draft) },
        { timeoutMs: draftSubmissionTimeoutMs },
      );
      setDraft({ ...draft, updatedAt: saved.draft.updatedAt });
      setDraftActionMessage(["編集内容を保存しました。", ...(saved.warnings ?? [])].join(" "));
    } catch (error) {
      if (error instanceof ApiOutcomeUnknownError) {
        setDraftActionError(
          `保存できたかどうかを確認できませんでした（${error.message}）。入力中の内容はこの画面に残っています。少し待ってから「編集内容を保存」をもう一度押してください。同じ記事に上書き保存されるため、記事が増えることはありません。`,
        );
      } else {
        setActiveError(readError(error));
      }
    } finally {
      draftSubmissionInFlightRef.current = false;
      setSaving(false);
    }
  }

  async function approveCurrentDraft() {
    if (!draft || draftEditingLocked || draftSubmissionInFlightRef.current) return;
    const validationMessage = validateDraftForSubmission(draft);
    if (validationMessage) {
      setActiveError("");
      setDraftActionMessage("");
      setDraftActionError(validationMessage);
      setTab("edit");
      return;
    }
    draftSubmissionInFlightRef.current = true;
    setSaving(true);
    generationLogOpenRequestRef.current += 1;
    setActiveError("");
    setDraftActionMessage("");
    setDraftActionError("");
    try {
      const approved = await apiPost<{ draft: ArticleDraft; warnings?: string[] }>(
        "/api/approve-draft",
        { draftId: draft.id, draft: prepareDraftForSave(draft) },
        { timeoutMs: draftSubmissionTimeoutMs },
      );
      setDraft({
        ...draft,
        status: "approved",
        updatedAt: approved.draft.updatedAt,
      });
      setDraftActionMessage(["承認済みに変更しました。WordPress投稿が可能です。", ...(approved.warnings ?? [])].join(" "));
    } catch (error) {
      if (error instanceof ApiOutcomeUnknownError) {
        setDraftActionError(
          `承認できたかどうかを確認できませんでした（${error.message}）。入力中の内容はこの画面に残っています。少し待ってから「承認済みに変更」をもう一度押してください。同じ記事が承認されるため、記事が増えることはありません。`,
        );
      } else {
        setActiveError(readError(error));
      }
    } finally {
      draftSubmissionInFlightRef.current = false;
      setSaving(false);
    }
  }

  function updateWordpressForm(patch: Partial<typeof wpForm>) {
    setWpConnectionError("");
    setWpConnectionMessage("");
    setWpPostMessage("");
    setWpPostError("");
    setWpForm((current) => ({
      ...current,
      ...patch,
    }));
  }

  async function connectWordpress() {
    setActiveError("");
    setWpConnectionError("");
    setWpConnectionMessage("");
    setWpPostMessage("");
    setWpPostError("");
    const validationMessage = validateWordpressForm(wpForm);
    if (validationMessage) {
      setWpConnectionError(validationMessage);
      return;
    }

    try {
      const result = await apiPost<{ connection: WordpressConnection }>(
        "/api/wordpress/connect",
        wpForm,
      );
      setConnection(result.connection);
      setWpForm((current) => ({ ...current, applicationPassword: "" }));
      setWpConnectionMessage("WordPress接続情報を保存しました。");
      void loadWordpressPostTypes(result.connection);
    } catch (error) {
      setWpConnectionError(normalizeWordpressConnectionError(readError(error)));
    }
  }

  async function loadWordpressPostTypes(target: WordpressConnection) {
    const requestId = wpPostTypesRequestRef.current + 1;
    wpPostTypesRequestRef.current = requestId;
    setWpPostTypesLoading(true);
    setWpPostTypesError("");
    setWpPostTypes([]);
    setWpForm((current) => ({ ...current, postType: "" }));
    try {
      const result = await apiPost<{ postTypes: WordpressPostType[] }>("/api/wordpress/post-types", {
        connectionId: target.id,
        connection: target,
      });
      if (wpPostTypesRequestRef.current !== requestId) return;
      const postTypes = result.postTypes ?? [];
      setWpPostTypes(postTypes);
      // Only a destination chosen before for this site is preselected; a first post needs a choice,
      // so an article is never sent to 投稿 just because nothing else was listed.
      const remembered = readRememberedWordpressPostType(target.siteUrl);
      if (remembered && postTypes.some((postType) => postType.slug === remembered)) {
        setWpForm((current) => ({ ...current, postType: remembered }));
      }
    } catch (error) {
      if (wpPostTypesRequestRef.current !== requestId) return;
      setWpPostTypes([STANDARD_WORDPRESS_POST_TYPE]);
      setWpPostTypesError(
        `${readError(error)} 「投稿」以外の投稿先を表示できません。${wordpressPostTypesNextStep(error)}`,
      );
    } finally {
      if (wpPostTypesRequestRef.current === requestId) setWpPostTypesLoading(false);
    }
  }

  function chooseWordpressPostType(slug: string) {
    updateWordpressForm({ postType: slug });
    if (connection && slug) rememberWordpressPostType(connection.siteUrl, slug);
  }

  async function postToWordpress() {
    if (!draft || !connection || draftEditingLocked || !wpForm.postType) return;
    const validationMessage = validateDraftForSubmission(draft);
    if (validationMessage) {
      setActiveError("");
      setWpPostMessage("");
      setWpPostError("");
      setDraftActionMessage("");
      setDraftActionError(validationMessage);
      setTab("edit");
      return;
    }
    setPosting(true);
    generationLogOpenRequestRef.current += 1;
    setActiveError("");
    setWpPostMessage("");
    setWpPostError("");
    setWpPostDraftId(draft.id);
    setDraftActionError("");
    try {
      const result = await apiPost<{
        postUrl: string;
        draft: ArticleDraft;
        warnings?: string[];
        postType?: { slug: string; name: string };
      }>(
        "/api/wordpress/post",
        {
          draft: prepareDraftForSave(draft),
          connectionId: connection.id,
          connection,
          status: wpForm.status,
          postType: wpForm.postType,
        },
      );
      setDraft({
        ...draft,
        status: result.draft.status,
        wordpressPostUrl: result.postUrl || result.draft.wordpressPostUrl,
        updatedAt: result.draft.updatedAt,
      });
      void loadGenerationLogs();
      const destinationName =
        result.postType?.name ??
        wpPostTypes.find((postType) => postType.slug === wpForm.postType)?.name ??
        wpForm.postType;
      flushSync(() => {
        setWpPostMessage(
          [wpForm.status === "publish"
            ? "WordPressへ公開投稿しました。"
            : "WordPressへ下書き投稿しました。", `投稿先：${destinationName}`, ...(result.warnings ?? [])].join(" "),
        );
      });
      bringWordpressPostResultIntoView(wpPostMessageRef.current);
    } catch (error) {
      flushSync(() => {
        setWpPostError(
          error instanceof ApiOutcomeUnknownError
            ? `WordPress投稿の結果を確認できませんでした（${error.message}）。重複投稿を防ぐため、もう一度投稿する前にWordPress管理画面で投稿の有無を確認してください。`
            : readError(error),
        );
      });
      bringWordpressPostResultIntoView(wpPostErrorRef.current);
    } finally {
      setPosting(false);
    }
  }

  async function uploadAuthorImage(file: File | null) {
    if (!file) return;
    const formVersion = formRestoreVersionRef.current;
    setActiveError("");
    try {
      const uploaded = await uploadImage(file, "authors");
      if (formRestoreVersionRef.current !== formVersion) return;
      setAuthor((current) => ({
        ...current,
        imageUrl: uploaded.url,
        imagePath: uploaded.path,
      }));
    } catch (error) {
      if (formRestoreVersionRef.current !== formVersion) return;
      setActiveError(readError(error));
    }
  }

  async function uploadToneImage(file: File | null) {
    if (!file) return;
    const formVersion = formRestoreVersionRef.current;
    setActiveError("");
    try {
      const uploaded = await uploadImage(file, "article-inserts");
      if (formRestoreVersionRef.current !== formVersion) return;
      setVisualTone({
        mode: "upload",
        uploadedImageUrl: uploaded.url,
        uploadedImagePath: uploaded.path,
        uploadedImageName: uploaded.filename,
      });
    } catch (error) {
      if (formRestoreVersionRef.current !== formVersion) return;
      setActiveError(readError(error));
    }
  }

  async function uploadAttachmentFiles(files: FileList | null, target: "reference" | "competitor") {
    const selectedFiles = Array.from(files ?? []);
    if (selectedFiles.length === 0) return;
    const formVersion = formRestoreVersionRef.current;

    const setUploading =
      target === "reference" ? setReferenceFileUploading : setCompetitorFileUploading;
    const setFileState = target === "reference" ? setReferenceFiles : setCompetitorFiles;

    setUploading(true);
    setActiveError("");
    try {
      const extractedFiles = await Promise.all(
        selectedFiles.map(async (file) => {
          try {
            const result = await extractAttachment(file);
            return result.attachment;
          } catch (error) {
            return {
              id: crypto.randomUUID(),
              name: file.name,
              type: file.type || "application/octet-stream",
              size: file.size,
              ok: false,
              textLength: 0,
              error: readError(error),
              extractedAt: new Date().toISOString(),
            } satisfies AttachedFileInput;
          }
        }),
      );

      if (formRestoreVersionRef.current === formVersion) {
        setFileState((current) => mergeAttachmentRetries(current, extractedFiles));
      }
    } finally {
      if (formRestoreVersionRef.current === formVersion) {
        setUploading(false);
      }
    }
  }

  function removeAttachmentFile(id: string, target: "reference" | "competitor") {
    const setFileState = target === "reference" ? setReferenceFiles : setCompetitorFiles;
    setFileState((current) => current.filter((file) => file.id !== id));
  }

  function applyThemeCandidate(candidate: ThemeCandidate, index: number) {
    setTheme(
      [
        `テーマ: ${candidate.title}`,
        `キーワード: ${candidate.keywords.join(", ")}`,
        `想定読者: ${candidate.targetReader}`,
        `検索意図: ${candidate.searchIntent}`,
        `記事の狙い: ${candidate.angle}`,
      ].join("\n"),
    );
    setThemeCandidateApplyMessage("反映しました。");
    setThemeCandidateAppliedIndex(index);
    if (themeCandidateApplyTimerRef.current) {
      window.clearTimeout(themeCandidateApplyTimerRef.current);
    }
    themeCandidateApplyTimerRef.current = window.setTimeout(() => {
      setThemeCandidateApplyMessage("");
      setThemeCandidateAppliedIndex(null);
      themeCandidateApplyTimerRef.current = null;
    }, 2200);
  }

  function togglePreviousClosing(checked: boolean) {
    setClosingReuseChecked(checked);
    setClosingReuseMessage("");
    if (!checked) return;

    const previous = window.localStorage.getItem(lastClosingTextStorageKey);
    if (!previous?.trim()) {
      setClosingReuseMessage("前回の結び文章はまだ保存されていません。");
      return;
    }

    setClosingText(previous);
    setClosingReuseMessage("前回の結び文章を反映しました。");
  }

  function togglePreviousAuthor(checked: boolean) {
    setAuthorReuseChecked(checked);
    setAuthorReuseMessage("");
    if (!checked) return;

    const previous = window.localStorage.getItem(lastAuthorStorageKey);
    if (!previous) {
      setAuthorReuseMessage("前回の執筆者情報はまだ保存されていません。");
      return;
    }

    try {
      const parsed = JSON.parse(previous) as AuthorInput;
      setAuthor(parsed);
      setAuthorReuseMessage("前回の執筆者情報を反映しました。");
    } catch {
      setAuthorReuseMessage("前回の執筆者情報を読み込めませんでした。");
    }
  }

  function persistReusableInputs(payload: ArticleFormPayload) {
    if (payload.closingText.trim()) {
      window.localStorage.setItem(lastClosingTextStorageKey, payload.closingText);
    }

    const hasAuthor =
      payload.author.name?.trim() ||
      payload.author.title?.trim() ||
      payload.author.bio?.trim() ||
      payload.author.imageUrl;
    if (hasAuthor) {
      window.localStorage.setItem(lastAuthorStorageKey, JSON.stringify(payload.author));
    }
  }

  async function regenerateSingleImage(image: ArticleImage, instruction = "") {
    if (!draft) return;

    const result = await apiPost<{
      draft: ArticleDraft;
      images: ArticleImage[];
      failures: Array<{ slot: ArticleImage["slot"]; error: string }>;
      warnings: string[];
    }>("/api/generate-image", {
      draft: prepareDraftForSave(draft),
      requests: [
        {
          prompt: buildImageRegenerationPrompt(
            image.prompt,
            instruction.trim(),
            draft.aiResult,
            draft.inputPayload.audienceType,
          ),
          slot: image.slot,
          altText: image.altText,
          replaceImageId: image.id,
        },
      ],
    });
    const nextImage = result.images[0];
    if (!nextImage) {
      throw new Error(result.failures[0]?.error || "画像再作成に失敗しました。");
    }
    setDraft(result.draft);
    if (result.warnings.length > 0) {
      setActiveError(result.warnings.join(" / "));
    }
    return nextImage;
  }

  function openSingleImageRegeneration(image: ArticleImage) {
    setSingleImageTarget(image);
    setSingleImageInstruction("");
    setSingleImageProgress(0);
    setSingleImageDialogOpen(true);
  }

  async function startSingleImageRegeneration() {
    if (!singleImageTarget || draftEditingLocked) return;

    setSingleImageRegenerating(true);
    generationLogOpenRequestRef.current += 1;
    setSingleImageProgress(10);
    setActiveError("");
    try {
      const nextImage = await regenerateSingleImage(singleImageTarget, singleImageInstruction);
      if (nextImage) {
        setSingleImageTarget(nextImage);
      }
      setSingleImageProgress(100);
    } catch (error) {
      setActiveError(readError(error));
      setSingleImageProgress(0);
    } finally {
      setSingleImageRegenerating(false);
    }
  }

  async function regenerateGeneratedImages(instruction = "") {
    if (!draft || draftEditingLocked) return;

    const generatedImages = draft.images.filter((image) => image.source === "generated");
    const missingImagePrompts = getMissingGeneratedImagePrompts(
      draft.aiResult.image_prompts,
      draft.images,
      draft.inputPayload.imageCount,
    );
    if (generatedImages.length === 0 && missingImagePrompts.length === 0) {
      setActiveError("再作成できる生成画像または画像プロンプトがありません。");
      return;
    }

    setImageRegenerating(true);
    generationLogOpenRequestRef.current += 1;
    setImageRegenerationProgress(10);
    setActiveError("");
    try {
      const rewriteInstruction = instruction.trim();
      const requests = [
        ...generatedImages.map((image) => ({
          slot: image.slot,
          prompt: buildImageRegenerationPrompt(
            image.prompt,
            rewriteInstruction,
            draft.aiResult,
            draft.inputPayload.audienceType,
          ),
          altText: image.altText,
          replaceImageId: image.id,
        })),
        ...missingImagePrompts.map((prompt) => ({
          slot: prompt.slot,
          prompt: buildImageRegenerationPrompt(
            prompt.prompt,
            rewriteInstruction,
            draft.aiResult,
            draft.inputPayload.audienceType,
          ),
          altText: prompt.alt_text,
        })),
      ];
      const result = await apiPost<{
        draft: ArticleDraft;
        images: ArticleImage[];
        failures: Array<{ slot: ArticleImage["slot"]; error: string }>;
        warnings: string[];
      }>("/api/generate-image", {
        draft: prepareDraftForSave(draft),
        requests,
      });
      const failedSlots = new Set(result.failures.map((failure) => failure.slot));
      const displayDraft =
        failedSlots.size === 0
          ? result.draft
          : {
              ...result.draft,
              images: result.draft.images.map((image) => {
                if (!failedSlots.has(image.slot)) return image;
                return draft.images.find((previous) => previous.id === image.id) ?? image;
              }),
            };
      setDraft(displayDraft);

      const messages = [
        ...result.failures.map((failure) => `${failure.slot}: ${failure.error}`),
        ...result.warnings,
      ];
      if (messages.length > 0) {
        setActiveError(
          `${result.failures.length > 0 ? "一部の画像再作成に失敗しました。成功した画像は反映・保存済みです。" : "画像は保存されましたが、補助処理で問題が発生しました。"}${messages.join(" / ")}`,
        );
      }
      setImageRegenerationProgress(100);
    } catch (error) {
      setActiveError(readError(error));
      setImageRegenerationProgress(0);
    } finally {
      setImageRegenerating(false);
    }
  }

  async function startImageRegeneration() {
    await regenerateGeneratedImages(imageRegenerationInstruction);
  }

  function updateDraft<K extends keyof ArticleDraft>(key: K, value: ArticleDraft[K]) {
    if (!draft || draftEditingLocked) return;
    setDraftActionError("");
    setDraftActionMessage("");
    setWpPostMessage("");
    setDraft({
      ...draft,
      [key]: value,
      status: draft.status === "approved" ? "draft" : draft.status,
      updatedAt: new Date().toISOString(),
    });
  }

  function updateFaq(index: number, key: keyof FaqItem, value: string) {
    if (!draft) return;
    const next = draft.faqItems.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [key]: value } : item,
    );
    updateDraft("faqItems", next);
  }

  function addFaq() {
    if (!draft) return;
    updateDraft("faqItems", [...draft.faqItems, { question: "", answer: "" }]);
  }

  function removeFaq(index: number) {
    if (!draft) return;
    const next = draft.faqItems.filter((_, itemIndex) => itemIndex !== index);
    updateDraft("faqItems", next);
  }

  function parseCompetitorResearch() {
    if (!competitorJson.trim()) {
      setCompetitorJsonError("");
      return competitorResearch;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(competitorJson);
    } catch {
      const message =
        "競合調査JSONの形式を確認してください。括弧・カンマ・引用符が崩れていないか確認してください。";
      setCompetitorJsonError(message);
      throw new Error(message);
    }

    if (!isEditableCompetitorResearch(parsed)) {
      const message =
        "競合調査JSONの項目を確認してください。summary、queries、insightsと、各insightのurl・title・majorPoints・differentiationPoints・recommendationsが必要です。";
      setCompetitorJsonError(message);
      throw new Error(message);
    }

    setCompetitorJsonError("");
    return parsed;
  }

  function isEditableCompetitorResearch(value: unknown): value is CompetitorResearchResult {
    if (!isPlainRecord(value)) {
      return false;
    }

    return (
      typeof value.summary === "string" &&
      isStringArray(value.queries) &&
      Array.isArray(value.insights) &&
      value.insights.every(
        (insight) =>
          isPlainRecord(insight) &&
          typeof insight.url === "string" &&
          typeof insight.title === "string" &&
          isStringArray(insight.majorPoints) &&
          isStringArray(insight.differentiationPoints) &&
          isStringArray(insight.recommendations),
      )
    );
  }

  function isPlainRecord(value: unknown): value is Record<string, unknown> {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
  }

  function updateStep(id: string, status: GenerationStep["status"], detail?: string) {
    setSteps((current) =>
      current.map((step) => (step.id === id ? { ...step, status, detail } : step)),
    );
  }

  function markRunningAsError(detail: string) {
    setSteps((current) =>
      current.map((step) =>
        step.status === "running" ? { ...step, status: "error", detail } : step,
      ),
    );
  }

  function focusDraftEditorForQualityCheck(checkId: string) {
    setTab("edit");
    window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(
        `[data-testid="${draftEditorTargetTestId(checkId)}"]`,
      );
      target?.focus();
      target?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 0);
  }

  const activeInputStepIndex = inputWizardSteps.findIndex(
    (step) => step.id === activeInputStep,
  );

  function selectInputStep(stepId: InputWizardStepId) {
    setActiveInputStep(stepId);
    setInputWizardMessage("");
  }

  function togglePrimaryInformationType(type: PrimaryInformationType) {
    setPrimaryInfoTypes((current) =>
      current.includes(type)
        ? current.filter((candidate) => candidate !== type)
        : [...current, type],
    );
    setInputWizardMessage("");
  }

  function inputStepValidationMessage(stepId: InputWizardStepId) {
    if (
      stepId === "references" &&
      !hasUsableReferenceInput(references, referenceFiles)
    ) {
      return "参照URL・参照テキスト・参照ファイルのいずれかを入力してください。";
    }

    if (
      stepId === "primary-info" &&
      !hasUsablePrimaryInformation(primaryInfoTypes, primaryInfo)
    ) {
      if (primaryInfoTypes.length === 0 && !primaryInfo.trim()) {
        return "一次情報の種類を1つ以上選び、具体的な内容を入力してください。";
      }
      if (primaryInfoTypes.length === 0) {
        return "一次情報の種類を1つ以上選択してください。";
      }
      return "選択した一次情報について、具体的な内容を入力してください。";
    }

    if (stepId === "visual-tone" && !hasUsableVisualTone(visualTone)) {
      return "画像トーンを選択または入力してください。";
    }

    return "";
  }

  function advanceInputWizard() {
    const validationMessage = inputStepValidationMessage(activeInputStep);
    if (validationMessage) {
      setInputWizardMessage(validationMessage);
      return;
    }

    if (activeInputStepIndex >= inputWizardSteps.length - 1) {
      setInputWizardMessage(
        canGenerate
          ? "入力が完了しました。右上の「AIによる記事作成」から生成できます。"
          : formatGenerationRequirementMessage(missingGenerationRequirements),
      );
      return;
    }

    setActiveInputStep(inputWizardSteps[activeInputStepIndex + 1].id);
    setInputWizardMessage("");
  }

  function goBackInputWizard() {
    if (activeInputStepIndex <= 0) return;
    setActiveInputStep(inputWizardSteps[activeInputStepIndex - 1].id);
    setInputWizardMessage("");
  }

  return (
    <main className="min-h-screen bg-slate-900 text-slate-950">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-[1680px] items-center justify-between px-8 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">
              AIO Article Studio
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-normal">
              AIO記事 半自動生成ツール
            </h1>
          </div>
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-2">
            <Badge variant={draft?.status === "approved" ? "success" : "default"}>
              {draft ? statusLabel(draft.status) : "未生成"}
            </Badge>
            <Button
              data-testid="article-primary-button"
              onClick={handlePrimaryArticleButton}
              // Re-checking an unconfirmed job needs no form input (the form is restored only from a
              // successful status read); starting a new job still does.
              disabled={
                !generationResumeChecked ||
                (!isGenerating && (draftMutationPending || (!unconfirmedJobPending && !canGenerate)))
              }
              variant={isGenerating ? "secondary" : "default"}
            >
              {isGenerating ? <StopCircle /> : <Sparkles />}
              {isGenerating
                ? "記事作成をストップ"
                : draft
                  ? "記事の再作成"
                  : "AIによる記事作成"}
            </Button>
            </div>
            {generateRequirementMessage ? (
              <div
                data-testid="generate-requirement-message"
                className="max-w-[360px] text-right text-xs text-slate-500"
              >
                {generateRequirementMessage}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1680px] grid-cols-[560px_minmax(0,1fr)] gap-6 px-8 py-6">
        <aside>
          <fieldset
            className={cn(
              "sticky top-24 z-10 m-0 min-w-0 space-y-3 border-0 p-0",
              !generationResumeChecked && "pointer-events-none opacity-60",
            )}
            data-testid="input-wizard"
            aria-busy={!generationResumeChecked}
            disabled={!generationResumeChecked}
          >
            <Card className="border-slate-200 shadow-lg">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <CardTitle>入力ガイド</CardTitle>
                    <CardDescription>
                      1項目ずつ確認し、「次へ」で順番に進みます。
                    </CardDescription>
                  </div>
                  <Badge variant="default">
                    {activeInputStepIndex + 1} / {inputWizardSteps.length}
                  </Badge>
                </div>
                <div
                  className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-label="入力ステップの進捗"
                  aria-valuemin={1}
                  aria-valuemax={inputWizardSteps.length}
                  aria-valuenow={activeInputStepIndex + 1}
                >
                  <div
                    className="h-full rounded-full bg-sky-600 transition-all duration-300"
                    style={{
                      width: `${((activeInputStepIndex + 1) / inputWizardSteps.length) * 100}%`,
                    }}
                  />
                </div>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-2 pt-0">
                {inputWizardSteps.map((step, index) => (
                  <button
                    key={step.id}
                    data-testid={`input-wizard-step-button-${step.id}`}
                    type="button"
                    onClick={() => selectInputStep(step.id)}
                    aria-current={activeInputStep === step.id ? "step" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition",
                      activeInputStep === step.id
                        ? "border-sky-500 bg-sky-50 text-sky-900"
                        : "border-slate-200 bg-white text-slate-700 hover:border-sky-200 hover:bg-sky-50",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                        activeInputStep === step.id
                          ? "bg-sky-700 text-white"
                          : "bg-slate-100 text-slate-600",
                      )}
                    >
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 leading-5">{step.label}</span>
                    {step.required ? (
                      <span className="text-[11px] font-semibold text-rose-700">必須</span>
                    ) : null}
                  </button>
                ))}
              </CardContent>
            </Card>

            <div
              ref={inputWizardPanelRef}
              role="dialog"
              aria-modal="false"
              aria-labelledby={`input-wizard-title-${activeInputStep}`}
              data-testid={`input-wizard-step-${activeInputStep}`}
              className="max-h-[calc(100vh-470px)] min-h-[240px] overflow-y-auto rounded-lg shadow-2xl ring-1 ring-slate-950/10"
            >

          {activeInputStep === "references" ? (
          <Card id="references" className="border-sky-100">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle id="input-wizard-title-references">参照情報</CardTitle>
                  <CardDescription>URLとテキストは同じ行に併用できます。</CardDescription>
                </div>
                <Badge variant="required">必須</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <InputList
                items={references}
                setItems={setReferences}
                urlPlaceholder="https://example.com/reference"
                testIdPrefix="reference"
                textPlaceholder="参照したい本文、メモ、資料要約"
              />
              <AttachmentUploadPanel
                title="参照ファイル"
                files={referenceFiles}
                uploading={referenceFileUploading}
                onFiles={(files) => uploadAttachmentFiles(files, "reference")}
                onRemove={(id) => removeAttachmentFile(id, "reference")}
                testId="reference-file-input"
              />
            </CardContent>
          </Card>
          ) : null}

          {activeInputStep === "competitors" ? (
          <Card id="competitors" className="border-sky-100">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle id="input-wizard-title-competitors">競合情報</CardTitle>
                  <CardDescription>未入力でも記事生成できます。</CardDescription>
                </div>
                <Badge variant="optional">任意</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <InputList
                items={competitors}
                setItems={setCompetitors}
                urlPlaceholder="https://example.com/competitor"
                testIdPrefix="competitor"
                textPlaceholder="競合記事の要約、LPの訴求、比較メモ"
              />
              <AttachmentUploadPanel
                title="競合ファイル"
                files={competitorFiles}
                uploading={competitorFileUploading}
                onFiles={(files) => uploadAttachmentFiles(files, "competitor")}
                onRemove={(id) => removeAttachmentFile(id, "competitor")}
                testId="competitor-file-input"
              />
              <Button
                data-testid="competitor-research-button"
                type="button"
                variant="secondary"
                onClick={runCompetitorResearch}
                disabled={researchLoading}
              >
                {researchLoading ? <Loader2 className="animate-spin" /> : <Sparkles />}
                AIによる競合情報調査
              </Button>
              {researchLoading || researchProgress === 100 ? (
                <div
                  data-testid="competitor-research-progress"
                  className="rounded-md border border-sky-100 bg-sky-50 px-3 py-2"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={researchProgress}
                >
                  <div className="mb-2 flex items-center justify-between text-xs font-medium text-sky-900">
                    <span>
                      {researchLoading
                        ? "競合情報を調査しています"
                        : "競合情報の調査が完了しました"}
                    </span>
                    <span>{researchProgress}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-sky-600 transition-all duration-500 ease-out"
                      style={{ width: `${researchProgress}%` }}
                    />
                  </div>
                </div>
              ) : null}
              {competitorJson ? (
                <Textarea
                  data-testid="competitor-research-json"
                  value={competitorJson}
                  onChange={(event) => {
                    setCompetitorJson(event.target.value);
                    if (competitorJsonError) {
                      setCompetitorJsonError("");
                    }
                  }}
                  className="min-h-64 font-mono text-xs"
                />
              ) : null}
              {competitorJsonError ? (
                <p
                  data-testid="competitor-research-json-error"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700"
                >
                  {competitorJsonError}
                </p>
              ) : null}
            </CardContent>
          </Card>
          ) : null}

          {activeInputStep === "theme" ? (
          <Card id="theme" className="border-sky-100">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle id="input-wizard-title-theme">テーマ・結び・執筆者</CardTitle>
                  <CardDescription>検索意図、読者、CTA、著者情報をまとめます。</CardDescription>
                </div>
                <Badge variant="optional">任意</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-700">
                    テーマ・キーワード
                  </span>
                  <Button
                    data-testid="theme-candidates-button"
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={generateThemeCandidates}
                    disabled={themeCandidateLoading}
                  >
                    {themeCandidateLoading ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Sparkles />
                    )}
                    AIで候補出力
                  </Button>
                </div>
                <Textarea
                  data-testid="theme-textarea"
                  value={theme}
                  onChange={(event) => setTheme(event.target.value)}
                  placeholder="複数キーワード、想定読者、検索意図、記事の狙い"
                  className="min-h-32"
                />
                <div className="grid grid-cols-2 gap-3">
                  <Field label="読者区分">
                    <select
                      data-testid="audience-type-select"
                      aria-label="記事の読者区分"
                      value={audienceType}
                      onChange={(event) => setAudienceType(event.target.value as AudienceType)}
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                    >
                      <option value="auto">入力内容から自動判定</option>
                      <option value="btoc">一般消費者向け（BtoC）</option>
                      <option value="btob">事業者・経営者向け（BtoB）</option>
                    </select>
                  </Field>
                  <Field label="記事構成">
                    <select
                      data-testid="article-structure-select"
                      aria-label="記事構成"
                      value={articleStructure}
                      onChange={(event) =>
                        setArticleStructure(event.target.value as ArticleStructure)
                      }
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                    >
                      <option value="auto">入力内容から自動判定</option>
                      <option value="textbook">教科書型</option>
                      <option value="faq">FAQ型</option>
                      <option value="case">ケース型</option>
                      <option value="comparison">比較型</option>
                      <option value="problem_solution">課題解決型</option>
                    </select>
                  </Field>
                </div>
                <Field label="構成方針（任意）">
                  <Textarea data-testid="structure-instruction" aria-label="構成方針" value={structureInstruction}
                    maxLength={2000} onChange={(event) => setStructureInstruction(event.target.value)}
                    placeholder="例：必要書類・返済負担・資金が必要な時期で比較し、最後に選択基準を示す" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="表">
                    <select data-testid="table-mode-select" aria-label="表" value={tableMode}
                      onChange={(event) => setTableMode(event.target.value as ArticleElementMode)}
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm">
                      <option value="auto">自動</option><option value="on">あり</option><option value="none">なし</option>
                    </select>
                  </Field>
                  <Field label="末尾の補足FAQ">
                    <select data-testid="supplemental-faq-mode-select" aria-label="末尾の補足FAQ" value={supplementalFaqMode}
                      onChange={(event) => setSupplementalFaqMode(event.target.value as ArticleElementMode)}
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm">
                      <option value="auto">自動</option><option value="on">あり</option><option value="none">なし</option>
                    </select>
                  </Field>
                  <Field label="導入文の直後の要点">
                    <select data-testid="key-takeaways-mode-select" aria-label="導入文の直後の要点" value={keyTakeawaysMode}
                      onChange={(event) => setKeyTakeawaysMode(event.target.value as KeyTakeawaysMode)}
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm">
                      <option value="none">なし</option><option value="on">あり</option>
                    </select>
                  </Field>
                </div>
                {themeCandidateError ? (
                  <div
                    data-testid="theme-candidates-error"
                    className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                  >
                    {themeCandidateError}
                  </div>
                ) : null}
                {themeCandidates ? (
                  <ThemeCandidateList
                    result={themeCandidates}
                    onApply={applyThemeCandidate}
                    appliedIndex={themeCandidateAppliedIndex}
                    applyMessage={themeCandidateApplyMessage}
                  />
                ) : null}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-700">
                    文末の結び文章
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                    <input
                      data-testid="closing-reuse-checkbox"
                      type="checkbox"
                      checked={closingReuseChecked}
                      onChange={(event) => togglePreviousClosing(event.target.checked)}
                      className="size-4 rounded border-slate-300"
                    />
                    前回と同じ内容
                  </label>
                </div>
                <Textarea
                  data-testid="closing-textarea"
                  value={closingText}
                  onChange={(event) => setClosingText(event.target.value)}
                  placeholder="自社LPへの誘導文、問い合わせ導線、CTA"
                />
                {closingReuseMessage ? (
                  <p className="text-xs text-slate-500">{closingReuseMessage}</p>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-700">執筆者名</span>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                      <input
                        data-testid="author-reuse-checkbox"
                        type="checkbox"
                        checked={authorReuseChecked}
                        onChange={(event) => togglePreviousAuthor(event.target.checked)}
                        className="size-4 rounded border-slate-300"
                      />
                      前回と同じ内容
                    </label>
                  </div>
                  <Input
                    data-testid="author-name-input"
                    value={author.name ?? ""}
                    onChange={(event) =>
                      setAuthor((current) => ({ ...current, name: event.target.value }))
                    }
                  />
                  {authorReuseMessage ? (
                    <p className="text-xs text-slate-500">{authorReuseMessage}</p>
                  ) : null}
                </div>
                <Field label="肩書き">
                  <Input
                    data-testid="author-title-input"
                    value={author.title ?? ""}
                    onChange={(event) =>
                      setAuthor((current) => ({ ...current, title: event.target.value }))
                    }
                  />
                </Field>
              </div>
              <Field label="紹介文">
                <Textarea
                  data-testid="author-bio-textarea"
                  value={author.bio ?? ""}
                  onChange={(event) =>
                    setAuthor((current) => ({ ...current, bio: event.target.value }))
                  }
                />
              </Field>
              <UploadRow
                label="執筆者画像"
                onFile={uploadAuthorImage}
                previewUrl={author.imageUrl}
                testId="author-image-upload-input"
              />
            </CardContent>
          </Card>
          ) : null}

          {activeInputStep === "primary-info" ? (
          <Card id="primary-info" className="border-sky-100">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle id="input-wizard-title-primary-info">
                    AIOのための一次情報
                  </CardTitle>
                  <CardDescription>
                    自社固有の経験、現場感、考え方を記事の差別化材料として使います。
                  </CardDescription>
                </div>
                <Badge variant="required">必須</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <fieldset>
                <legend className="text-sm font-semibold text-slate-800">
                  一次情報の種類
                  <span className="ml-2 text-xs font-normal text-slate-500">
                    複数選択できます
                  </span>
                </legend>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {primaryInformationOptions.map((option) => {
                    const selected = primaryInfoTypes.includes(option.id);
                    return (
                      <button
                        key={option.id}
                        data-testid={`primary-info-type-${option.id}`}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => togglePrimaryInformationType(option.id)}
                        className={cn(
                          "min-h-20 rounded-md border p-3 text-left transition",
                          selected
                            ? "border-sky-500 bg-sky-50 text-sky-950"
                            : "border-slate-200 bg-white text-slate-700 hover:border-sky-200 hover:bg-sky-50/50",
                        )}
                      >
                        <span className="flex items-start gap-2 text-sm font-semibold leading-5">
                          <span
                            className={cn(
                              "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border",
                              selected
                                ? "border-sky-600 bg-sky-600 text-white"
                                : "border-slate-300 bg-white text-transparent",
                            )}
                            aria-hidden="true"
                          >
                            <Check className="size-3.5" />
                          </span>
                          {option.label}
                        </span>
                        <span className="mt-1.5 block pl-7 text-xs leading-5 text-slate-500">
                          {option.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <Field label="具体的な一次情報">
                <Textarea
                  data-testid="primary-info-textarea"
                  value={primaryInfo}
                  required
                  onChange={(event) => {
                    setPrimaryInfo(event.target.value);
                    setInputWizardMessage("");
                  }}
                  placeholder="自社固有の経験や考えを書いて下さい。例：当社の支援現場では、◯◯の相談が多い。一人親方の事務作業はLINEでのやり取りが多く帳票不在も多い。"
                  className="min-h-36"
                />
              </Field>
              <p className="rounded-md border border-sky-100 bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-900">
                選択した種類と入力内容は、一般論を避けるための最重要情報として記事生成に渡します。
              </p>
            </CardContent>
          </Card>
          ) : null}

          {activeInputStep === "visual-tone" ? (
          <Card id="visual-tone" className="border-sky-100">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle id="input-wizard-title-visual-tone">
                    記事挿入画像のビジュアルトーン
                  </CardTitle>
                  <CardDescription>3方式のいずれかを選択してください。</CardDescription>
                </div>
                <Badge variant="required">必須</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-700">画像の枚数</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {imageGenerationEstimate(imageCount, visualTone.mode)}
                    </div>
                  </div>
                  <div className="flex rounded-md border border-slate-200 bg-white p-1">
                    {imageCountOptions.map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setImageCount(count)}
                        className={cn(
                          "min-w-12 rounded px-3 py-1.5 text-sm font-medium transition",
                          imageCount === count
                            ? "bg-slate-950 text-white"
                            : "text-slate-600 hover:bg-slate-100",
                        )}
                      >
                        {count}枚
                      </button>
                    ))}
                  </div>
                </div>
                {visualTone.mode === "upload" && imageCount > 1 ? (
                  <p className="mt-2 text-xs text-amber-700">
                    画像アップロード方式では、AI画像生成は行わず、アップロード画像1枚を反映します。
                  </p>
                ) : null}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ["preset", "選択肢"],
                  ["custom", "自然言語"],
                  ["upload", "画像アップロード"],
                ].map(([mode, label]) => (
                  <Button
                    key={mode}
                    data-testid={`visual-tone-mode-${mode}`}
                    type="button"
                    variant={visualTone.mode === mode ? "default" : "secondary"}
                    onClick={() =>
                      setVisualTone((current) => ({
                        ...current,
                        mode: mode as VisualToneInput["mode"],
                      }))
                    }
                  >
                    {label}
                  </Button>
                ))}
              </div>

              {visualTone.mode === "preset" ? (
                <div className="grid grid-cols-1 gap-2">
                  {tonePresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setVisualTone({ mode: "preset", preset })}
                      className={cn(
                        "rounded-md border px-3 py-2 text-left text-sm transition",
                        visualTone.preset === preset
                          ? "border-sky-500 bg-sky-50 text-sky-800"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                      )}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              ) : null}

              {visualTone.mode === "custom" ? (
                <Textarea
                  data-testid="visual-tone-custom-textarea"
                  value={visualTone.custom ?? ""}
                  onChange={(event) =>
                    setVisualTone({ mode: "custom", custom: event.target.value })
                  }
                  placeholder="例: 信頼感のある白背景、青と緑のアクセント、図解中心"
                  className="min-h-28"
                />
              ) : null}

              {visualTone.mode === "upload" ? (
                <UploadRow
                  label="挿入画像"
                  onFile={uploadToneImage}
                  previewUrl={visualTone.uploadedImageUrl}
                  testId="visual-tone-upload-input"
                />
              ) : null}
            </CardContent>
          </Card>
          ) : null}

          {activeInputStep === "word-count" ? (
          <Card id="word-count" className="border-sky-100">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle id="input-wizard-title-word-count">文字数</CardTitle>
                  <CardDescription>記事生成時の目標文字数です。</CardDescription>
                </div>
                <Badge variant="optional">任意</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <select
                data-testid="word-count-select"
                aria-label="記事の文字数"
                value={wordCount}
                onChange={(event) => setWordCount(Number(event.target.value) as WordCount)}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
              >
                {wordCountOptions.map((count) => (
                  <option key={count} value={count}>
                    {count.toLocaleString("ja-JP")}字
                  </option>
                ))}
              </select>
              <p className="rounded-md border border-sky-100 bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-900">
                AIO（AI検索最適化）記事の文字数は、一般的に1,000〜5,000字が目安とされています。
              </p>
            </CardContent>
          </Card>
          ) : null}

              <div className="border-t border-slate-200 bg-white px-5 py-4">
                {inputWizardMessage ? (
                  <div
                    data-testid="input-wizard-message"
                    className={cn(
                      "mb-3 rounded-md border px-3 py-2 text-xs leading-5",
                      inputWizardMessage.startsWith("入力が完了")
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-amber-200 bg-amber-50 text-amber-900",
                    )}
                    aria-live="polite"
                  >
                    {inputWizardMessage}
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-3">
                  <Button
                    data-testid="input-wizard-back"
                    type="button"
                    variant="secondary"
                    onClick={goBackInputWizard}
                    disabled={activeInputStepIndex === 0}
                  >
                    <ChevronLeft />
                    戻る
                  </Button>
                  <div className="text-xs text-slate-500">
                    {inputWizardSteps[activeInputStepIndex].required
                      ? "この項目は必須です"
                      : "この項目は任意です"}
                  </div>
                  <Button
                    data-testid="input-wizard-next"
                    type="button"
                    onClick={advanceInputWizard}
                  >
                    {activeInputStepIndex === inputWizardSteps.length - 1
                      ? "入力を完了"
                      : "次へ"}
                    {activeInputStepIndex < inputWizardSteps.length - 1 ? (
                      <ChevronRight />
                    ) : (
                      <Check />
                    )}
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-sm">
              {[
                { label: "保存・承認へ", href: "#approval", id: "approval" },
                { label: "WordPressへ", href: "#wordpress", id: "wordpress" },
              ].map(({ label, href, id }) =>
                draft ? (
                  <a
                    key={href}
                    href={href}
                    className="rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-center text-slate-100 transition hover:border-sky-400 hover:bg-slate-700"
                  >
                    {label}
                  </a>
                ) : (
                  <span
                    key={href}
                    aria-disabled="true"
                    data-testid={`step-nav-disabled-${id}`}
                    title="記事生成後に利用できます。"
                    className="cursor-not-allowed rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-center text-slate-500"
                  >
                    {label}
                  </span>
                ),
              )}
            </div>
          </fieldset>
        </aside>

        <section className="space-y-4">
          {activeError ? (
            <div
              data-testid="active-error"
              className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <div>{activeError}</div>
            </div>
          ) : null}

          <FetchResultAlerts
            referenceResults={fetchedReferences}
            competitorResults={fetchedCompetitors}
            onOpenStep={(step) => {
              setActiveInputStep(step);
              setInputWizardMessage("");
            }}
          />

          <GenerationLogsPanel
            logs={generationLogs}
            loading={logsLoading}
            error={logsError}
            hasMore={Boolean(logsNextCursor)}
            complete={logsComplete}
            loadingMore={logsLoadingMore}
            moreError={logsMoreError}
            onLoadMore={loadMoreGenerationLogs}
            expanded={logsExpanded}
            onToggle={() => setLogsExpanded((current) => !current)}
            onRefresh={loadGenerationLogs}
            onOpen={openGenerationLog}
            activeGenerationJobId={activeGenerationJobId}
            draftMutationPending={draftMutationPending}
          />

          <Card>
            <CardHeader>
              <CardTitle>生成状況</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3">
                {steps.map((step) => (
                  <div
                    key={step.id}
                    data-testid={`generation-step-${step.id}`}
                    className="min-h-24 rounded-md border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <StepIcon status={step.status} />
                      {step.label}
                    </div>
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      {step.detail || stepStatusLabel(step.status)}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {draft ? (
            <>
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <CardTitle>{draft.editedTitle}</CardTitle>
                      <CardDescription>
                        {draft.editedMetaDescription || "メタディスクリプション未入力"}
                      </CardDescription>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        data-testid="draft-preview-tab"
                        variant={tab === "preview" ? "default" : "secondary"}
                        onClick={() => setTab("preview")}
                      >
                        <FileText />
                        プレビュー
                      </Button>
                      <Button
                        data-testid="fullscreen-preview-button"
                        variant="secondary"
                        onClick={() => setFullscreenPreviewOpen(true)}
                      >
                        <Maximize2 />
                        全画面プレビュー
                      </Button>
                      <Button
                        data-testid="draft-edit-tab"
                        variant={tab === "edit" ? "default" : "secondary"}
                        onClick={() => setTab("edit")}
                      >
                        編集
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <fieldset disabled={draftEditingLocked} className="min-w-0 border-0 p-0">
                  {tab === "preview" ? (
                    <ArticlePreview
                      draft={draft}
                      imageRegenerating={imageRegenerating}
                      onEditDraft={(checkId) => focusDraftEditorForQualityCheck(checkId)}
                      onImproveQuality={(instruction) => {
                        setArticleRegenerationInstruction(instruction);
                        setArticleRegenerationDialogOpen(true);
                      }}
                      onRegenerateImages={() => {
                        setImageRegenerationProgress(0);
                        setImageRegenerationDialogOpen(true);
                      }}
                    />
                  ) : (
                    <ArticleEditor
                      draft={draft}
                      updateDraft={updateDraft}
                      updateFaq={updateFaq}
                      addFaq={addFaq}
                      removeFaq={removeFaq}
                      regenerateImage={openSingleImageRegeneration}
                    />
                  )}
                  </fieldset>
                </CardContent>
              </Card>

              <Card id="approval" className="scroll-mt-[360px]">
                <CardHeader>
                  <CardTitle>保存・承認</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      data-testid="save-draft-button"
                      variant="secondary"
                      onClick={saveCurrentDraft}
                      disabled={draftEditingLocked}
                    >
                      {saving ? <Loader2 className="animate-spin" /> : <Save />}
                      編集内容を保存
                    </Button>
                    <Button
                      data-testid="approve-draft-button"
                      onClick={approveCurrentDraft}
                      disabled={draftEditingLocked}
                    >
                      <CheckCircle2 />
                      承認済みに変更
                    </Button>
                    <Badge
                      data-testid="draft-status-badge"
                      variant={draft.status === "approved" ? "success" : "default"}
                    >
                      {statusLabel(draft.status)}
                    </Badge>
                  </div>
                  {draftActionMessage ? (
                    <div
                      data-testid="draft-action-message"
                      className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"
                      aria-live="polite"
                    >
                      {draftActionMessage}
                    </div>
                  ) : null}
                  {draftActionError ? (
                    <div
                      data-testid="draft-action-error"
                      className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-800"
                      aria-live="polite"
                    >
                      {draftActionError}
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <Card id="wordpress" className="scroll-mt-[360px]">
                <CardHeader>
                  <CardTitle>WordPress投稿</CardTitle>
                  <CardDescription>
                    Application Passwordは暗号化して保存します。
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-[1.2fr_0.8fr_1fr_auto] gap-3">
                    <Input
                      data-testid="wordpress-site-url"
                      value={wpForm.siteUrl}
                      onChange={(event) =>
                        updateWordpressForm({
                          siteUrl: event.target.value,
                        })
                      }
                      placeholder="https://wordpress.example.com"
                    />
                    <Input
                      data-testid="wordpress-username"
                      value={wpForm.username}
                      onChange={(event) =>
                        updateWordpressForm({
                          username: event.target.value,
                        })
                      }
                      placeholder="ユーザー名"
                    />
                    <Input
                      data-testid="wordpress-application-password"
                      value={wpForm.applicationPassword}
                      type="password"
                      onChange={(event) =>
                        updateWordpressForm({
                          applicationPassword: event.target.value,
                        })
                      }
                      placeholder="Application Password"
                    />
                    <Button
                      data-testid="wordpress-connect-button"
                      variant="secondary"
                      onClick={connectWordpress}
                    >
                      保存
                    </Button>
                  </div>
                  {wpConnectionError ? (
                    <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-800">
                      {wpConnectionError}
                    </div>
                  ) : null}
                  {wpConnectionMessage ? (
                    <div
                      data-testid="wordpress-connection-message"
                      className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"
                      aria-live="polite"
                    >
                      {wpConnectionMessage}
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                      投稿先
                      <select
                        data-testid="wordpress-post-type-select"
                        aria-label="WordPress投稿先"
                        value={wpForm.postType}
                        onChange={(event) => chooseWordpressPostType(event.target.value)}
                        disabled={!connection || wpPostTypesLoading}
                        className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm font-normal"
                      >
                        <option value="">
                          {wpPostTypesLoading ? "投稿先を読み込み中…" : "投稿先を選択してください"}
                        </option>
                        {wpPostTypes.map((postType) => (
                          <option key={postType.slug} value={postType.slug}>
                            {wordpressPostTypeLabel(postType, wpPostTypes)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <select
                      data-testid="wordpress-status-select"
                      aria-label="WordPress投稿ステータス"
                      value={wpForm.status}
                      onChange={(event) =>
                        updateWordpressForm({
                          status: event.target.value as "draft" | "publish",
                        })
                      }
                      className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                    >
                      <option value="draft">下書き</option>
                      <option value="publish">公開</option>
                    </select>
                    <Button
                      data-testid="wordpress-post-button"
                      onClick={postToWordpress}
                      disabled={
                        !connection ||
                        !wpForm.postType ||
                        wpPostTypesLoading ||
                        draft.status !== "approved" ||
                        draftEditingLocked
                      }
                    >
                      {posting ? <Loader2 className="animate-spin" /> : <Send />}
                      WordPressに投稿
                    </Button>
                    {connection ? (
                      <Badge variant="success">{connection.siteUrl}</Badge>
                    ) : null}
                    {draft.wordpressPostUrl ? (
                      <a
                        href={draft.wordpressPostUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-medium text-sky-700 underline"
                      >
                        投稿URL
                      </a>
                    ) : null}
                  </div>
                  {wpPostError && wpPostDraftId === draft.id ? (
                    <div
                      ref={wpPostErrorRef}
                      data-testid="wordpress-post-error"
                      role="alert"
                      className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-800"
                    >
                      <AlertCircle className="mt-1 size-4 shrink-0" />
                      <span>{wpPostError}</span>
                    </div>
                  ) : null}
                  {connection ? (
                    <p data-testid="wordpress-post-type-note" className="text-xs leading-5 text-slate-500">
                      投稿先は、WordPress管理画面のメニュー名（例：投稿、コラム）で表示されます。一覧にない投稿先は、WordPress側でREST APIに公開されていないか、接続したユーザーにその投稿先の編集権限がない可能性があります。一度選んだ投稿先は、このブラウザでは次回から自動で選ばれます。
                    </p>
                  ) : null}
                  {wpPostTypesError ? (
                    <div
                      data-testid="wordpress-post-type-error"
                      className="flex items-start justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-800"
                    >
                      <span>{wpPostTypesError}</span>
                      <Button
                        data-testid="wordpress-post-type-reload"
                        variant="secondary"
                        size="sm"
                        disabled={!connection || wpPostTypesLoading}
                        onClick={() => {
                          if (connection) void loadWordpressPostTypes(connection);
                        }}
                      >
                        再読み込み
                      </Button>
                    </div>
                  ) : null}
                  {wpPostMessage && wpPostDraftId === draft.id ? (
                    <div
                      ref={wpPostMessageRef}
                      data-testid="wordpress-post-message"
                      className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"
                      aria-live="polite"
                    >
                      {wpPostMessage}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardContent className="flex min-h-[520px] flex-col items-center justify-center text-center">
                <div className="flex size-14 items-center justify-center rounded-lg bg-slate-950 text-white">
                  <Sparkles className="size-6" />
                </div>
                <h2 className="mt-5 text-xl font-semibold">生成プレビュー</h2>
                <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
                  入力が揃うと、記事本文・タイトル・画像・承認状態がここに表示されます。
                </p>
              </CardContent>
            </Card>
          )}
        </section>
      </div>

      {draft && isFullscreenPreviewOpen ? (
        <FullscreenArticlePreview
          draft={draft}
          onClose={() => setFullscreenPreviewOpen(false)}
        />
      ) : null}

      {draft && imageRegenerationDialogOpen ? (
        <ImageRegenerationDialog
          instruction={imageRegenerationInstruction}
          progress={imageRegenerationProgress}
          regenerating={imageRegenerating}
          onInstructionChange={setImageRegenerationInstruction}
          onClose={() => setImageRegenerationDialogOpen(false)}
          onStart={startImageRegeneration}
        />
      ) : null}

      {draft && articleRegenerationDialogOpen ? (
        <ArticleRegenerationDialog
          instruction={articleRegenerationInstruction}
          onInstructionChange={setArticleRegenerationInstruction}
          onClose={() => setArticleRegenerationDialogOpen(false)}
          onStart={startArticleRegeneration}
        />
      ) : null}

      {draft && singleImageDialogOpen && singleImageTarget ? (
        <ImageRegenerationDialog
          title="画像の再作成"
          eyebrow={`生成画像 / ${singleImageTarget.slot}`}
          testIdPrefix="single-image-regeneration"
          instruction={singleImageInstruction}
          progress={singleImageProgress}
          regenerating={singleImageRegenerating}
          onInstructionChange={setSingleImageInstruction}
          onClose={() => setSingleImageDialogOpen(false)}
          onStart={startSingleImageRegeneration}
        />
      ) : null}
    </main>
  );
}

function InputList({
  items,
  setItems,
  urlPlaceholder,
  textPlaceholder,
  testIdPrefix,
}: {
  items: KeyValueInput[];
  setItems: (items: KeyValueInput[]) => void;
  urlPlaceholder: string;
  textPlaceholder: string;
  testIdPrefix?: string;
}) {
  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div key={item.id} className="rounded-md border border-slate-200 p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-500">入力 {index + 1}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setItems(items.filter((target) => target.id !== item.id))}
              disabled={items.length === 1}
              aria-label="削除"
            >
              <Trash2 />
            </Button>
          </div>
          <div className="mt-2 space-y-2">
            <Input
              data-testid={testIdPrefix ? `${testIdPrefix}-url-${index}` : undefined}
              value={item.url ?? ""}
              onChange={(event) =>
                setItems(
                  items.map((target) =>
                    target.id === item.id ? { ...target, url: event.target.value } : target,
                  ),
                )
              }
              placeholder={urlPlaceholder}
            />
            <Textarea
              data-testid={testIdPrefix ? `${testIdPrefix}-text-${index}` : undefined}
              value={item.text ?? ""}
              onChange={(event) =>
                setItems(
                  items.map((target) =>
                    target.id === item.id ? { ...target, text: event.target.value } : target,
                  ),
                )
              }
              placeholder={textPlaceholder}
            />
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="secondary"
        onClick={() => setItems([...items, blankInput()])}
      >
        <Plus />
        入力欄を追加
      </Button>
    </div>
  );
}

function AttachmentUploadPanel({
  title,
  files,
  uploading,
  onFiles,
  onRemove,
  testId,
}: {
  title: string;
  files: AttachedFileInput[];
  uploading: boolean;
  onFiles: (files: FileList | null) => void;
  onRemove: (id: string) => void;
  testId?: string;
}) {
  return (
    <div className="rounded-md border border-dashed border-slate-300 p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium text-slate-700">{title}</div>
          <p className="mt-1 text-xs text-slate-500">
            PDF/TXT/PPTX/XLSX/DOCX/HTMLを複数添付できます（1件{MAX_UPLOAD_LABEL}まで）。
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          添付
          <input
            data-testid={testId}
            type="file"
            multiple
            accept={ARTICLE_ATTACHMENT_ACCEPT}
            className="hidden"
            disabled={uploading}
            onChange={(event) => {
              onFiles(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
      </div>

      {files.length > 0 ? (
        <div className="mt-3 space-y-2">
          {files.map((file) => (
            <div
              key={file.id}
              className={cn(
                "flex items-start justify-between gap-3 rounded-md border p-2",
                file.ok ? "border-emerald-100 bg-emerald-50" : "border-amber-200 bg-amber-50",
              )}
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-slate-800">{file.name}</div>
                <div className="mt-1 text-xs leading-5 text-slate-600">
                  {file.ok
                    ? `解析済み / ${file.textLength.toLocaleString("ja-JP")}文字`
                    : `解析エラー / ${file.error || "本文を抽出できませんでした"}`}
                </div>
                <div className="text-xs text-slate-500">
                  {file.type || "形式不明"} / {formatBytes(file.size)}
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onRemove(file.id)}
                aria-label="添付を削除"
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ThemeCandidateList({
  result,
  onApply,
  appliedIndex,
  applyMessage,
}: {
  result: ThemeCandidateResult;
  onApply: (candidate: ThemeCandidate, index: number) => void;
  appliedIndex: number | null;
  applyMessage: string;
}) {
  return (
    <div className="space-y-2 rounded-md border border-sky-100 bg-sky-50 p-3">
      <p className="text-xs leading-5 text-sky-900">{result.summary}</p>
      <div className="space-y-2">
        {result.candidates.map((candidate, index) => (
          <div
            key={`${candidate.title}-${index}`}
            data-testid={`theme-candidate-card-${index}`}
            className="rounded-md border border-sky-100 bg-white p-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium text-slate-900">{candidate.title}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {candidate.keywords.map((keyword) => (
                    <Badge key={keyword} variant="default">
                      {keyword}
                    </Badge>
                  ))}
                </div>
                <p className="mt-2 text-xs leading-5 text-slate-600">
                  {candidate.searchIntent}
                </p>
              </div>
              <div className="relative shrink-0">
                <Button
                  data-testid={`theme-candidate-apply-${index}`}
                  type="button"
                  size="sm"
                  onClick={() => onApply(candidate, index)}
                >
                反映
                </Button>
                {appliedIndex === index && applyMessage ? (
                  <div
                    className="absolute right-0 top-full z-20 mt-2 whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 shadow-lg"
                    aria-live="polite"
                  >
                    {applyMessage}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}

function UploadRow({
  label,
  onFile,
  previewUrl,
  testId,
}: {
  label: string;
  onFile: (file: File | null) => void;
  previewUrl?: string;
  testId?: string;
}) {
  return (
    <div className="rounded-md border border-dashed border-slate-300 p-3">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-medium text-slate-700">{label}</div>
          <p className="mt-1 text-xs text-slate-500">PNG/JPEG/WebP/GIF・{MAX_UPLOAD_LABEL}まで</p>
          <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="size-4" />
            アップロード
            <input
              data-testid={testId}
              type="file"
              accept={ARTICLE_IMAGE_ACCEPT}
              className="hidden"
              onChange={(event) => {
                onFile(event.target.files?.[0] ?? null);
                event.currentTarget.value = "";
              }}
            />
          </label>
        </div>
        {previewUrl ? <PreviewImage src={previewUrl} alt={label} className="size-20" /> : null}
      </div>
    </div>
  );
}

function FetchFailures({ results }: { results: FetchResult[] }) {
  const failures = results.filter((result) => !result.ok && result.reason);
  const unusableEvidence = results.filter(
    (result) => result.ok && result.evidenceUsable === false,
  );
  const notes = results.filter(
    (result) => result.ok && result.evidenceUsable !== false && result.reason,
  );
  if (failures.length === 0 && unusableEvidence.length === 0 && notes.length === 0) return null;
  return (
    <div className="space-y-2">
      {failures.length > 0 ? (
        <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-semibold text-amber-900">取得失敗</p>
          {failures.map((failure) => (
            <div
              key={`${failure.url}-${failure.reason}`}
              className="text-xs leading-5 text-amber-900"
            >
              <span className="font-semibold">{failure.url}</span>:{" "}
              {formatFetchReason(failure.reason)}
            </div>
          ))}
        </div>
      ) : null}
      {unusableEvidence.length > 0 ? (
        <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-semibold text-amber-900">
            URL取得成功・記事根拠には未使用
          </p>
          <p className="text-xs leading-5 text-amber-900">
            ページ自体には接続できましたが、本文として利用できる根拠を確認できませんでした。該当入力へ戻り、必要な本文を手動テキストで補ってください。
          </p>
          {unusableEvidence.map((result) => (
            <div
              key={`${result.url}-${result.reason}`}
              className="text-xs leading-5 text-amber-900"
            >
              <span className="font-semibold">{result.url}</span>: {formatFetchReason(result.reason)}
            </div>
          ))}
        </div>
      ) : null}
      {notes.length > 0 ? (
        <div className="space-y-2 rounded-md border border-sky-100 bg-sky-50 p-3">
          <p className="text-xs font-semibold text-sky-900">取得成功（補足）</p>
          {notes.map((note) => (
            <div key={`${note.url}-${note.reason}`} className="text-xs leading-5 text-sky-900">
              <span className="font-semibold">{note.url}</span>:{" "}
              {formatFetchReason(note.reason)}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function FetchResultAlerts({
  referenceResults,
  competitorResults,
  onOpenStep,
}: {
  referenceResults: FetchResult[];
  competitorResults: FetchResult[];
  onOpenStep: (step: "references" | "competitors") => void;
}) {
  const referenceNotices = referenceResults.filter((result) => result.reason);
  const competitorNotices = competitorResults.filter((result) => result.reason);
  if (referenceNotices.length === 0 && competitorNotices.length === 0) return null;
  const hasFailures = [...referenceNotices, ...competitorNotices].some(
    (result) => !result.ok || result.evidenceUsable === false,
  );

  return (
    <Card
      data-testid="fetch-result-alerts"
      className={hasFailures ? "border-amber-200" : "border-sky-200"}
    >
      <CardHeader>
        <CardTitle>URL取得結果</CardTitle>
        <CardDescription>
          {hasFailures
            ? "取得失敗、または記事根拠として利用できなかったURLは、該当入力へ戻って手動テキストで補えます。"
            : "URLは取得できました。本文抽出時の補足情報を確認できます。"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {referenceNotices.length > 0 ? (
          <section data-testid="reference-fetch-results" className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">参照情報</h3>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => onOpenStep("references")}
              >
                参照情報を修正
              </Button>
            </div>
            <FetchFailures results={referenceNotices} />
          </section>
        ) : null}
        {competitorNotices.length > 0 ? (
          <section data-testid="competitor-fetch-results" className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">競合情報</h3>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => onOpenStep("competitors")}
              >
                競合情報を修正
              </Button>
            </div>
            <FetchFailures results={competitorNotices} />
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}

function GenerationLogsPanel({
  logs,
  loading,
  error,
  hasMore,
  complete,
  loadingMore,
  moreError,
  onLoadMore,
  expanded,
  onToggle,
  onRefresh,
  onOpen,
  activeGenerationJobId,
  draftMutationPending,
}: {
  logs: GenerationLogSummary[];
  loading: boolean;
  error: string;
  hasMore: boolean;
  complete: boolean;
  loadingMore: boolean;
  moreError: string;
  onLoadMore: () => void;
  expanded: boolean;
  onToggle: () => void;
  onRefresh: () => void;
  onOpen: (jobId: string) => void;
  activeGenerationJobId: string | null;
  draftMutationPending: boolean;
}) {
  return (
    <Card data-testid="generation-logs-panel">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>生成ログ</CardTitle>
            {expanded ? (
              <CardDescription>
              過去の入力、最終アウトプット、WordPress投稿状態を確認できます。
              </CardDescription>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Badge variant="default" data-testid="generation-logs-count">
              {logs.length}件{hasMore ? "表示（続きあり）" : ""}
            </Badge>
            <Button
              data-testid="generation-logs-toggle"
              type="button"
              variant="secondary"
              size="sm"
              onClick={onToggle}
            >
              {expanded ? <ChevronUp /> : <ChevronDown />}
              {expanded ? "閉じる" : "開く"}
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={onRefresh} disabled={loading}>
            {loading ? <Loader2 className="animate-spin" /> : <RefreshCcw />}
            更新
            </Button>
          </div>
        </div>
      </CardHeader>
      {expanded ? (
        <CardContent data-testid="generation-logs-content">
        {error ? (
          <div
            data-testid="generation-logs-error"
            className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-800"
          >
            {error}
          </div>
        ) : logs.length === 0 ? (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
            まだ生成ログはありません。
          </div>
        ) : (
          <>
          <div className="max-h-[360px] overflow-auto rounded-md border border-slate-200">
            <table className="w-full min-w-[1030px] table-fixed text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="w-[150px] whitespace-nowrap px-3 py-2">日時</th>
                  <th className="w-[300px] whitespace-nowrap px-3 py-2">インプット</th>
                  <th className="w-[260px] whitespace-nowrap px-3 py-2">最終アウトプット</th>
                  <th className="w-[120px] whitespace-nowrap px-3 py-2">WordPress</th>
                  <th className="w-[110px] whitespace-nowrap px-3 py-2">状態</th>
                  <th className="w-[90px] whitespace-nowrap px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {logs.map((log) => (
                  <tr key={log.id} className="align-top">
                    <td className="px-3 py-3 text-xs text-slate-500">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      <div className="line-clamp-2">{log.inputSummary}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="line-clamp-2 font-medium text-slate-900">
                        {log.outputTitle || "生成中または未生成"}
                      </div>
                      {log.outputSlug ? (
                        <div className="mt-1 truncate text-xs text-slate-500">
                          {log.outputSlug}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600">
                      {wordpressStatusLabel(log.wordpressPostStatus)}
                    </td>
                    <td className="px-3 py-3">
                      <Badge variant={log.status === "completed" ? "success" : "default"}>
                        {generationJobStatusLabel(log.status)}
                      </Badge>
                    </td>
                    <td className="px-3 py-3">
                      <Button
                        data-testid={`generation-log-open-${log.id}`}
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => onOpen(log.id)}
                        disabled={Boolean(activeGenerationJobId) || draftMutationPending}
                        title={
                          activeGenerationJobId
                            ? "記事生成中は生成ログを開けません。"
                            : undefined
                        }
                      >
                        開く
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {hasMore || moreError || !complete || logs.length > generationLogPageSize ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {hasMore ? (
                <Button
                  data-testid="generation-logs-load-more"
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onLoadMore}
                  disabled={loading || loadingMore}
                >
                  {loadingMore ? <Loader2 className="animate-spin" /> : <ChevronDown />}
                  さらに古いログを表示（{generationLogPageSize}件ずつ）
                </Button>
              ) : (
                <span data-testid="generation-logs-end" className="text-xs text-slate-500">
                  {complete ? "最も古い生成ログまで表示しています。" : "表示できる生成ログはここまでです。"}
                </span>
              )}
              {moreError ? (
                <span
                  data-testid="generation-logs-more-error"
                  className="text-xs leading-5 text-rose-700"
                  aria-live="polite"
                >
                  続きを読み込めませんでした。表示中の一覧はそのまま使えます。もう一度お試しください。（{moreError}）
                </span>
              ) : null}
              {!complete ? (
                <span data-testid="generation-logs-incomplete" className="text-xs leading-5 text-amber-700">
                  保存件数が多いため、一部の古い生成ログを一覧に表示できない可能性があります。必要な記事が見つからない場合は管理者へご連絡ください。
                </span>
              ) : null}
            </div>
          ) : null}
          </>
        )}
        </CardContent>
      ) : null}
    </Card>
  );
}

function ArticlePreview({
  draft,
  imageRegenerating,
  onEditDraft,
  onImproveQuality,
  onRegenerateImages,
}: {
  draft: ArticleDraft;
  imageRegenerating: boolean;
  onEditDraft: (checkId: string) => void;
  onImproveQuality: (instruction: string) => void;
  onRegenerateImages: () => void;
}) {
  const generatedImageSlots = useMemo(() => getGeneratedImageSlots(draft.images), [
    draft.images,
  ]);
  const missingGeneratedImagePrompts = useMemo(
    () =>
      getMissingGeneratedImagePrompts(
        draft.aiResult.image_prompts,
        draft.images,
        draft.inputPayload.imageCount,
      ),
    [draft.aiResult.image_prompts, draft.images, draft.inputPayload.imageCount],
  );
  const canRegenerateImages =
    generatedImageSlots.size > 0 || missingGeneratedImagePrompts.length > 0;
  const sourceList = useMemo(() => collectDraftSourceList(draft), [draft]);
  const bodyQualityEvaluation = useMemo(
    () =>
      evaluateArticleQuality(renderArticleHtml(draft), {
        themeText: draft.inputPayload.theme,
        targetReaderText: draft.aiResult.target_reader,
        searchIntentText: draft.aiResult.search_intent,
        primaryInfo: draft.inputPayload.primaryInfo,
        closingText: draft.inputPayload.closingText,
        referenceTexts: collectDraftReferenceTexts(draft),
        sourceUrls: sourceList.map((source) => source.url),
        competitorTexts: collectDraftCompetitorTexts(draft),
        targetWordCount: draft.inputPayload.wordCount,
        audienceType: draft.inputPayload.audienceType,
        articleStructure: draft.aiResult.resolved_article_structure ?? draft.inputPayload.articleStructure,
        structureInstruction: draft.inputPayload.structureInstruction,
        regenerationInstruction: draft.inputPayload.regenerationInstruction,
        tableMode: draft.inputPayload.tableMode,
        supplementalFaqMode: draft.inputPayload.supplementalFaqMode ?? (draft.aiResult.content_policy_version === 2 ? "auto" : undefined),
        additionalPublicationTexts: [draft.editedTitle, draft.editedMetaDescription],
      }),
    [draft, sourceList],
  );
  const titleQualityEvaluation = useMemo(
    () =>
      evaluateTitleQuality({
        selectedTitle: draft.editedTitle,
        titleCandidates: draft.aiResult.title_candidates,
        themeText: draft.inputPayload.theme,
        primaryInfo: draft.inputPayload.primaryInfo,
      }),
    [draft],
  );
  const faqQualityEvaluation = useMemo(
    () =>
      evaluateFaqQuality({
        faqItems: draft.faqItems,
        supplementalFaqMode: draft.inputPayload.supplementalFaqMode ?? (draft.aiResult.content_policy_version === 2 ? "auto" : undefined),
        themeText: draft.inputPayload.theme,
        primaryInfo: draft.inputPayload.primaryInfo,
        referenceTexts: collectDraftReferenceTexts(draft),
        competitorTexts: collectDraftCompetitorTexts(draft),
      }),
    [draft],
  );
  const metaDescriptionQualityEvaluation = useMemo(
    () =>
      evaluateMetaDescriptionQuality({
        metaDescription: draft.editedMetaDescription,
        themeText: draft.inputPayload.theme,
        primaryInfo: draft.inputPayload.primaryInfo,
      }),
    [draft],
  );
  const imageAltQualityEvaluation = useMemo(
    () =>
      evaluateImageAltQuality({
        images: draft.images,
        imagePrompts: draft.aiResult.image_prompts,
        imageCount: draft.inputPayload.imageCount,
        themeText: draft.inputPayload.theme,
        primaryInfo: draft.inputPayload.primaryInfo,
      }),
    [draft],
  );
  const qualityEvaluation = useMemo(
    () =>
      combineQualityEvaluations(
        titleQualityEvaluation,
        bodyQualityEvaluation,
        faqQualityEvaluation,
        metaDescriptionQualityEvaluation,
        imageAltQualityEvaluation,
      ),
    [
      bodyQualityEvaluation,
      faqQualityEvaluation,
      imageAltQualityEvaluation,
      metaDescriptionQualityEvaluation,
      titleQualityEvaluation,
    ],
  );
  const failedQualityChecks = useMemo(
    () => qualityEvaluation.checks.filter((check) => !check.passed),
    [qualityEvaluation],
  );
  const passedQualityChecks = useMemo(
    () => qualityEvaluation.checks.filter((check) => check.passed),
    [qualityEvaluation],
  );
  const orderedQualityChecks = useMemo(
    () => [...failedQualityChecks, ...passedQualityChecks],
    [failedQualityChecks, passedQualityChecks],
  );
  const publicationReadiness = qualityEvaluation.publicationReadiness;
  const [copyStatus, setCopyStatus] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);
  const copyStatusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyStatusTimerRef.current) {
        window.clearTimeout(copyStatusTimerRef.current);
      }
    };
  }, []);

  function showCopyStatus(message: string, tone: "success" | "error" = "success") {
    setCopyStatus({ message, tone });
    if (copyStatusTimerRef.current) {
      window.clearTimeout(copyStatusTimerRef.current);
    }
    copyStatusTimerRef.current = window.setTimeout(() => {
      setCopyStatus(null);
    }, 2600);
  }

  async function handleCopy(label: string, value: string) {
    try {
      await copyTextToClipboard(value);
      showCopyStatus(`${label}をコピーしました。`);
    } catch {
      showCopyStatus(`${label}をコピーできませんでした。${copyManualRecoveryText(label)}`, "error");
    }
  }

  function handleDownload() {
    try {
      downloadArticleHtml(draft);
      showCopyStatus("HTMLファイルを書き出しました。");
    } catch {
      showCopyStatus(
        "HTML出力に失敗しました。本文HTMLをコピーして手動で保存してください。",
        "error",
      );
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-6">
      <article className="article-preview min-h-[720px] rounded-md border border-slate-200 bg-white p-8">
        <h1>{draft.editedTitle}</h1>
        <div dangerouslySetInnerHTML={{ __html: renderArticleHtml(draft) }} />
      </article>
      <aside className="space-y-4">
        <InfoPanel title="コピー/出力">
          <div className="grid grid-cols-2 gap-2">
            <Button
              data-testid="copy-title-button"
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleCopy("タイトル", draft.editedTitle)}
            >
              <ClipboardCopy />
              タイトル
            </Button>
            <Button
              data-testid="copy-meta-button"
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleCopy("メタ", draft.editedMetaDescription)}
            >
              <ClipboardCopy />
              メタ
            </Button>
            <Button
              data-testid="copy-body-html-button"
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleCopy("本文HTML", renderArticleHtml(draft))}
            >
              <ClipboardCopy />
              本文HTML
            </Button>
            <Button
              data-testid="copy-handoff-button"
              type="button"
              variant="secondary"
              size="sm"
              className="col-span-2"
              onClick={() => handleCopy("入稿セット", buildEditorialHandoffText(draft))}
            >
              <ClipboardCopy />
              入稿セット
            </Button>
            <Button
              data-testid="download-html-button"
              type="button"
              variant="secondary"
              size="sm"
              className="col-span-2"
              onClick={handleDownload}
            >
              <Download />
              HTML出力
            </Button>
          </div>
          <p data-testid="copy-body-html-scope-note" className="mt-2 text-xs leading-5 text-slate-500">
            「本文HTML」と「HTML出力」は、{FAQ_SECTION_HEADING}と{SOURCE_SECTION_HEADING}を本文の後ろに含む記事全体です。
          </p>
          {copyStatus ? (
            <div
              data-testid="copy-export-status"
              data-status={copyStatus.tone}
              className={cn(
                "mt-3 flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium",
                copyStatus.tone === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-rose-200 bg-rose-50 text-rose-700",
              )}
              aria-live="polite"
            >
              {copyStatus.tone === "success" ? (
                <Check className="size-4" />
              ) : (
                <AlertCircle className="size-4" />
              )}
              {copyStatus.message}
            </div>
          ) : null}
        </InfoPanel>
        <InfoPanel title="AIO自己評価">
          <div className="text-3xl font-semibold">
            {draft.aiResult.aio_score_self_evaluation.score}
            <span className="text-sm text-slate-500"> / 100</span>
          </div>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            {draft.aiResult.aio_score_self_evaluation.strengths.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-5 text-slate-500">
            生成時点のAI出力に対する自己評価です。編集後には更新されず、公開可否を保証しません。
          </p>
        </InfoPanel>
        <InfoPanel
          title="編集品質チェック"
          action={
            <Button
              data-testid="quality-improve-regenerate-button"
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onImproveQuality(buildQualityRegenerationInstruction(qualityEvaluation))}
            >
              <RefreshCcw />
              品質改善して再作成
            </Button>
          }
        >
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-semibold">{qualityEvaluation.score}</span>
            <span className="text-sm text-slate-500">/ 100</span>
          </div>
          <div
            data-testid="quality-priority-summary"
            className={cn(
              "mt-3 rounded-md border px-3 py-2 text-xs font-medium",
              failedQualityChecks.length
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-emerald-200 bg-emerald-50 text-emerald-800",
            )}
          >
            {failedQualityChecks.length
              ? `改善優先: ${failedQualityChecks.length}件。未達項目を先に表示しています。`
              : "編集品質のチェックを満たしています。公開前チェックは別に確認してください。"}
          </div>
          <div className="mt-3 space-y-2 text-xs leading-5">
            {orderedQualityChecks.map((check) => (
              <div
                key={check.id}
                data-testid={check.passed ? "quality-check-passed" : "quality-check-failed"}
                className={cn(
                  "rounded-md border px-3 py-2",
                  check.passed
                    ? "border-emerald-100 bg-emerald-50 text-emerald-800"
                    : "border-amber-200 bg-amber-50 text-amber-900",
                )}
              >
                <div className="font-semibold">{check.label}</div>
                <div className="mt-0.5">{check.detail}</div>
                {!check.passed ? (
                  <>
                    <div
                      data-testid="quality-edit-guidance"
                      className="mt-2 rounded border border-amber-200 bg-white/70 px-2 py-1 text-[11px] font-medium text-amber-950"
                    >
                      {qualityCheckEditGuidance(check.id)}
                    </div>
                    <Button
                      data-testid="quality-edit-draft-button"
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="mt-2"
                      onClick={() => onEditDraft(check.id)}
                    >
                      編集タブへ
                    </Button>
                  </>
                ) : null}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">
            現在のタイトル・本文・FAQ・出典から組み立てた最終HTMLを対象に、編集のたび再計算します。
          </p>
        </InfoPanel>
        <InfoPanel title="公開前チェック">
          <div
            data-testid="publication-readiness-summary"
            data-status={publicationReadiness?.publishReady ? "ready" : "review-required"}
            className={cn(
              "rounded-md border px-3 py-2 text-sm font-semibold",
              publicationReadiness?.publishReady
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-900",
            )}
          >
            {publicationReadiness?.publishReady
              ? "機械検査で公開阻害要因は見つかりませんでした。"
              : `要確認: ${publicationReadiness?.issues.length ?? 0}件。編集品質スコアでは相殺されません。`}
          </div>
          {publicationReadiness?.issues.length ? (
            <div className="mt-3 space-y-2 text-xs leading-5">
              {publicationReadiness.issues.map((issue, index) => (
                <div
                  key={`${issue.id}-${index}`}
                  data-testid="publication-readiness-issue"
                  className={cn(
                    "rounded-md border px-3 py-2",
                    issue.severity === "blocker"
                      ? "border-rose-200 bg-rose-50 text-rose-900"
                      : "border-amber-200 bg-amber-50 text-amber-900",
                  )}
                >
                  <div className="font-semibold">{issue.label}</div>
                  <div className="mt-0.5">{issue.detail}</div>
                </div>
              ))}
            </div>
          ) : null}
          <p className="mt-3 text-xs leading-5 text-slate-500">
            FAQ重複、文字化け、未裏付け数値、条件の一般化、リンク、制作過程の文言を確認します。対象・前提・例外の意味が保たれているかは自動判定だけでは保証できません。要約・要点も含め、最終判断は編集者が行ってください。
          </p>
          {draft.aiResult.editor_warnings?.length ? (
            <details className="mt-3 text-xs text-amber-900" data-testid="generation-editor-warnings">
              <summary>生成時の注意情報（編集後も原文照合用に保持）</summary>
              <ul className="mt-2 list-disc space-y-1 pl-4">{draft.aiResult.editor_warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
            </details>
          ) : null}
        </InfoPanel>
        <InfoPanel title={SOURCE_SECTION_HEADING}>
          <div data-testid="preview-source-list" className="space-y-2 text-sm">
            {sourceList.length === 0 ? (
              <p className="text-xs text-slate-500">記事末尾に載せる出典はありません。</p>
            ) : (
              sourceList.map((source) => (
                <div key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block break-all text-sky-700 underline"
                  >
                    {formatSourceLabel(source)}
                  </a>
                  {source.linkedInBody ? (
                    <p className="text-xs text-slate-500">本文内にリンクがあるため、末尾の一覧には載りません。</p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </InfoPanel>
        <InfoPanel
          title="生成画像"
          action={
            <Button
              data-testid="image-regenerate-all-button"
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRegenerateImages}
              disabled={!canRegenerateImages || imageRegenerating}
            >
              {imageRegenerating ? (
                <Loader2 className="animate-spin" />
              ) : (
                <RefreshCcw />
              )}
              画像のみ再作成
            </Button>
          }
        >
          <div className="space-y-3">
            {missingGeneratedImagePrompts.length > 0 ? (
              <div
                data-testid="missing-generated-images-recovery"
                className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"
              >
                初回画像生成に失敗した可能性があります。画像プロンプトは残っているため、
                「画像のみ再作成」から再試行できます。
                <div className="mt-2 flex flex-wrap gap-1">
                  {missingGeneratedImagePrompts.map((prompt) => (
                    <Badge key={prompt.slot} variant="default">
                      {prompt.slot}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
            {draft.images.map((image) => (
              <div key={image.id}>
                <PreviewImage
                  src={image.url}
                  alt={image.altText}
                  className="h-36 w-full"
                />
                <div className="mt-1 text-xs text-slate-500">{image.slot}</div>
              </div>
            ))}
          </div>
        </InfoPanel>
      </aside>
    </div>
  );
}

function FullscreenArticlePreview({
  draft,
  onClose,
}: {
  draft: ArticleDraft;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 p-6"
      role="dialog"
      aria-modal="true"
      aria-label="全画面プレビュー"
    >
      <div className="mx-auto flex h-full max-w-[1440px] flex-col overflow-hidden rounded-lg bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-sky-700">全画面プレビュー</div>
            <h2 className="truncate text-lg font-semibold text-slate-950">
              {draft.editedTitle}
            </h2>
          </div>
          <Button type="button" variant="secondary" onClick={onClose}>
            <X />
            閉じる
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-6">
          <article className="article-preview mx-auto min-h-full max-w-[980px] rounded-md border border-slate-200 bg-white p-10">
            <h1>{draft.editedTitle}</h1>
            <div dangerouslySetInnerHTML={{ __html: renderArticleHtml(draft) }} />
          </article>
        </div>
      </div>
    </div>
  );
}

function ArticleRegenerationDialog({
  instruction,
  onInstructionChange,
  onClose,
  onStart,
}: {
  instruction: string;
  onInstructionChange: (value: string) => void;
  onClose: () => void;
  onStart: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-6"
      role="dialog"
      aria-modal="true"
      aria-label="記事の再作成"
    >
      <div className="w-full max-w-[680px] rounded-lg bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="text-sm font-semibold text-sky-700">生成済みドラフト</div>
            <h2 className="text-lg font-semibold text-slate-950">記事の再作成</h2>
          </div>
          <Button type="button" variant="secondary" size="icon" onClick={onClose} aria-label="閉じる">
            <X />
          </Button>
        </div>
        <div className="space-y-4 px-6 py-5">
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
            再作成は、現在のフォーム入力と追加指示を使って記事全文を生成し直します。編集済み本文は新しい本文へ引き継がれません。現在のドラフトは生成完了まで保持され、保存済みの生成ログから再確認できます。
          </div>
          <Field label="再作成方針">
            <Textarea
              data-testid="article-regeneration-instruction"
              value={instruction}
              onChange={(event) => onInstructionChange(event.target.value)}
              placeholder="例：より初心者向けに、比較表を厚くし、導入メリットと注意点を強調してください。CTAは自然に残してください。"
              className="min-h-36"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              data-testid="article-regeneration-cancel"
              type="button"
              variant="secondary"
              onClick={onClose}
            >
              キャンセル
            </Button>
            <Button data-testid="article-regeneration-start" type="button" onClick={onStart}>
              <RefreshCcw />
              再作成を開始
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ImageRegenerationDialog({
  title = "画像のみ再作成",
  eyebrow = "生成画像",
  placeholder = "例：よりBtoB SaaSらしく、白背景で、ダッシュボード画面と記事構成図が伝わる画像にしてください。人物は入れず、青とグレー基調で信頼感を出してください。",
  testIdPrefix = "image-regeneration",
  instruction,
  progress,
  regenerating,
  onInstructionChange,
  onClose,
  onStart,
}: {
  title?: string;
  eyebrow?: string;
  placeholder?: string;
  testIdPrefix?: string;
  instruction: string;
  progress: number;
  regenerating: boolean;
  onInstructionChange: (value: string) => void;
  onClose: () => void;
  onStart: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-[640px] rounded-lg bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="text-sm font-semibold text-sky-700">{eyebrow}</div>
            <h2 className="text-lg font-semibold text-slate-950">{title}</h2>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={onClose}
            disabled={regenerating}
            aria-label="閉じる"
          >
            <X />
          </Button>
        </div>
        <div className="space-y-4 px-6 py-5">
          <Field label="再作成方針">
            <Textarea
              data-testid={`${testIdPrefix}-instruction`}
              value={instruction}
              onChange={(event) => onInstructionChange(event.target.value)}
              disabled={regenerating}
              placeholder={placeholder}
              className="min-h-32"
            />
          </Field>
          <div
            data-testid={`${testIdPrefix}-progress`}
            className="rounded-md border border-sky-100 bg-sky-50 px-3 py-2"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-sky-900">
              <span>
                {regenerating
                  ? "画像を再作成しています"
                  : progress === 100
                    ? "再作成が完了しました"
                    : "再作成待機中"}
              </span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-sky-600 transition-all duration-500 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              data-testid={`${testIdPrefix}-close`}
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={regenerating}
            >
              {progress === 100 ? "閉じる" : "キャンセル"}
            </Button>
            <Button
              data-testid={`${testIdPrefix}-start`}
              type="button"
              onClick={onStart}
              disabled={regenerating}
            >
              {regenerating ? <Loader2 className="animate-spin" /> : <RefreshCcw />}
              再作成を開始
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ArticleEditor({
  draft,
  updateDraft,
  updateFaq,
  addFaq,
  removeFaq,
  regenerateImage,
}: {
  draft: ArticleDraft;
  updateDraft: <K extends keyof ArticleDraft>(key: K, value: ArticleDraft[K]) => void;
  updateFaq: (index: number, key: keyof FaqItem, value: string) => void;
  addFaq: () => void;
  removeFaq: (index: number) => void;
  regenerateImage: (image: ArticleImage) => void;
}) {
  const sourceList = useMemo(() => collectDraftSourceList(draft), [draft]);
  const sourceNameMentions = useMemo(
    () =>
      findSourceNameMentions(
        draft.editedBodyHtml,
        sourceList,
        draft.faqItems.flatMap((item) => [item.question, item.answer]),
      ),
    [draft.editedBodyHtml, draft.faqItems, sourceList],
  );
  const [copyStatus, setCopyStatus] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);
  const copyStatusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyStatusTimerRef.current) {
        window.clearTimeout(copyStatusTimerRef.current);
      }
    };
  }, []);

  function showCopyStatus(message: string, tone: "success" | "error" = "success") {
    setCopyStatus({ message, tone });
    if (copyStatusTimerRef.current) {
      window.clearTimeout(copyStatusTimerRef.current);
    }
    copyStatusTimerRef.current = window.setTimeout(() => {
      setCopyStatus(null);
    }, 2600);
  }

  async function handleCopyFullArticle() {
    const label = "記事全体のHTML";
    try {
      await copyTextToClipboard(renderArticleHtml(draft));
      showCopyStatus(`${label}をコピーしました。`);
    } catch {
      showCopyStatus(`${label}をコピーできませんでした。${copyManualRecoveryText(label)}`, "error");
    }
  }

  function updateSourceLabel(source: DraftSourceListItem, label: { publisher?: string; title?: string }) {
    updateDraft("aiResult", {
      ...draft.aiResult,
      sources: updateDeclaredSourceLabel(draft.aiResult.sources, sourceList, source, label),
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4">
        <Field label="タイトル">
          <Input
            data-testid="draft-title-input"
            value={draft.editedTitle}
            onChange={(event) => updateDraft("editedTitle", event.target.value)}
          />
        </Field>
        <Field label="スラッグ">
          <Input
            data-testid="draft-slug-input"
            value={draft.editedSlug}
            onChange={(event) => updateDraft("editedSlug", event.target.value)}
          />
        </Field>
      </div>
      <Field label="タイトル候補">
        <div className="flex flex-wrap gap-2">
          {draft.aiResult.title_candidates.map((title) => (
            <button
              key={title}
              type="button"
              onClick={() => updateDraft("editedTitle", title)}
              className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm hover:bg-slate-50"
            >
              {title}
            </button>
          ))}
        </div>
      </Field>
      <Field label="メタディスクリプション">
        <Textarea
          data-testid="draft-meta-textarea"
          value={draft.editedMetaDescription}
          onChange={(event) => updateDraft("editedMetaDescription", event.target.value)}
        />
      </Field>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="draft-body-html" className="text-sm font-medium text-slate-700">
            本文HTML
          </label>
          <Button
            data-testid="copy-full-article-html-button"
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleCopyFullArticle}
          >
            <ClipboardCopy />
            記事全体のHTMLをコピー（FAQ・参考資料を含む）
          </Button>
        </div>
        <p id="draft-body-html-note" data-testid="draft-body-html-note" className="text-xs leading-5 text-slate-500">
          この欄は本文だけです。{FAQ_SECTION_HEADING}と{SOURCE_SECTION_HEADING}は、コピー・HTML出力・WordPress投稿のときに本文の後ろへ自動で付きます。この欄には貼り付けないでください。
        </p>
        {copyStatus ? (
          <div
            data-testid="editor-copy-status"
            data-status={copyStatus.tone}
            className={cn(
              "flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium",
              copyStatus.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-rose-200 bg-rose-50 text-rose-700",
            )}
            aria-live="polite"
          >
            {copyStatus.tone === "success" ? (
              <Check className="size-4" />
            ) : (
              <AlertCircle className="size-4" />
            )}
            {copyStatus.message}
          </div>
        ) : null}
        {sourceNameMentions.length > 0 ? (
          <div
            data-testid="draft-source-name-notice"
            className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"
          >
            <div className="font-semibold">
              本文・FAQに参考資料の機関名・資料名があります（{sourceNameMentions.length}件）
            </div>
            <p className="mt-0.5">
              参考資料・出典は記事末尾にまとめて載ります。制度名・申請先・相談窓口など説明に必要な名称でなければ、本文では読者向けの説明に言い換えてください。
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {sourceNameMentions.map((mention) => (
                <li key={mention.name}>
                  <span className="font-semibold">{mention.name}</span>: {mention.snippet}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <Textarea
          id="draft-body-html"
          aria-describedby="draft-body-html-note"
          data-testid="draft-body-html-textarea"
          value={draft.editedBodyHtml}
          onChange={(event) => updateDraft("editedBodyHtml", event.target.value)}
          className="min-h-[520px] font-mono text-xs"
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="タグ">
          <Input
            data-testid="draft-tags-input"
            value={joinCsv(draft.tags)}
            onChange={(event) => updateDraft("tags", splitCsv(event.target.value))}
          />
        </Field>
        <Field label="カテゴリ">
          <Input
            data-testid="draft-categories-input"
            value={joinCsv(draft.categories)}
            onChange={(event) => updateDraft("categories", splitCsv(event.target.value))}
          />
        </Field>
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-medium text-slate-700">{draft.aiResult.content_policy_version === 2 || draft.inputPayload.supplementalFaqMode ? "末尾の補足FAQ" : "FAQ"}{draft.inputPayload.supplementalFaqMode === "none" ? "（なし）" : ""}</div>
          <Button
            data-testid="draft-faq-add-button"
            disabled={draft.inputPayload.supplementalFaqMode === "none"}
            type="button"
            variant="secondary"
            size="sm"
            onClick={addFaq}
          >
            <Plus />
            FAQを追加
          </Button>
        </div>
        {draft.faqItems.map((faq, index) => (
          <div key={`${faq.question}-${index}`} className="grid grid-cols-[1fr_1fr_auto] gap-3">
            <Input
              data-testid={`draft-faq-question-${index}`}
              aria-label={`FAQ ${index + 1} question`}
              value={faq.question}
              onChange={(event) => updateFaq(index, "question", event.target.value)}
            />
            <Input
              data-testid={`draft-faq-answer-${index}`}
              aria-label={`FAQ ${index + 1} answer`}
              value={faq.answer}
              onChange={(event) => updateFaq(index, "answer", event.target.value)}
            />
            <Button
              data-testid={`draft-faq-remove-${index}`}
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => removeFaq(index)}
              aria-label={`FAQ ${index + 1}を削除`}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        {draft.inputPayload.supplementalFaqMode !== "none" ? (
          <p className="text-xs leading-5 text-slate-500">
            記事では本文の後ろに「{FAQ_SECTION_HEADING}」として、質問は見出し（h3）、回答は段落で載ります。
          </p>
        ) : null}
      </div>
      <div data-testid="draft-sources-section" tabIndex={-1} className="space-y-3">
        <div>
          <div className="text-sm font-medium text-slate-700">{SOURCE_SECTION_HEADING}</div>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            記事の最後に「機関名「資料名」」と（{SOURCE_LINK_LABEL}）のリンクで載ります。競合情報として登録した記事は載りません。
          </p>
        </div>
        {sourceList.length === 0 ? (
          <p data-testid="draft-sources-empty" className="text-xs text-slate-500">
            記事末尾に載せる出典はありません。
          </p>
        ) : (
          sourceList.map((source, index) => {
            const label = editableSourceLabel(draft, source);
            return (
              <div
                key={source.url}
                data-testid={`draft-source-${index}`}
                className="space-y-2 rounded-md border border-slate-200 p-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  <Field label="機関名">
                    <Input
                      data-testid={`draft-source-publisher-${index}`}
                      aria-label={`出典${index + 1}の機関名`}
                      placeholder="例: 中小企業庁"
                      value={label.publisher}
                      onChange={(event) => updateSourceLabel(source, { publisher: event.target.value })}
                    />
                  </Field>
                  <Field label="資料名">
                    <Input
                      data-testid={`draft-source-title-${index}`}
                      aria-label={`出典${index + 1}の資料名`}
                      placeholder="例: 経営改善計画策定支援"
                      value={label.title}
                      onChange={(event) => updateSourceLabel(source, { title: event.target.value })}
                    />
                  </Field>
                </div>
                <div className="text-xs text-slate-600">
                  記事での表示: <span data-testid={`draft-source-preview-${index}`}>{formatSourceLabel(source)}</span>（{SOURCE_LINK_LABEL}）
                </div>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block break-all text-xs text-sky-700 underline"
                >
                  {source.url}
                </a>
                {source.usageNotes ? (
                  <p className="text-xs text-slate-500">用途メモ（記事には載りません）: {source.usageNotes}</p>
                ) : null}
                {source.linkedInBody ? (
                  <p className="text-xs text-amber-700">本文内にこのURLのリンクがあるため、末尾の一覧には載りません。</p>
                ) : null}
              </div>
            );
          })
        )}
      </div>
      <div data-testid="draft-images-section" tabIndex={-1} className="grid grid-cols-3 gap-4">
        {draft.images.map((image) => (
          <div key={image.id} className="rounded-md border border-slate-200 p-3">
            <PreviewImage src={image.url} alt={image.altText} className="h-36 w-full" />
            <div className="mt-2 flex items-center justify-between">
              <Badge>{image.slot}</Badge>
              {image.source === "generated" ? (
                <Button
                  data-testid={`image-regenerate-single-${image.slot}`}
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => regenerateImage(image)}
                >
                  <RefreshCcw />
                  再作成
                </Button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function InfoPanel({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function PreviewImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden rounded-md bg-slate-100", className)}>
      <Image src={src} alt={alt} fill className="object-cover" sizes="320px" unoptimized />
    </div>
  );
}

function StepIcon({ status }: { status: GenerationStep["status"] }) {
  if (status === "done") return <CheckCircle2 className="size-4 text-emerald-600" />;
  if (status === "running") return <Loader2 className="size-4 animate-spin text-sky-600" />;
  if (status === "error") return <AlertCircle className="size-4 text-rose-600" />;
  return <span className="size-4 rounded-full border border-slate-300" />;
}

function stepStatusLabel(status: GenerationStep["status"]) {
  if (status === "done") return "完了";
  if (status === "running") return "処理中";
  if (status === "error") return "失敗";
  return "待機中";
}

function statusLabel(status: ArticleDraft["status"]) {
  const labels: Record<ArticleDraft["status"], string> = {
    draft: "下書き",
    approved: "承認済み",
    posted: "投稿済み",
    failed: "失敗",
  };
  return labels[status];
}

function generationJobStatusLabel(status: GenerationJob["status"]) {
  const labels: Record<GenerationJob["status"], string> = {
    queued: "待機中",
    running: "生成中",
    completed: "完了",
    failed: "失敗",
    canceled: "停止",
  };
  return labels[status];
}

function readRememberedWordpressPostType(siteUrl: string) {
  try {
    return window.localStorage.getItem(`${wordpressPostTypeStoragePrefix}${siteUrl}`) ?? "";
  } catch {
    return "";
  }
}

function rememberWordpressPostType(siteUrl: string, slug: string) {
  try {
    window.localStorage.setItem(`${wordpressPostTypeStoragePrefix}${siteUrl}`, slug);
  } catch {
    // Without storage the editor simply chooses again next time.
  }
}

// A post sent from the bottom of the screen would add its result out of sight. "nearest" scrolls
// only as far as needed and leaves a result that is already visible where it is.
function bringWordpressPostResultIntoView(element: HTMLElement | null) {
  element?.scrollIntoView({ block: "nearest" });
}

// Two post types can share a label; the key tells them apart.
function wordpressPostTypeLabel(postType: WordpressPostType, all: WordpressPostType[]) {
  return all.filter((other) => other.name === postType.name).length > 1
    ? `${postType.name}（${postType.slug}）`
    : postType.name;
}

function wordpressStatusLabel(status?: "draft" | "publish") {
  if (status === "draft") return "下書き投稿";
  if (status === "publish") return "公開済み";
  return "未投稿";
}

function formatDateTime(value: string) {
  return formatJaDateTime(value);
}

function buildImageRegenerationPrompt(
  basePrompt: string,
  instruction: string,
  article: Pick<ArticleGenerationResult, "article_summary" | "headings" | "key_takeaways">,
  audienceType: AudienceType = "auto",
) {
  const audienceDirection =
    audienceType === "btoc"
      ? "Audience direction: use an approachable consumer-facing Japanese editorial style. Ignore corporate whitepaper styling in the base prompt when it conflicts with the reader and topic."
      : audienceType === "btob"
        ? "Audience direction: use a restrained business editorial style that supports decision-making without defaulting to generic SaaS imagery."
        : "Audience direction: infer the visual language from the article topic, intended reader, and requested tone instead of assuming BtoB or BtoC.";

  return [
    basePrompt,
    "",
    `Article summary anchor: ${truncatePromptLine(article.article_summary, 220)}`,
    `Key takeaways to preserve: ${article.key_takeaways.slice(0, 3).map((item) => truncatePromptLine(item, 80)).join(" / ")}`,
    `Relevant headings: ${article.headings.slice(0, 4).map((heading) => truncatePromptLine(heading.text, 80)).join(" / ")}`,
    audienceDirection,
    "",
    instruction ? "Regeneration direction from the user:" : "Regeneration direction from the user: improve the image quality while preserving the article intent.",
    instruction || "Make it more polished, premium, coherent, and suitable for the Japanese article and its intended audience.",
    "",
    "Quality bar: premium Japanese editorial visual appropriate for the article audience and requested tone, crisp layout, coherent perspective, refined lighting, and generous whitespace.",
    "Keep the regenerated image article-specific: show the concrete workflow, decision points, evidence/source checks, or comparison axes implied by the article anchors.",
    "Avoid readable text, random letters, logos, watermarks, fake UI screenshots, cluttered charts, distorted hands, unnecessary people, clip-art, cheap stock-photo look, and dark blurry AI-art backgrounds.",
  ].join("\n");
}

function renderArticleHtml(draft: ArticleDraft) {
  return buildDraftArticleHtml(draft);
}

function hydrateDraftFromGenerationJob(job: GenerationJob) {
  if (!job.draft) {
    return null;
  }

  if (!job.wordpressPostUrl && !job.wordpressPostStatus) {
    return job.draft;
  }

  return {
    ...job.draft,
    status: "posted" as const,
    wordpressPostUrl: job.wordpressPostUrl || job.draft.wordpressPostUrl,
  };
}

function collectDraftReferenceTexts(draft: ArticleDraft) {
  return Array.from(
    new Set([
      ...draft.fetchedReferences
        .filter((item) => item.evidenceUsable !== false)
        .map((item) => item.text ?? ""),
      ...draft.inputPayload.references.map((item) => item.text ?? ""),
      ...(draft.inputPayload.referenceFiles ?? []).map((item) => item.text ?? ""),
    ]),
  ).filter((text) => text.trim());
}

/** Publisher and title as the editor should see them in the 参考資料・出典 inputs. */
function editableSourceLabel(draft: ArticleDraft, source: DraftSourceListItem) {
  const declared =
    source.origin === "declared" && source.declaredIndex !== null
      ? draft.aiResult.sources[source.declaredIndex]
      : undefined;
  // Show what the editor typed, spaces included; guessed labels are shown as guessed.
  if (declared && typeof declared.publisher === "string") {
    return { publisher: declared.publisher, title: declared.title };
  }
  return { publisher: source.publisher, title: source.title };
}

function collectDraftCompetitorTexts(draft: ArticleDraft) {
  return Array.from(
    new Set([
      ...draft.fetchedCompetitors
        .filter((item) => item.evidenceUsable !== false)
        .map((item) => item.text ?? ""),
      ...draft.inputPayload.competitors.map((item) => item.text ?? ""),
      ...(draft.inputPayload.competitorFiles ?? []).map((item) => item.text ?? ""),
      ...(draft.competitorResearch ? collectCompetitorResearchTexts(draft.competitorResearch) : []),
    ]),
  ).filter((text) => text.trim());
}

function collectCompetitorResearchTexts(research: NonNullable<ArticleDraft["competitorResearch"]>) {
  return [
    research.summary,
    ...research.insights.flatMap((insight) => [
      insight.title,
      ...insight.majorPoints,
      ...insight.differentiationPoints,
      ...insight.recommendations,
    ]),
  ];
}

function buildQualityRegenerationInstruction(evaluation: ArticleQualityEvaluation) {
  const improvements = evaluation.checks
    .filter((check) => !check.passed)
    .map((check) => {
      const action = qualityRegenerationAction(check.id);
      return `- ${check.label}: ${check.detail}${
        action ? `\n  修正方針: ${action}` : ""
      }`;
    });

  return [
    "編集品質チェックの結果を踏まえて、記事全体を再作成してください。",
    "一般論やAIっぽい定型表現を減らし、一次情報・参照情報・競合情報にもとづく具体例、判断基準、注意点、失敗パターン、差別化ポイントを増やしてください。",
    "見出しは機械的なキーワード列ではなく、人間の編集者が企画したような読み進めたくなる表現にしてください。",
    "根拠が弱い内容は断定せず、確認が必要な点や条件が読者に分かるようにしてください。参照元の機関名や資料名は本文に書かず、記事末尾の参考資料・出典に任せてください。",
    improvements.length > 0
      ? `改善が必要な項目:\n${improvements.join("\n")}`
      : "現在の品質は高めですが、さらに現場感、具体性、独自の視点を強めてください。",
    evaluation.publicationReadiness?.issues.length
      ? `公開前に解消すべき問題:\n${evaluation.publicationReadiness.issues
          .map((issue) => `- ${issue.label}: ${issue.detail}`)
          .join("\n")}`
      : "公開前の機械チェックでは阻害要因は見つかっていません。",
  ].join("\n\n");
}

function combineQualityEvaluations(
  titleEvaluation: ArticleQualityEvaluation,
  bodyEvaluation: ArticleQualityEvaluation,
  faqEvaluation: ArticleQualityEvaluation,
  metaDescriptionEvaluation: ArticleQualityEvaluation,
  imageAltEvaluation: ArticleQualityEvaluation,
): ArticleQualityEvaluation {
  return {
    score: Math.min(
      titleEvaluation.score,
      bodyEvaluation.score,
      faqEvaluation.score,
      metaDescriptionEvaluation.score,
      imageAltEvaluation.score,
    ),
    checks: [
      ...titleEvaluation.checks,
      ...bodyEvaluation.checks,
      ...faqEvaluation.checks,
      ...metaDescriptionEvaluation.checks,
      ...imageAltEvaluation.checks,
    ],
    strengths: uniqueStrings([
      ...titleEvaluation.strengths,
      ...bodyEvaluation.strengths,
      ...faqEvaluation.strengths,
      ...metaDescriptionEvaluation.strengths,
      ...imageAltEvaluation.strengths,
    ]),
    improvements: uniqueStrings([
      ...titleEvaluation.improvements,
      ...bodyEvaluation.improvements,
      ...faqEvaluation.improvements,
      ...metaDescriptionEvaluation.improvements,
      ...imageAltEvaluation.improvements,
    ]),
    publicationReadiness: bodyEvaluation.publicationReadiness,
  };
}

function draftEditorTargetTestId(checkId: string) {
  if (checkId.startsWith("title-")) {
    return "draft-title-input";
  }

  if (checkId.startsWith("meta-description-")) {
    return "draft-meta-textarea";
  }

  if (checkId.startsWith("image-alt-")) {
    return "draft-images-section";
  }

  if (checkId === "faq-count") {
    return "draft-faq-add-button";
  }

  if (checkId === "faq-answer-specificity") {
    return "draft-faq-answer-0";
  }

  if (checkId.startsWith("faq-")) {
    return "draft-faq-question-0";
  }

  if (checkId === "source-url-presence") {
    return "draft-sources-section";
  }

  return "draft-body-html-textarea";
}

function uniqueStrings(items: string[]) {
  return Array.from(new Set(items.filter((item) => item.trim())));
}

async function copyTextToClipboard(value: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // Fall back for browsers that block Clipboard API outside a granted context.
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  document.body.appendChild(textarea);
  let copied = false;
  try {
    textarea.select();
    copied = document.execCommand("copy");
  } finally {
    textarea.remove();
  }

  if (!copied) {
    throw new Error("Clipboard copy failed.");
  }
}

function copyManualRecoveryText(label: string) {
  if (label === "タイトル") {
    return "タイトル欄から手動でコピーしてください。";
  }

  if (label === "メタ") {
    return "メタディスクリプション欄から手動でコピーしてください。";
  }

  if (label === "本文HTML") {
    return "本文HTML欄から手動でコピーしてください。";
  }

  if (label === "記事全体のHTML") {
    return "プレビュータブの「HTML出力」でファイルに書き出してください。";
  }

  if (label === "入稿セット") {
    return "タイトル、メタ、本文HTML、タグ、カテゴリを各編集欄から手動でコピーしてください。";
  }

  return "該当する編集欄から手動でコピーしてください。";
}

function downloadArticleHtml(draft: ArticleDraft) {
  const html = buildExportArticleHtml(draft);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${safeDownloadName(draft.editedSlug || draft.editedTitle || "aio-article")}.html`;
  try {
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function buildExportArticleHtml(draft: ArticleDraft) {
  return [
    "<!doctype html>",
    '<html lang="ja">',
    "<head>",
    '<meta charset="utf-8" />',
    `<title>${escapeHtml(draft.editedTitle)}</title>`,
    draft.editedMetaDescription
      ? `<meta name="description" content="${escapeHtml(draft.editedMetaDescription)}" />`
      : "",
    "</head>",
    "<body>",
    "<article>",
    `<h1>${escapeHtml(draft.editedTitle)}</h1>`,
    renderArticleHtml(draft),
    "</article>",
    "</body>",
    "</html>",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildEditorialHandoffText(draft: ArticleDraft) {
  return [
    `タイトル: ${draft.editedTitle}`,
    `スラッグ: ${draft.editedSlug}`,
    `メタディスクリプション: ${draft.editedMetaDescription}`,
    `タグ: ${joinCsv(draft.tags) || "未設定"}`,
    `カテゴリ: ${joinCsv(draft.categories) || "未設定"}`,
    "",
    "本文HTML:",
    renderArticleHtml(draft),
  ].join("\n");
}

function validateDraftForSubmission(draft: ArticleDraft) {
  const missingFields = [
    draft.editedTitle.trim() ? "" : "タイトル",
    draft.editedSlug.trim() ? "" : "スラッグ",
    stripHtmlText(draft.editedBodyHtml).trim() ? "" : "本文HTML",
  ].filter(Boolean);

  if (missingFields.length === 0) {
    return "";
  }

  return `${missingFields.join("、")}を入力してください。保存・承認・WordPress投稿の前に編集内容を確認してください。`;
}

function stripHtmlText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
}

function safeDownloadName(value: string) {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "aio-article"
  );
}

function prepareDraftForSave(draft: ArticleDraft): ArticleDraft {
  return {
    ...draft,
    inputPayload: {
      ...draft.inputPayload,
      author: sanitizeAuthorPayload(draft.inputPayload.author),
      visualTone: sanitizeVisualTonePayload(draft.inputPayload.visualTone),
    },
    author: sanitizeAuthorPayload(draft.author),
    editedBodyHtml: stripInlineDataUrls(draft.editedBodyHtml),
    aiResult: {
      ...draft.aiResult,
      body_html: stripInlineDataUrls(draft.aiResult.body_html),
    },
    images: draft.images.map((image) =>
      isDataUrl(image.url)
        ? {
            ...image,
            url: "",
            path: image.path ?? "data-url-omitted",
          }
        : image,
    ),
  };
}

function sanitizeAuthorPayload(author: AuthorInput): AuthorInput {
  return {
    ...author,
    imageUrl: author.imageUrl && isDataUrl(author.imageUrl) ? "" : author.imageUrl,
  };
}

function sanitizeVisualTonePayload(visualTone: VisualToneInput): VisualToneInput {
  if (visualTone.uploadedImageUrl && isDataUrl(visualTone.uploadedImageUrl)) {
    return {
      ...visualTone,
      uploadedImageUrl: "",
      uploadedImagePath: visualTone.uploadedImagePath ?? "data-url-omitted",
    };
  }

  return visualTone;
}

function stripInlineDataUrls(html: string) {
  return html.replace(/src=(["'])data:[^"']+\1/g, 'src=""');
}

function isDataUrl(value?: string) {
  return Boolean(value?.startsWith("data:"));
}

function validateWordpressForm(form: {
  siteUrl: string;
  username: string;
  applicationPassword: string;
  status: "draft" | "publish";
}) {
  if (!form.siteUrl.trim()) {
    return "WordPressサイトURLを入力してください。";
  }

  try {
    new URL(form.siteUrl.trim());
  } catch {
    return "WordPressサイトURLを正しいURL形式で入力してください。";
  }

  if (!form.username.trim()) {
    return "WordPressユーザー名を入力してください。";
  }

  if (!form.applicationPassword.trim()) {
    return "Application Passwordを入力してください。WordPressの通常ログインパスワードではなく、ユーザープロフィールで発行したApplication Passwordを使用してください。";
  }

  return "";
}

// The next step after the 投稿先 list failed. For a refusal (401/403) the server's detail already says
// what to fix. After a wrong password, saving the connection again reloads the list by itself.
function wordpressPostTypesNextStep(error: unknown) {
  const status = error instanceof ApiHttpError ? error.status : undefined;
  if (status === 401) return "";
  if (status === 403) return "原因を解消したら「再読み込み」を押してください。";
  return "「再読み込み」を押すか、WordPressのユーザー権限とREST APIの設定を確認してください。";
}

function normalizeWordpressConnectionError(message: string) {
  if (
    message.includes("applicationPassword") ||
    message.includes("Too small") ||
    message.includes("expected string to have >=1 characters") ||
    message.includes("Application Password")
  ) {
    return "Application Passwordを入力してください。WordPressの通常ログインパスワードではなく、ユーザープロフィールで発行したApplication Passwordを使用してください。";
  }

  if (message.includes("siteUrl") || message.includes("Invalid url")) {
    return "WordPressサイトURLを正しいURL形式で入力してください。";
  }

  if (message.includes("username")) {
    return "WordPressユーザー名を入力してください。";
  }

  return message || "WordPress接続情報を確認してください。";
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

type ApiRequestOptions = { timeoutMs?: number };

/**
 * The request may already have reached the server, but no response confirmed whether it was
 * applied: the connection dropped, the client timed out, or a platform gateway answered instead
 * of the application. Callers must not report such an outcome as a success or a failure.
 */
class ApiOutcomeUnknownError extends Error {
  constructor(reason: "timeout" | "network" | "incomplete") {
    super(
      reason === "timeout"
        ? "サーバーから応答がありませんでした"
        : reason === "incomplete"
          ? "サーバーの応答が途中で途切れました"
          : "通信が切断されました",
    );
    this.name = "ApiOutcomeUnknownError";
  }
}

/** The application answered with an error; `status` tells "not found" apart from a failed read. */
class ApiHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiHttpError";
  }
}

/**
 * A job status read that says nothing about the job itself: the request was lost, or the server
 * failed to read the job (5xx) or the session. Only "not found" (404) shows the job is gone.
 */
function isUnresolvedJobStatusError(error: unknown) {
  return error instanceof ApiOutcomeUnknownError || (error instanceof ApiHttpError && error.status !== 404);
}

async function apiPost<T>(url: string, body: unknown, options: ApiRequestOptions = {}): Promise<T> {
  return requestApi<T>(
    url,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    options,
  );
}

async function apiGet<T>(url: string, options: ApiRequestOptions = {}): Promise<T> {
  return requestApi<T>(url, { method: "GET" }, options);
}

async function requestApi<T>(url: string, init: RequestInit, { timeoutMs }: ApiRequestOptions): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = timeoutMs
    ? window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs)
    : undefined;
  try {
    let response: Response;
    try {
      response = await fetch(url, { ...init, signal: controller.signal });
    } catch {
      throw new ApiOutcomeUnknownError(timedOut ? "timeout" : "network");
    }
    let json: ApiResult<T>;
    try {
      json = (await response.json()) as ApiResult<T>;
    } catch {
      if (timedOut) throw new ApiOutcomeUnknownError("timeout");
      // A success status whose body did not arrive intact cannot confirm the outcome either.
      if (response.ok) throw new ApiOutcomeUnknownError("incomplete");
      json = {} as ApiResult<T>;
    }
    if (response.status === 413) {
      throw new ApiHttpError(
        "送信データが大きすぎます。生成画像やアップロード画像の保存先を確認してください。",
        413,
      );
    }
    // Application errors always carry ok:false; a bare 502-504 comes from the platform, which
    // may have cut off a request that the application had already committed.
    if (!response.ok && json.ok === undefined && [502, 503, 504].includes(response.status)) {
      throw new ApiOutcomeUnknownError("incomplete");
    }
    if (!response.ok || json.ok === false) {
      throw new ApiHttpError(
        [json.error, json.detail].filter(Boolean).join(" / ") || response.statusText,
        response.status,
      );
    }
    return json as T;
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function imageGenerationEstimate(count: ImageCount, mode: VisualToneInput["mode"]) {
  if (count === 0) {
    return "生成目安：画像生成なし";
  }

  if (mode === "upload") {
    return "生成目安：1分未満（アップロード画像を反映）";
  }

  const minutes: Record<ImageCount, string> = {
    0: "画像生成なし",
    1: "約1〜2分",
    2: "約2〜4分",
    3: "約3〜5分",
  };
  return `生成目安：${minutes[count]}`;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024).toLocaleString("ja-JP")}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

async function extractAttachment(file: File) {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`添付ファイルは1件${MAX_UPLOAD_LABEL}以内にしてください。`);
  }
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetch("/api/extract-file-content", { method: "POST", body: formData });
  const json = (await response.json().catch(() => ({}))) as ApiResult<{
    attachment: AttachedFileInput;
  }>;
  if (!response.ok || json.ok === false) {
    throw new Error([json.error, json.detail].filter(Boolean).join(" / ") || response.statusText);
  }
  return json;
}

async function uploadImage(file: File, folder: string) {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`画像は${MAX_UPLOAD_LABEL}以下にしてください。`);
  }
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", folder);
  const response = await fetch("/api/upload-image", { method: "POST", body: formData });
  const json = (await response.json().catch(() => ({}))) as ApiResult<{
    url: string;
    path: string;
    filename: string;
  }>;
  if (!response.ok || json.ok === false) {
    throw new Error([json.error, json.detail].filter(Boolean).join(" / ") || response.statusText);
  }
  return json;
}

function readError(error: unknown) {
  const message = normalizeErrorMessage(
    error instanceof Error ? error.message : "処理に失敗しました。",
  );
  return message.length > 420 ? `${message.slice(0, 420)}...` : message;
}

function mergeAttachmentRetries(
  current: AttachedFileInput[],
  incoming: AttachedFileInput[],
) {
  const merged = [...current];

  for (const file of incoming) {
    const retryIndex = merged.findIndex((existing) => isSameAttachmentFile(existing, file));
    if (retryIndex >= 0) {
      merged[retryIndex] = file;
    } else {
      merged.push(file);
    }
  }

  return merged;
}

function isSameAttachmentFile(first: AttachedFileInput, second: AttachedFileInput) {
  return first.name === second.name && first.size === second.size && first.type === second.type;
}

function normalizeErrorMessage(message: string) {
  return message
    .replaceAll("Failed to fetch", "通信エラー")
    .replaceAll(
      "unsupported Unicode escape sequence",
      "保存できない制御文字が含まれていたため、保存用に安全化してください",
    )
    .replaceAll(
      "Generation job not found.",
      "生成ジョブが見つかりません。古い生成状態をクリアし、もう一度「AIによる記事作成」を実行してください。",
    )
    .replaceAll("\\u0000 cannot be converted to text", "null文字は保存できません");
}

function formatFetchReason(reason?: string) {
  if (!reason) {
    return "";
  }

  return normalizeErrorMessage(reason)
    .replaceAll(
      "Page text was limited, so metadata and headings were used.",
      "本文量が少ないため、メタ情報・見出しを利用しました。",
    )
    .replaceAll("Could not extract enough page text.", "十分な本文を抽出できませんでした。")
    .replaceAll("Request timed out.", "通信がタイムアウトしました。");
}
