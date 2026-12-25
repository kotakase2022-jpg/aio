# AI_HANDOFF

## 0. Current Loop Phase
- Current owner: Claude Code
- Next owner: User / Codex. Remaining:
  - 2026-12-25 report (section 3i): ① the 要点 box, ② the space above FAQ and sources, and ③ the time limit (the article is saved even when images do not finish) are released (PR kotakase2022-jpg/aio#72, 12/25 13:18 JST, section 2). The reply to Aizawa is drafted for the owner; nothing has been sent.
  - 2026-12-16 report (section 3g): closed on 12/22 (PR #67 and the model switch released, reply sent).
  - Send Aizawa the evening reply. It is drafted outside this repository and has not been sent.
  - After the site side lifts its server's overseas REST restriction and exposes コラム to the REST API, retest 「投稿先」 and a draft post to コラム (section 3e).
  - Clean up own test records, with approval.
  - The production cheerio chain (3 css-what alerts) waits for a cheerio release on css-what 8.1.0 or later (section 6). The dev-only packages were updated by PR #66, merged on 12/17.
  - The session handoff of 2026-11-24 (`docs/session-handoff-2026-11-24.md`) is completed.
- Loop: 10
- Loop number inferred from: Loop 9 (Codex, 11/13) handed off to Claude Code; this is the first Claude record after it, for Aizawa's 11/16 re-verification items ② and ③.
- Phase: PR #50 (11/16) and PR #51 (11/17) released. Strict self-verification on 11/17 (section 3c): production write checks PASS on the current production; PR #53 (log sync beyond 100 jobs) released: `aio-store` v7 (14:29 JST) and the app `dpl_4vhEWVZSwNqnF3eeF3XKjPM4k55m` (16:03 JST), verified on production (section 2).
- 2026-11-24: Aizawa reported that the guide's 「投稿先」 (コラム) was missing in the tool. PR #58 adds the post-type choice, released 13:48 JST. PR #59 shows WordPress post failures under the post button (section 3d). PR #59 was squash-merged as `3d73e43` after the CodeRabbit re-review and released at 15:57 JST (`dpl_AkQuX4NMABeYSZSy24dFfoAb3BSp`, section 2).
- 2026-11-24 evening: Aizawa retested at 16:41–16:42 JST. Every REST call to the site got 403 from the site's server. The cause is inferred to be on the site side, in its server's overseas restriction of the REST API (section 3e). The site's settings were not seen, so this is not verified.
- 2026-11-24 20:12 JST: PR #61 released (`dpl_BgQns9d74GwbtDGfyRzF14eYeomX`, section 2). A 401 or 403 from WordPress now shows its usual cause and fix on the screen.
- 2026-12-14: Aizawa asked for fewer edits after generation: they copy the HTML into WordPress by hand and do not use the integration. Phase 1 (tables, 参考資料・出典, FAQ order and the writing rules) is implemented on the branch `claude/aizawa-dec14-paste-and-writing-rules` from `5a57432` (section 3f). It is PR kotakase2022-jpg/aio#63 (section 7), merged as `4d39881` and released on 12/15 (section 2).
- 2026-12-15: on the owner's instruction, the answers to the 12/14 request were posted as comments on Aizawa's request document, one per item and one with the questions for them (section 3f). The document lets us comment only.
- 2026-12-15: Aizawa answered, relayed by the owner in chat: the changes are fine, proceed as they are. So competitor articles stay out of 参考資料・出典, and each source keeps 参照ページ (they did not ask for the URL). On the Japanese quality, they will first check how much it improved after the release. If needed, they will consider a model change under the same conditions, or an AI pass after generation that fixes only unnatural expressions. The owner then asked for the release without a further approval.
- 2026-12-15 15:46 JST: PR #63 released (`dpl_CoBKoovqfFPb3uKmk4B4hqNbN9Dv`, section 2): table styles, the 参考資料・出典 block, the FAQ order and the writing rules for pasting into WordPress.
- 2026-12-15: dependency audit, a task separate from the customer work. PR kotakase2022-jpg/aio#66 (branch `claude/dec15-dependency-audit`) updates the dev-only packages within their ranges and leaves the production cheerio chain as it is (section 6). Merged as `c3591c0` on 12/17 at 00:14 JST, on the owner's decision. It needed no release of its own, because only dev-only packages change; the next release is built with it.
- 2026-12-16: Aizawa reported that the generated Japanese still reads unnaturally (section 3g). A local trial of gpt-6.3-astra with the current prompt wrote no 「〜とは〜を指します」 opening but scored 68 on every run, held down by the keyword checks. PR kotakase2022-jpg/aio#67 (branch `claude/dec16-natural-score`) changes those two checks and the prompt's verb examples.
- 2026-12-17 00:13 JST, the owner's decisions: merge PR #66; merge and release PR #67 after the CodeRabbit review; ask Aizawa before switching the production model to gpt-6.3-astra; draft a reply to Aizawa without sending it.
- 2026-12-22: Aizawa approved PR #67 and the switch to gpt-6.3-astra, relayed by the owner, who asked for the implementation and release. Aizawa also asked about the 【要点】 list at the end (section 3h): it was an AIO fallback added only when the body had no list. PR kotakase2022-jpg/aio#68 (branch `claude/dec22-key-takeaways`) makes it a form setting (default なし) that places the list right after the intro.
- 2026-12-22, released on the owner's request (section 2): PR #67 with the model switch to gpt-6.3-astra at 18:55 JST, then PR #68 at 21:08 JST. Production is `dpl_63QtUkMaPZm7bMyNRPUku4KbayQQ`. The owner sent Aizawa the reply that evening (answers about 【要点】, the new setting, the model switch).
- 2026-12-22 evening: a separate review of the two commits merged without a CodeRabbit review (`3e11c22`, `6553a7a`) found no regression and four edge cases in the author-block replacement and an opening check. PR kotakase2022-jpg/aio#70 fixes three of them (section 7); it was released at 22:23 JST. Production is `dpl_FNfsdFzZZrLh3n8pRcdkd2ZE9CSB`.
- 2026-12-25: Aizawa's check of articles made after the 12/22 release, relayed by the owner. Two requests (① ②), one question (③), and the Japanese needs no change for now (section 3i). The owner decided the same day that the fix for ③ goes into the same branch.
- 2026-12-25, released on the owner's request (section 2): PR kotakase2022-jpg/aio#72 at 13:18 JST. Production is `dpl_6ZuMXyjhxJDyPknpU7rk7wFUQfYR`.
- Last updated: 2026-12-25 13:25 JST (Claude Code, local Windows session, worktree `.claude/worktrees/dec25-takeaways-spacing-timeout`: `main` after PR #72)

## 1. Current Goal
Aizawa 11/16 re-verification: the four article structures were confirmed fine. Remaining items:
- ③ (priority) generation logs listed only the newest 20, so older unposted articles could not be reopened, edited, saved, or posted.
- ② after draft save the "処理中" indicator sometimes stayed (observed on comparison and FAQ structures).
Customer was told results/operation guidance around 2026-11-18〜19 (external estimate, not a measured plan).

## 2. Current Branch / Commit / PR
- PR kotakase2022-jpg/aio#50 (`claude/aizawa-nov16-logs-and-save-status`) merged to main as `ed81c15`; production deployment `dpl_3TyMQRKm6Z63o55mPRoysRvKnSKu` promoted by the user on the Windows workstation (11/16 20:42 JST build). Read-only smoke on the canonical URL PASS (logs pages 2 / listed 36 / unpostedCompleted 32 / complete true). Rollback = promote `dpl_9aoGSRfatAYc1MqScMyPTgPecVAU` (previous production).
- PR kotakase2022-jpg/aio#51 (`claude/aizawa-nov16-production-checks`) squash-merged as `efebb89` on 11/17 after the owner's decisions (section 7). Main CI PASS.
- App release 2026-11-17, by the user on the Windows workstation:
  - Staged `efebb89` as `dpl_4GpH2wKgF3rAmoYN8HSvt7h6LtVJ` (Ready; local tree clean). The stage is SSO-protected, so instead of the smoke: `vercel curl` showed the app's own 401 with its security headers.
  - Promoted, then the read-only smoke on the canonical URL PASS (logs pages 2 / listed 36 / unpostedCompleted 32 / complete true).
  - Rollback = promote `dpl_3TyMQRKm6Z63o55mPRoysRvKnSKu` (PR #50).
- `aio-store` Edge Function, Supabase project `npdyfhqugniuxfxpgngh` (dashboard name `esg-chat-data-analysis`): v5 → v6 at 2026-11-17 13:10 JST. Deployed from this cloud session (owner approved) with Supabase CLI 3.2.0 `functions deploy --use-api --no-verify-jwt --yes` and an access token the owner saved as a network secret on the personal environment `aio`.
  - Before: v5 source matched `ed81c15` except one trailing blank line.
  - After: v6 = `efebb89` (contains `list_job_page`), ACTIVE, `verify_jwt` false. OPTIONS 200; an invalid gateway token gets the function's own 401 (so it boots and reads its token table).
  - Confirmed on 11/17 (section 3c): the app reads the list through `list_job_page` on the gateway path.
  - Rollback = redeploy the v5 source (`git show ed81c15:supabase/functions/aio-store/index.ts`; a downloaded copy is in the ignored `.verification-files/aio-store-backup-v5/`).
- PR kotakase2022-jpg/aio#53 (`claude/aizawa-nov17-log-sync-by-draft`) squash-merged as `028e84b` on 11/17. CI PASS; CodeRabbit: no actionable comments.
- `aio-store` v6 → v7 at 2026-11-17 14:29 JST, from this cloud session with the same command (adds `get_job_by_draft` only).
  - Before: v6 source matched `efebb89` (copy in the ignored `.verification-files/aio-store-backup-v6/`).
  - After: v7 = `028e84b`, ACTIVE, `verify_jwt` false, OPTIONS 200, invalid token → the function's own 401. The current app (`efebb89`) does not call the new action; the read-only smoke after the deploy PASS.
  - Rollback = redeploy the v6 source (`efebb89`).
- App release of `b28d093` (= `028e84b` plus docs), 2026-11-17 16:03 JST, from this cloud session: production `dpl_4vhEWVZSwNqnF3eeF3XKjPM4k55m` (canonical alias confirmed).
  - The first three Vercel tokens belonged to another account, which is not authorized for scope `sl2026`. The owner then saved a token of `kotakase2022-jpg` scoped to `sl2026` (network secret on environment `aio`).
  - That token cannot read the user (`/v2/user` 404), so the Vercel CLI stopped at start. The same steps were therefore run through the REST API:
    - 204 files: tracked files minus `.vercelignore` and the CLI defaults, identical to the file list of the previous CLI deployment `efebb89`.
    - `POST /v13/deployments` with `target: production`, `autoAssignCustomDomains: false` (= `--prod --skip-domain`) and git metadata. Result READY / STAGED; the build log shows Compiled successfully, 19 pages, all API routes.
    - `vercel curl` on the SSO-protected stage was not possible without the CLI. Instead: promote, then check the canonical URL at once with the rollback ready (recorded as the releaser's decision).
    - `POST /v10/projects/{id}/promote/{deployment}`, after which the production target and the canonical alias point to the new deployment.
  - After the release, all PASS:
    - 16:03 read-only smoke (2 pages / 37 / 33 unposted completed / complete).
    - 16:04 older-draft check. Page-2 customer job `6a79a954-a334-435f-bc08-02fda9844956` was opened read-only and matched. The own 11/17 article (job `f9f6177c-…`) was saved unchanged: no warning, revision advanced, log synced.
    - `aio-store` stats 16:03–16:04: 4 + 25 requests, all 2xx, 0 client and 0 server errors, so `get_job_by_draft` served the sync.
  - More than 100 jobs has not yet happened on production (37); that state is covered by the integration and E2E tests.
  - Rollback = promote `dpl_4GpH2wKgF3rAmoYN8HSvt7h6LtVJ` (`efebb89`). `aio-store` v7 can stay (compatible with both).
- PR kotakase2022-jpg/aio#58 (投稿先) squash-merged as `d41bd1f`, released 2026-11-24 13:48 JST as `dpl_DXXsKdhtS74DFyfaLftBeLuhuNQN` from the cloud session (rollback `dpl_7p9Gv5UwUaHaiywBZXtkZeqCDyh8`). Details: `docs/aizawa-nov24-wordpress-destination.md` §検証.
- PR kotakase2022-jpg/aio#59 squash-merged as `3d73e43` at 15:54 JST (tree identical to the PR head `9398baa`, CI PASS). App release 2026-11-24 15:57 JST from a local Windows session: production `dpl_AkQuX4NMABeYSZSy24dFfoAb3BSp`.
  - Method: the same flow as PR #58 (production build without domains, checks, then promote), authenticated by the workstation's signed-in Vercel CLI.
    - REST calls go through `vercel api`; no token value was handled.
    - Upload: `vercel deploy --prod --skip-domain` from a clean worktree at `3d73e43` with the project link copied in. It ran without `--yes` in non-interactive mode, so a missing link would fail instead of creating a project.
  - 209 files. Against the previous production (208): 1 added (`docs/session-handoff-2026-11-24.md`), 6 changed, 0 removed. After staging, the deployment's sources matched the local list exactly.
  - Build READY / STAGED: Compiled successfully, 20 static pages, all 17 API routes including `/api/wordpress/post-types`, no error lines. Before the promote, the canonical domain still pointed to `dpl_DXXsKdhtS74DFyfaLftBeLuhuNQN`.
  - Promote (`POST /v10/projects/{id}/promote/{deployment}`, 201) at 15:57:35 JST. Afterwards the canonical alias and the project's production target both point to the new deployment.
  - Sign-in-free checks at 15:57 JST: the login page is 200 with the form; unauthenticated logs, post-types and post all get 401; the old default code gets 401.
  - Not checked: the screens after login (the session has no access code).
  - Rollback = promote `dpl_DXXsKdhtS74DFyfaLftBeLuhuNQN` (PR #58), then check that `alias` points to it.
- PR kotakase2022-jpg/aio#61 (401/403 hints, section 3e) squash-merged as `b5d2fcc` at 20:10 JST. Its tree is identical to the reviewed PR head `1ead2cd`; CI PASS; CodeRabbit had no actionable comments on `1ead2cd`.
  - Released 2026-11-24 at 20:12 JST from the local Windows session, after the owner's approval in chat. Production is now `dpl_BgQns9d74GwbtDGfyRzF14eYeomX`.
  - Method: the same as PR #59. Upload with `vercel deploy --prod --skip-domain` from a clean worktree at `b5d2fcc` (no `--yes`); the REST calls go through `vercel api`, so no token value was handled.
  - 210 files. Against the previous production (209): 1 added (`src/lib/wordpress-rejection-hints.ts`), 9 changed, 0 removed. After staging, the deployment's sources matched the local list exactly.
  - Build READY / STAGED: Compiled successfully, all 17 API routes including `/api/wordpress/post-types`, no error lines. Before the promote, the canonical domain still pointed to `dpl_AkQuX4NMABeYSZSy24dFfoAb3BSp`.
  - Promote: 201 at 20:12:27 JST. Afterwards the canonical alias and the project's production target both point to the new deployment.
  - Sign-in-free checks at 20:12 JST: the login page is 200 with the form; unauthenticated logs, post-types and post all get 401; the old default code gets 401.
  - Not checked: the screens after login (the session has no access code), and a real 401/403 from a site (the hints are covered by the integration and E2E tests).
  - Rollback = promote `dpl_AkQuX4NMABeYSZSy24dFfoAb3BSp` (PR #59), then check that `alias` points to it.
- PR kotakase2022-jpg/aio#63 (12/14 Phase 1, section 3f) squash-merged as `4d39881` at 15:44 JST on 2026-12-15. Its tree is identical to the PR head `42524d4`; CI PASS on `42524d4`. CodeRabbit reviewed up to `7e5fcb1`, and every finding was fixed. It did not review the last two commits (`44ea0dd`, `42524d4`): the owner asked to release without waiting for its hourly limit (section 7).
  - Released 2026-12-15 at 15:46 JST from the local Windows session. The owner had asked for the release without a further approval. Production is now `dpl_CoBKoovqfFPb3uKmk4B4hqNbN9Dv`.
  - Method: the same as PR #61. Upload with `vercel deploy --prod --skip-domain` from a clean detached worktree at `4d39881` (no `--yes`); the REST calls go through `vercel api`, so no token value was handled.
  - 214 files. Against the previous production (210): 4 added (`src/lib/article-sources.ts`, `src/lib/article-table-style.ts` and their unit tests), 15 changed, 0 removed: the same set as `git diff b5d2fcc 4d39881`. After the build, the deployment's sources matched the local list exactly.
  - Build READY: Compiled successfully, 20 static pages, all 17 API routes, no error lines. Before the promote, the canonical domain still pointed to `dpl_BgQns9d74GwbtDGfyRzF14eYeomX`.
  - Promote: 201 at 15:46:31 JST. Afterwards the canonical alias and the project's production target both point to the new deployment.
  - Sign-in-free checks at 15:46 JST: the login page is 200 with the form; the app without a session redirects (307) to /demo-login; unauthenticated logs, save-draft, approve-draft, generate-article, post-types and post all get 401. The old default code was not sent: this session sends no access code to production.
  - Not checked: the screens after login (the session has no access code), a paid generation, and a paste into a real WordPress editor.
  - Rollback = promote `dpl_BgQns9d74GwbtDGfyRzF14eYeomX` (PR #61), then check that `alias` points to it.
- PR kotakase2022-jpg/aio#67 (12/16 report, section 3g) squash-merged as `1f8bfa0` at 18:51 JST on 2026-12-22, and released with the model switch at 18:55 JST. Aizawa approved both on 12/22; the owner asked for the implementation and release in chat (section 3h).
  - Model: the Production env var `OPENAI_TEXT_MODEL` was set to `gpt-6.3-astra` at 18:53 JST with `PATCH /v9/projects/{id}/env/{id}` (type `sensitive`, Production only; Preview unchanged). Its old value cannot be read (sensitive). The owner's 12/16 message ("5.5から6.3に変える") and the 12/16 trial both took production to be gpt-5.5, so the value to revert to is `gpt-5.5`.
  - Method: the same as PR #63. Upload with `vercel deploy --prod --skip-domain` from a clean detached worktree at `1f8bfa0` (no `--yes`); the REST calls go through `vercel api`, so no token value was handled. Production is now `dpl_2BgY4tF2o6UQ4CYx9CKNSSj8RV8h`.
  - 214 files, the same as `git ls-files` after `.vercelignore` except `.gitignore`, which the CLI does not upload (as in the PR #63 release). Build READY: Compiled successfully, 20 static pages, 17 API routes, no error lines. Before the promote, the production target was still `dpl_CoBKoovqfFPb3uKmk4B4hqNbN9Dv`.
  - Promote: 201 at 18:55:11 JST. Afterwards the production target is the new deployment, and `aio-article-generator.vercel.app` is among its aliases.
  - Sign-in-free checks at 18:56 JST: `/` redirects (307) to /demo-login; the login page is 200 with its form; unauthenticated GET generation-logs, generate-article and post-types, and POST generate-article, drafts/save and wordpress/post all get 401.
  - Not checked: a generation on production with gpt-6.3-astra (paid, and it would add a job to Aizawa's logs). The first jobs after the switch are to be watched for time (Vercel limit 300 s) and length.
  - Rollback = promote `dpl_CoBKoovqfFPb3uKmk4B4hqNbN9Dv` (PR #63, built with the old model), check that the alias points to it, and set `OPENAI_TEXT_MODEL` back to `gpt-5.5` so that the next release does not switch the model again.
- PR kotakase2022-jpg/aio#68 (12/22 要点 setting, section 3h) squash-merged as `ea3d4a0` at 21:06 JST on 2026-12-22, and released at 21:08 JST. Its tree is identical to the PR head `6553a7a`; CI PASS on `6553a7a`, and the local `npm run quality` passed on it (section 9).
  - Method: the same as PR #67, from a clean detached worktree at `ea3d4a0`. `OPENAI_TEXT_MODEL` was not changed (still `gpt-6.3-astra`). Production is now `dpl_63QtUkMaPZm7bMyNRPUku4KbayQQ`.
  - 214 files, the same as the local tree after `.vercelignore` except `.gitignore`. Build READY: Compiled successfully, 20 static pages, 17 API routes, no error lines. Before the promote, the production target was still `dpl_2BgY4tF2o6UQ4CYx9CKNSSj8RV8h`.
  - Promote: 201 at 21:08:21 JST. Afterwards the production target is the new deployment, and `aio-article-generator.vercel.app` is among its aliases.
  - Sign-in-free checks at 21:08 JST: the same results as at 18:56 (307 to /demo-login, the login form 200, 401 on the six API calls).
  - Not checked: a generation on production with 「導入文の直後の要点」 あり (paid, and it would add a job to Aizawa's logs).
  - Rollback of the 要点 change only = promote `dpl_2BgY4tF2o6UQ4CYx9CKNSSj8RV8h` (PR #67, gpt-6.3-astra). Of both changes = the PR #67 rollback above.
- PR kotakase2022-jpg/aio#70 (fixes from the separate review, section 7) squash-merged as `132cf51` at 22:22 JST on 2026-12-22, and released at 22:23 JST. Its tree is identical to the PR head `3b532e9`; CI PASS on `3b532e9`.
  - Method: the same as PR #68, from a clean detached worktree at `132cf51`; `OPENAI_TEXT_MODEL` unchanged (`gpt-6.3-astra`). Production is now `dpl_FNfsdFzZZrLh3n8pRcdkd2ZE9CSB`.
  - 214 files, the same as the local tree after `.vercelignore` except `.gitignore`. Build READY: Compiled successfully, 20 static pages, 17 API routes, no error lines. Before the promote, the production target was still `dpl_63QtUkMaPZm7bMyNRPUku4KbayQQ`.
  - Promote: 201 at 22:23:50 JST; the production target and the `aio-article-generator.vercel.app` alias point to the new deployment. Sign-in-free checks at 22:24 JST: the same results as at 18:56.
  - Rollback of this change only = promote `dpl_63QtUkMaPZm7bMyNRPUku4KbayQQ` (PR #68).
- PR kotakase2022-jpg/aio#72 (12/25 report, section 3i) squash-merged as `cc4815f` at 13:13 JST on 2026-12-25, and released at 13:18 JST. Its tree is identical to the PR head `a1d272d`; CI PASS on `a1d272d`. The owner approved the merge and the release separately in chat.
  - Method: the same as PR #70, from a clean detached worktree at `cc4815f`; `OPENAI_TEXT_MODEL` unchanged (`gpt-6.3-astra`), nothing to deploy for `aio-store` or the database. Production is now `dpl_6ZuMXyjhxJDyPknpU7rk7wFUQfYR`.
  - 218 files: 4 added, 19 changed and 0 removed against the previous production, each identical to the local file (`.gitignore` and the two `.env` examples are not uploaded). Build READY: Compiled successfully, 20 static pages, 17 API routes, no error lines. Before the promote, the production target was still `dpl_FNfsdFzZZrLh3n8pRcdkd2ZE9CSB`.
  - Promote: 201 at 13:18:17 JST; the production target and the `aio-article-generator.vercel.app` alias point to the new deployment. Sign-in-free checks at 13:18 JST: 307 to /demo-login, the login form 200, 401 on nine API calls (generation-jobs and generate-image among them).
  - Not checked: a generation on production (paid, and it would add a job to Aizawa's logs), so neither the time limit on Vercel nor real image times.
  - Rollback = promote `dpl_FNfsdFzZZrLh3n8pRcdkd2ZE9CSB` (PR #70).

## 3. What Was Done
- ③ cursor pagination for generation logs: `GET /api/generation-logs?cursor=&limit=` returns `{ logs, nextCursor, complete }`; first-page URL unchanged. Stable order = creation time desc + id (saving/posting no longer moves a log between pages). Supabase direct: SQL keyset; gateway (production): pages inside the existing `list_jobs` window (100 jobs / 400 newest-updated rows) and reports `complete:false` when that window is full; local: in-memory keyset. UI: 「さらに古いログを表示（20件ずつ）」, count badge, end/incomplete notices, load-more error keeps the list, automatic refresh keeps the loaded range (≤100).
- ② root cause fixed: job completion wrote `status:completed` and the save step `done` in two writes; a poll between them froze 「ドラフト保存: 処理中」. Now one write. Stored legacy records with completed + save `running` are presented as saved only when the canonical draft is readable (no DB rewrite), otherwise as unconfirmed.
- ② robustness: save/approve 60 s timeout; timeout / dropped connection / bare 502-504 are reported as **unconfirmed** (not success/failure), edits kept, retry hits the same draft ID; in-flight ref blocks double submit; save/approve routes compare-and-set against the revision read just before writing (late stale request → 409, lost-response retry → 200); polling retries transient loss up to 4 times, then shows an unconfirmed state and keeps the resume key; unknown generation start tells the editor to check logs before retrying; an unconfirmed WordPress post asks to check WordPress before posting again (no timeout added to posting).
- Details, evidence and the customer-facing guide: `docs/aizawa-nov16-followup.md`.

## 3b. Self-verification after release (follow-up branch)
- Found: (1) with more than 100 jobs the gateway `list_jobs` window hides the oldest logs again (③ recurs as data grows); (2) every log page read up to 400 full rows; (3) `complete` could be true while jobs outside the 400-row window were hidden; (4) a refresh during 「さらに古いログを表示」 dropped the page being loaded; (5) after an unconfirmed generation status, the primary button could start a second paid generation.
- Fixed: `aio-store` gains `list_job_page` (created_at/id keyset, jobs only, limit+1 rows); the app uses it first and falls back to the window paging on the old gateway's 400 `Unsupported gateway action.` (cached 5 min), so the app release is safe before the gateway deploy. A refresh during a pending older page includes that page. The primary/regenerate button re-checks a stored unconfirmed job instead of starting a new one.
- Gated production check scripts (not yet run successfully on production; the first attempt stopped at login because the entered access code was rejected, nothing was written): `scripts/production-older-draft-check.mjs`, extended `scripts/production-article-smoke.mjs`. Paused on the user's instruction.

## 3c. Strict self-verification (2026-11-17, this session; JST)
- Requirement-by-requirement check of ② / ③, the required tests and the six earlier features: table in `docs/aizawa-nov16-followup.md` §「11/17 厳密な自己検証」.
- Production, read-only:
  - 13:44 smoke PASS (2 pages / 36 / 32 unposted completed / complete). This was the first check after the v6 deploy at 13:10; the morning smoke ran before it.
  - The list uses `list_job_page`: the cursor carries the DB format `+00:00` (the fallback always issues `Z`), and `aio-store` stats show exactly our 4 + 2 list requests in those minutes, all 2xx. The save response later reported `storageMode: supabase-gateway`.
  - One read-only SQL count through the Supabase Management API: the team's own 11/13 draft ID matches exactly its job (1 of 36 job rows). No content was printed. Further direct DB queries were stopped after an auto-mode safety prompt.
- Production writes (approved on 11/16 as checks 2 and 3; current production `efebb89` + v6):
  - 14:12 `production-older-draft-check.mjs`: stopped before any save, caused by a race in the script (it clicked 「編集」 before the opened article had loaded). Fixed in PR #53: it now waits for the preview heading. A local 3 s delay reproduces the failure on the old script, and the fixed script passes.
  - 14:20 the same check with the fixed script, **PASS**:
    - The page-2 customer job `39287a76-875d-4d14-a6da-26f698fe14df` was opened read-only, and its title, body, status, save step, structure, table and FAQ settings matched.
    - One unchanged save of the own 11/13 article (job `4f8e7082-…`, draft `675536f8-…`, on page 1, since no own article is on page 2): fields unchanged, revision advanced, log synced, position kept.
  - 14:21–14:22 `production-article-smoke.mjs`, **PASS**:
    - One synthetic article (marker `AIO-RELEASE-SMOKE-ba2a0609-402e-432b-a7e5-90ccbd070399`, job `f9f6177c-d568-4a2d-bb2f-3868e2b2110f`, draft `dd20f96b-57c6-4896-a396-d753084abf53`; comparison, table none, FAQ none, image 0, 1000 chars).
    - The first completed poll already showed 「ドラフトを保存しました」.
    - The edit save had no warnings, and the article was first in the logs as 完了/未投稿.
    - Reopen restored the edits and modes. Preview, copy and download were identical. Readiness issues 0, no console or network errors.
- Found and fixed (PR #53): the log sync on save, approve, post and image regeneration searched only the 100 most recently updated jobs. Beyond that, an old article's log kept its old title and 「未投稿」 after saving or posting, with no warning (the article itself was saved; the post reservation still blocks duplicates).
  - `findGenerationJobForDraft` looks the job up by draft ID: one-row query on the service-role path, `get_job_by_draft` on the gateway with the window fallback for old gateways, all jobs locally.
  - New tests: 7 integration + 1 WordPress-path integration + 1 E2E, all failing on the previous code.
- Code check: the screen's 5 timers only clear transient messages, focus, abort requests (reported as unconfirmed) or pace polling; none hides a processing state.

## 3d. WordPress 投稿先 (2026-11-24, PR #58)
- Report: the guide says to choose 「投稿先」=「コラム」 (preselected from the second time) and that drafts appear under コラム. The tool showed no such field, and a draft posted without it was not under コラム. The attached Google Drive file could not be opened from this session.
- Cause: the tool had no destination and always posted to `/wp-json/wp/v2/posts` (standard 投稿). No branch or commit ever had a post-type choice; the guide came from outside this repository.
- Production record (read-only, owner approved): `wordpress_posts` has 0 rows. The reservation stays after a completed post and is released after a WordPress 4xx or a failure before the post, so **according to the app's record the test post did not complete**.
  - The WordPress side was not read, so whether a draft exists in 投稿 is not verified (CodeRabbit). WordPress creates the post before it sets terms and other fields, so a 4xx returned at that stage would leave the post in WordPress and 0 rows here. Ask for 投稿 drafts to be checked before posting again.
  - The failure message was shown only at the top of the page (`active-error`), out of sight of the post button.
  - The cause is unknown (no record kept, Vercel logs expired). Candidates: user permissions (term creation or media upload), Application Password, REST API blocked, network.
  - The article should still be 承認済み (not verified). No data change is needed to post it again to コラム.
- A second read (connections, approved drafts) was refused by the auto-mode safety check as outside the approved scope and was not run.
- Change:
  - `POST /api/wordpress/post-types` lists creatable post types from `/wp/v2/types?context=edit`.
  - The screen adds a 「投稿先」 select. A first post to a site needs an explicit choice; the choice is remembered per site in `localStorage`.
  - The server posts to the type's own REST route after re-reading the list, before the reservation, and skips unsupported fields with one warning.
  - Requests without a post type, or with `post`, behave exactly as before.
- Not verified: the customer's WordPress (no post, no type read). コラム appears only if it has `show_in_rest`, the connected user can edit it, and it supports title and editor (types without both are excluded, CodeRabbit).
- Not possible from this session: a production UI check after login, because the access code changed.
- PR #59: WordPress post failures and unconfirmed outcomes now appear right under the post button (`wordpress-post-error`, `role="alert"`), not at the page top; editing the WordPress form clears them.
  - `8b93cfc` (CodeRabbit follow-up on PR #58): a custom post type whose response lacks `supports` is no longer listed, and posting to it is refused before the reservation. 投稿 is unchanged.
  - `06e283b` (CodeRabbit on PR #59): the post result (failure or success) carries its draft id and is shown only while that article is open. Before, opening another article from the logs kept showing it; the old page-top banner was cleared on open, so this part was a regression of PR #59. A result added below the visible area is scrolled into view (`block: "nearest"`). The reply draft no longer says unfamiliar categories or tags can be deleted, because the tool reuses existing terms with the same name.
- Record and customer reply draft: `docs/aizawa-nov24-wordpress-destination.md`.

## 3e. Aizawa's retest after PR #59 (2026-11-24 evening)
- Report, after the 15:57 release:
  - ① Their admin has no 投稿 menu. The reply had asked them to check 投稿 drafts.
  - ② 「投稿先」 shows 投稿 but not コラム.
  - ③ Posting with 投稿 and 下書き fails.
  - This session read their screenshot (16:43) through the Google Drive connector.
- Screen:
  - Under the post button: 「WordPressカテゴリーの検索に失敗しました。」
  - In 投稿先: 「WordPressの投稿先一覧を取得できませんでした。」, with the fallback to 投稿.
- Production request log (Vercel, read only, no DB query), 16:41–16:42 JST, all on `dpl_AkQuX4NMABeYSZSy24dFfoAb3BSp`:
  - `POST /api/wordpress/connect`: 200 ×2
  - `POST /api/wordpress/post-types`: 403 ×2
  - `POST /api/wordpress/post`: 403 ×2
- Reading of the log:
  - These routes pass on the WordPress response status, so the site's server answered 403. Wrong credentials give 401 in WordPress.
  - The post's 403 came from the category search. That search runs before the post is created, and the reservation was released.
  - So these attempts created nothing in WordPress. This comes from the log and the code; the WordPress side was not read.
- Read-only checks from this PC in Japan, without credentials:
  - The site's REST API answered 200 for the root, the category search and the types list.
  - `types?context=edit` returned 401, as expected without credentials.
  - The app's functions run in `iad1` (US).
- Cause (inferred; the site's server settings were not seen): the hosting's overseas-access restriction for the REST API, which is on by default.
  - Since 2025 it also covers Japanese IPs of major overseas clouds. Moving the functions to `hnd1` would therefore not help.
  - Its allow list needs a fixed source IP. The Vercel Hobby plan does not provide one.
  - The morning failure probably had the same cause, but its logs had expired.
- コラム is still not exposed to the REST API: it was missing from the public `/wp/v2/types` list at about 17:40 JST. Even after the restriction is lifted, it needs `show_in_rest` on the site.
- 投稿 is not a usable destination for them, since their admin has no 投稿 menu. The request to Aizawa to check 投稿 drafts is withdrawn for that reason.
  - The evening attempts created nothing (from the log and the code).
  - The morning attempt is still not verified. It was probably blocked the same way, but a 投稿 draft cannot be excluded (section 3d: a 4xx after WordPress creates the post leaves it, and the app releases the reservation).
  - So the new reply asks the site's developer, who is asked for the コラム change anyway, to check 投稿 drafts too, before コラム is posted again (CodeRabbit).
- Site-side fix, asked in the new reply:
  1. Turn only the REST API item of the overseas restriction OFF.
  2. Have the site's developer expose コラム to the REST API, keeping the classic editor. At the same time, the developer checks 投稿 drafts for a leftover test article and reports it.
  3. Then save the connection again and post a draft to コラム.
- Replies:
  - The evening reply is a draft and has not been sent. It was given to the owner outside this repository, because it names the hosting company and other site specifics.
  - The earlier reply in `docs/aizawa-nov24-wordpress-destination.md` was sent: Aizawa answered its requests.
- Vantage point: WebFetch from the Windows workstation goes out through the owner's line in Japan, so it cannot test overseas access. Use the production request log instead (section 14).
- App change in the same PR (#61), released on 2026-11-24 at 20:12 JST after the owner's approval (section 2).
  - For a WordPress 401 or 403, the error detail now says what usually causes it and what to do.
  - The detail then gives what the site said, with the markup removed (one linear pass) and cut to 300 characters. Other failures keep the site's message as it is (CodeRabbit).
  - A 403 is split into two cases:
    - WordPress itself refused, with a `rest_` error code. The hint points to the role of the connected user (編集者 or above).
    - It was refused before WordPress, with no such code (for example an HTML page). The hint points to the server's overseas restriction of the REST API, a WAF or a security plugin.
  - The texts are in `src/lib/wordpress-rejection-hints.ts`. Every WordPress request in `src/lib/server/wordpress.ts` uses them.
  - In 投稿先, the next step follows the status:
    - after a 403, press 「再読み込み」 once the cause is fixed;
    - after a 401, nothing more is needed, because 保存 reloads the list.

## 3f. Aizawa 12/14: paste format and writing rules (Phase 1, PR #63, released 2026-12-15 15:46 JST)
- Request: Aizawa copies the article HTML from the tool into WordPress and wants fewer corrections afterwards. The request document is the customer's own and is not copied here. On 2026-12-15 the answers were posted as comments on that document: one per item and one with the questions for Aizawa. They said Phase 1 was done and not yet released (it was released later that day, section 2), and they promise no date, cost or Phase 2. The longer reply draft outside this repository was not sent.
- Tables (1-①): the export adds inline styles after sanitizing, so they survive a copy into the classic editor or a Custom HTML block. `src/lib/article-table-style.ts`:
  - navy header row with white text, borders, padding and alternating row backgrounds;
  - a `div.aio-table-scroll` wrapper with `overflow:auto`, and `min-width` of 140 px per column from 3 columns, so a wide table scrolls on phones;
  - only CSS properties in WordPress `safe_style_css` (KSES keeps them for users without `unfiltered_html`);
  - idempotent: an export pasted back into the body gets the same styles again, and old styles are replaced.
  - The body field still stores no styles: save-draft and approve-draft sanitize the body, which drops every style attribute. The styles exist only in the export.
- 参考資料・出典 (1-②): `src/lib/article-sources.ts`.
  - The block is `<section class="aio-source-block" aria-label="参考資料・出典"><h2>参考資料・出典</h2>`, then one `<p>` per source: `機関名「資料名」<br />（<a …>参照ページ</a>）`. Usage notes are no longer printed; they stay in the editor as a hint.
  - `SourceItem` gains an optional `publisher`. The OpenAI schema requires `publisher` (strict schema), and the prompt asks for 機関名 in publisher and 資料名 in title. Drafts saved before 12/14 have no publisher: their title is split heuristically for display (「」 brackets, then pipes), never stored back until the editor changes it.
  - The edit tab has 機関名 and 資料名 inputs per listed source, with the line as the article shows it. Edits are saved in `aiResult.sources` (passthrough in `article-draft-schema`, no migration). Editing a fallback or body source turns the whole listed set into declarations, so the list does not change.
  - Competitor articles (input competitors, fetched competitors and competitor research) are left out of 参考資料・出典 unless the same URL is also a registered reference. The legacy fallback uses references only. Aizawa agreed to this on 12/15.
  - Fetched pages that failed, or that are unusable as evidence, are left out too, also when a body source list links them (CodeRabbit on PR #63).
  - Every declared source is listed, also beyond 8: a list absorbed from the body and a label the editor changed are stored as declarations. Only the guessed fallback from the registered references is capped at 8 (CodeRabbit on PR #63).
  - A source list that the model or an editor writes in the body (a heading such as 参考資料 or 出典, then links only) moves to the end block at export and during generation. A section that holds more than links stays in the body, and adds no sources (CodeRabbit on PR #63).
    - Before the entries, only a stock line that introduces the list moves with it (出典は以下のとおりです。, 本記事の作成にあたり、以下の資料を参考にしました。). Any other line, even a short one about the sources (参考資料は申請時に提出しないでください。, 出典の情報は2026年4月時点のものです。), keeps the section in the body.
    - Only paragraphs and list items that read as source entries move.
      - Before a link that carries its own label: only separators, a note on the previous link, a bullet, a short lead-in ending with a colon (出典：, 中小企業庁：), or a name before a quoted title.
      - Before 参照ページ, こちら or a URL, the text is the label. A bracket, a colon, a space or a closing quote must set it off from the link, and only a clear label form is read as the label (機関名「資料名」, 「資料名」, 資料名｜機関名, 機関名：資料名). Other text there may be a condition (対象は2026年度分のみ（参照ページ）), a note on an earlier link or a sentence, so the entry stays in the body. A source list without such labels (中小企業庁 経営改善計画策定支援（参照ページ）) therefore stays in the body too, next to the end block.
      - A line without a link counts only as the label line of a 参照ページ link on the next line (the tool's own two-line format).
      - Lines are split at `<br>` and at paragraphs and other blocks inside an entry, both when an entry is judged and when its labels are read. A line break in the HTML source is a space.
      - After a link: nothing, closing brackets, or a short note without a sentence end (。), set off by a bracket or a colon. Such a note (2024年3月時点) is not carried into the 参考資料・出典 block.
      - A publisher written before a linked title stays with it (中小企業庁：資料名, 中小企業庁「資料名」 → publisher 中小企業庁). A lead-in such as 出典： is not a publisher (Codex on PR #63).
      - The separator between two sources on one line (、 ／ ｜) and a list number written in the text (1. or 2) before the label) are not part of a label. A number that starts a title (2024年版, 3.11) stays.
    - These stay in the body: a link inside a sentence (ご相談は…お問い合わせ…から受け付けています。), a sentence after a link (資料Aは2026年度分だけが対象です。), text between two links that goes on with the sentence (資料Aは2026年度分のみ対象、資料B), text that may be a condition on the first link (資料A、対象は2026年度分のみ（こちら）), text that runs into a link (詳しくはこちら), a line that no link takes as its label, a line of prose, and a note that carries a link. Before the fixes in PR #63 such text left the body (Codex and CodeRabbit).
  - The dedupe rule is kept: a source already linked in the body is not repeated in the block. The editor shows that case.
  - The link text stays 参照ページ: the comment offered the URL itself instead, and Aizawa did not ask for it (12/15).
- FAQ (1-③): the heading is 「よくある質問（FAQ）」; questions h3, answers p. The order of the export is body → FAQ → author → 参考資料・出典. The edit tab has 「記事全体のHTMLをコピー（FAQ・参考資料を含む）」, and the 本文HTML field says that it holds the body only. The preview's 「本文HTML」 copy and 「HTML出力」 were already the whole article; the panel now says so.
- Writing rules (2-①, 2-②), `src/lib/server/article-generation.ts` and `src/lib/article-quality.ts`:
  - The prompt forbids naming reference or competitor organizations and documents in the body, headings, FAQ, summary and takeaways, except names the reader needs (制度名, 申請先, 相談窓口). It forbids source sections and citation links in body_html.
  - The edit tab lists names of listed sources (publisher of 2+ characters, title of 4+) that appear in the body or FAQ, with a snippet. It is a hint, not a quality check.
  - Natural expressions (重要です, 必要があります, 求められます, 欠かせません, 〜することが重要です) are no longer generic or verbose. New check `repeated-expression` (replaces `repetitive-necessity-phrasing`): a family of expressions is flagged above max(3, characters / 1000) uses. New check `abstract-noun-ending`: 〜が焦点です, 〜が論点です, 〜が鍵です and similar, with Aizawa's before/after example. It matches only at the end of a sentence, so 回収が鍵になる条件 is not flagged. Both checks, and the `generic-phrases` and `verbose-ai-phrasing` counts, skip the 参考資料・出典 block, whose titles the body edit cannot change (CodeRabbit on PR #63). The source checks still read the whole article.
  - Readability rules in the prompt: one point per sentence, clear subject and predicate, no long noun chains or unclear demonstratives, plain explanations of terms at first use.
  - Generation keeps FAQ and 参考資料 headings out of `headings`, which feed only the image prompts.
- Not in Phase 1: the expressions that Aizawa's team registers themselves (Phase 2 in the unsent reply draft; the posted answers do not promise it), and removing a source from the list in the editor.
- Item 3 (model and proofreading): no change. Aizawa will check the released Phase 1 first, then decide whether to compare models under the same conditions or add an AI proofreading pass after generation. The comment said the pass adds cost and time per article (about tens of yen).

## 3g. Aizawa 12/16: the Japanese still reads unnaturally (branch `claude/dec16-natural-score`)
- Report, 12/16: after PR #63, Aizawa still finds the generated Japanese unnatural. Their Google document (their own, not copied here) has 7 before/after screenshot pairs. They deleted the opening 「〜とは〜を指します」 definition sentence and rewrote stock expressions such as 分ける.
- Cause (inferred from the code and the trial below): the prompt and the scoring both set keyword quotas, and the model packs stock phrases to meet them.
  - The prompt asks for a 「〜とは〜を指します」 definition in the first paragraph and for at least two concrete signals in every H2/H3 (`src/lib/server/article-generation.ts`, the instructions after 「Preserve scope independently」).
  - `answer-first` passed only when the first 420 characters held 結論, つまり, とは or similar. `section-specificity` counted a section as thin when it was shorter than 70 characters or held fewer than 2 of 6 keyword families (numbers, field words, criteria, risks, cost/time/owner, sources).
  - When these checks failed, 「改善して再生成」 asked the model to add those keyword families again.
- Trial on 12/16 by the previous session, local only, nothing written to production: the stored inputs of three production jobs were generated again with gpt-6.3-astra and the current prompt.

  | Job | Stored score (gpt-5.5) | gpt-6.3-astra | Body time | Cost | Body characters, 5.5 → 6.3 (target 4,000) |
  |---|---|---|---|---|---|
  | ① 12/16 15:24 `0f893396-…` (the article Aizawa flagged) | 80 | 68 / 68 (2 runs) | 104 / 105 s | $0.31 / $0.39 | 3,524 → 4,519 / 4,564 |
  | ② 12/16 14:33 `20cf9b79-…` | 82 | 68 | 99 s | $0.45 | 3,705 → 4,237 |
  | ③ 12/15 16:20 `29054fe5-…` (Aizawa's third try) | 62 | 68 | 106 s | $0.45 | 3,555 → 4,767 |

  - About $1.6 in total. gpt-5.5 opened all three with 「〜とは〜を指します」 and used the expressions Aizawa rewrote. gpt-6.3-astra never opened that way, and those expression types did not appear in its three articles.
  - gpt-6.3-astra scored 68 every time because of the keyword checks: `answer-first`, `section-specificity`, competitor reflection, and either the たとえば frequency or source copying.
  - 確認 is frequent with both models: 15–24 times per article with gpt-5.5, 17–25 with gpt-6.3-astra.
  - Where the input fixed the title (② and ③), gpt-6.3-astra kept it. The 要点 list, which the tool appends only when the body has no list, was appended to ② and ③ of gpt-5.5; gpt-6.3-astra wrote its own lists.
- Switching the production model is the owner's decision (not done):
  - The model is the Production env var `OPENAI_TEXT_MODEL` (`getTextModel()`, default gpt-5.5). Its current value was not read. A switch records the value before the switch, sets it to `gpt-6.3-astra` and redeploys.
  - Reverting sets `OPENAI_TEXT_MODEL` back to the recorded value and redeploys. Promoting the previous deployment alone is not enough: it brings the old model back at once, but the env var still holds `gpt-6.3-astra`, so the next release would switch the model again. After a promote, set the env var back too (CodeRabbit on PR #67).
  - The app sends neither `reasoning` nor `temperature` (`src/lib/server/openai.ts`). gpt-6.3-astra accepts no temperature, no top_p and no effort `none`, so only the name changes; the trial ran that way.
  - Price per 1M tokens (OpenAI docs, 12/16): gpt-6.3-astra input $8, cached $0.40, output $40; gpt-5.5 $5, $0.50, $30. About 1.3–1.6 times the cost per article.
  - Time: the three production jobs took 208, 211 and 213 s from start to completion, with 2 images; the limit is Vercel's 300 s. The body time of gpt-5.5 alone is not recorded, so the headroom with gpt-6.3-astra is unknown. Watch the first jobs after a switch.
  - gpt-6.3-astra bodies were 6–19% longer than the target.
- Change on the branch (the owner asked for this PR on 12/16; merge and release are separate decisions):
  - `answer-first` (label and id unchanged): it still passes on that wording, and now also passes when the intro before the first H2/H3 has at least 80 visible characters and its first sentence holds none of the phrases of `generic-opening-frame` (近年, 本記事では, 一般的に and others). Without any H2/H3, the first 420 characters are the intro. Boilerplate later in the intro is left to `generic-opening-frame`, so it costs one check, not two.
  - `section-specificity`: a section is thin only when its text is shorter than 70 characters; the kind of detail is no longer counted (`sectionEvidencePatterns` removed). A section runs to the next heading of the same or a higher level, so an H2 that goes straight into its H3s holds their text. Short H3s still count, and one thin section is still allowed when there are two or more.
  - The prompt no longer lists example verbs (確認します, 分けます, 判断します, 減らせます, できます); avoiding することができます, することが可能です and 可能となります stays.
  - The detail, the edit guidance and the 「改善して再生成」 instruction of both checks ask for an intro or more explanation, not for keyword families. The same verb examples were removed from the `verbose-ai-phrasing` detail, guidance and regeneration instruction, because the regeneration instruction goes to the model.
  - Stored articles keep their stored score. The screen recomputes the checks on every view, so articles generated before show the new results when opened.
- Scores of the stored articles before and after, with the local scoring harness (body only, no FAQ or source block, no source URLs, so the source checks fail; not the screen score):

  | Article | Model | Before | After | Change |
  |---|---|---|---|---|
  | ① | gpt-5.5 | 80 | 80 | none |
  | ① | gpt-6.3-astra run 1 | 60 | 76 | `answer-first` and `section-specificity` pass |
  | ① | gpt-6.3-astra run 2 | 60 | 76 | the same |
  | ② | gpt-5.5 | 66 | 66 | none |
  | ② | gpt-6.3-astra | 52 | 68 | the same as run 1 of ① |
  | ③ | gpt-5.5 | 62 | 70 | `section-specificity` passes |
  | ③ | gpt-6.3-astra | 68 | 84 | `answer-first` and `section-specificity` pass |

  - No check newly failed. The gpt-5.5 articles pass `answer-first` on the wording (their 「とは」 opening); the gpt-6.3-astra articles pass on the intro (238–291 visible characters before the first heading). The harness and the customer data stay outside this repository.
- Not in this change (next candidates, each needs the owner's approval):
  1. The prompt's 「〜とは〜を指します」 definition in the first paragraph and the per-section quotas. They are the direct cause of the opening Aizawa deleted.
  2. The `definition` check (looks for とは and 指します), together with 1.
  3. The 要点 list appended when the body has no list (`ensureGeneratedBodyStructure`). In a regeneration instruction on 12/15 (job `c52488d9-…`), Aizawa asked that the summary not be repeated.
  4. The overuse of 確認 (both models).
  5. A proofreading pass after generation (suggested on 12/16; it adds cost and time).
  6. The longer bodies of gpt-6.3-astra.

## 3h. Aizawa 12/22: the model switch and the 要点 list (branch `claude/dec22-key-takeaways`)
- Aizawa's message of 12/22, relayed by the owner in chat:
  - The prompt change (PR #67) and the switch to gpt-6.3-astra are fine.
  - They delete the 【要点】 list that sometimes appears at the end, because their closing text (文末の結び) already ends the article.
  - They asked whether it is generated on purpose for AIO, and why it appears only sometimes.
  - If it is on purpose for AIO, they want: a setting for whether it is generated; when generated, placed right after the intro, not at the end; and a short summary of the conclusion and the key points. If it is not on purpose, they want it never generated.
- What the code did (since `6a4d7f0`, Codex, 2026-07-08, "Stabilize live OpenAI article quality"):
  - `ensureGeneratedBodyStructure` appended `<section class="aio-key-takeaways"><h2>要点</h2><ul>…</ul></section>` to the end of the body, only when the body had no `ul`/`ol` and the model returned `key_takeaways`. The handoff of that commit calls it a managed fallback for a missing takeaway list.
  - Its purpose was AIO structure: the `structured-elements` check (構造要素) passes on a list or on 3+ question headings.
  - So it appeared only when the model wrote no list of its own. gpt-6.3-astra usually writes lists, so in the 12/16 trial it was added to gpt-5.5's articles ② and ③ only.
  - The items were the model's `key_takeaways`, which the prompt did not describe as a summary of the conclusion.
- Change on the branch (Aizawa's "on purpose" option):
  - New form setting 「導入文の直後の要点」 (`keyTakeawaysMode`: `none` | `on`, default `none`). It is sent with the form, saved in `inputPayload`, restored when a log is reopened and kept on regeneration. A form without it (older drafts and API callers) gets `none`.
  - `on`: the tool always places the 要点 list right before the first H2/H3, i.e. right after the intro (after an H1 too). When the first section is wrapped in an element that begins with that heading, the list goes before the wrapper; an intro inside a wrapper stays before the list. Without any H2/H3 it goes after the first paragraph. At most 5 items, escaped. A `aio-key-takeaways` block the model wrote itself is removed first, so the list appears once and in its place; with `none` such a block is removed too.
  - `none`: no 要点 list, whether or not the body has a list. An article without a list and with fewer than 3 question headings then fails `structured-elements`, as the check says.
  - The prompt (`buildPresentationInstruction`) tells the model whether the list is shown. When shown: 3–5 key_takeaways that state the conclusion and the key points, one short sentence each (about 60 characters), only from body_html, no 要点 or summary list in body_html, not repeating closingText. When not shown: key_takeaways stay internal (they still feed the image prompts).
  - Scoring: the 要点 section is left out of the article's headings (first heading, `editorial-headings`), of `removeAuxiliaryQualityHtml` (sections, prose length, structure checks) of the opening checks (answer-first, the first 420 characters, the text before the first heading) and of the structure-fit checks (教科書型 and the others: their list, definition and text). Its list still counts for `structured-elements`.
  - Author block (`draft-html.ts`, `removeExistingAuthorProfileBlock`): when an uploaded portrait replaces an AI-written author section, the section removed is found by nesting (`findSectionOfHeading`): the innermost section still open at the author heading, up to its own closing tag. Sections closed before the heading (the 要点 list) are skipped and child sections inside it are included. A section with another heading before the author heading, or a heading of its level or higher after it, is a wrapper of the whole article and is left; then only the heading and what follows it up to the next heading, section tag or `</section>` are removed. Left as it is: an author heading in a section of its own (`<section><section><h2>この記事の執筆者</h2></section>…`) removes only that section, so the old name or portrait can stay next to the managed block; going up to the section around it could remove article text (CodeRabbit and Codex on PR #70). Trade-off: an AI-written author section whose author heading is an H3 and whose name is also an H3 is taken as a wrapper, so its name and bio stay next to the managed block. In both cases the author shows twice and nothing of the article is lost. Before, the match started at the first `<section>` of the body, so the 要点 section near the top made it delete everything from there to the author heading in the preview, copy and export.
  - Stored articles keep their body as stored, with or without a list at the end.

## 3i. Aizawa 12/25: the 要点 box, the space above FAQ and sources, and the time limit (branch `claude/dec25-takeaways-spacing-timeout`)
- Report, 12/25 (their own Google document, not copied here):
  - ① The title of the 要点 list is counted as a heading. They want the title 「この記事の要点」 and the list in one box with a background, the title bold with a line under it, not an H2, and not part of heading numbers or a table of contents. They attached HTML that works on their site.
  - ② After pasting the HTML into WordPress, FAQ and 参考資料・出典 sit too close to the text above them. They want the same space as the other headings, across the whole article. They added `margin-top:40px;` to the two sections by hand and leave the code to us.
  - ③ A question: a generation stopped with 「記事生成が制限時間を超えたため停止しました。」 on the step 「画像生成または反映」. What is the limit, and what do we think caused it?
  - The Japanese needs no change for now.
- Cause of ① and ②: only the tool's own blocks are wrapped in a `<section>` that begins with an H2. The 要点 title was such an H2, so a theme that numbers H2s numbers it too, and a theme that gives the top margin to H2s directly in the content gives none to an H2 inside a section.
- Change (`src/lib/article-block-style.ts`, new; called from `buildDraftArticleHtml` after sanitizing, like the table styles):
  - `section.aio-key-takeaways`: the box, title and list styles of Aizawa's sample. The title is a `<p>`. A heading as the first element becomes that paragraph; the former default title 「要点」 becomes 「この記事の要点」, and a title the editor changed keeps its words and links.
  - `aio-faq-block`, `aio-author-block` and `aio-source-block`: `margin-top:40px;` on the section. The author block has the same structure, so it is included. In a theme whose H2 keeps its margin inside a section, the two margins collapse and nothing is doubled.
  - New articles store `<section class="aio-key-takeaways"><p>この記事の要点</p><ul>…` (`placeKeyTakeaways`). Stored articles are not rewritten: the export converts them, so copying again is enough.
  - The preview, 本文HTML, 記事全体のHTML, HTML出力, 入稿セット and WordPress posting all use this export.
  - `findSectionOfHeading` (`draft-html.ts`): a section that holds the 要点 list before the author heading is a wrapper of the article. The H2 title used to show that; without this, replacing an AI-written author section could remove the intro and the list.
- ③ What the code and the records show:
  - One generation (URL fetch, text, images, save) is one server run of at most 300 s (`maxDuration` of `/api/generation-jobs`; also the maximum of the Vercel Hobby plan). A run that is cut off cannot record anything, so the job is marked failed with that message once it is 6 minutes old (`GENERATION_JOB_EXPIRY_MS`).
  - Inside it: 15 s per URL, one after another; the text up to 150 s per attempt and the images, in parallel, up to 150 s per attempt, both with up to 2 retries by default (`OPENAI_MAX_RETRIES`). One slow or repeated call is enough to use up the 300 s.
  - Five production jobs of 12/15 and 12/16 (gpt-5.5, 2 images, 4,000 characters) took 211 to 239 s in total, so 61 to 89 s were left.
  - The message on the image step means that the run was cut off while an image was still being made. The text was finished by then, but the draft is saved only after the images, so it was lost. Nothing was wrong with the input, although the message says to check it (many URLs only add to the time).
  - Not verified: which image was slow or repeated (no time per step is stored, and the logs are gone after an hour), and whether jobs take longer since the switch to gpt-6.3-astra on 12/22 (its text took 99 to 106 s in local trials). The production records were not read for this.
- Change for ③ (the owner's decision of 12/25): one deadline for the text and the images, so a slow image can no longer cost the finished article.
  - The deadline is 270 s after the job was created (`generationWorkDeadlineAt`, `generation-jobs.ts`). The other 30 s are for storing and saving. A test ties it to the `maxDuration` of the route.
  - An image that is not ready by then counts as failed (「制限時間内に画像の作成が終わりませんでした。」). The article is saved, finished images stay in it, and 「画像のみ再作成」 makes the images later. An image that is ready just before the deadline gets up to 10 s more to be stored.
  - A text that is not ready by then ends the job at once, not when the job is 6 minutes old.
  - OpenAI requests (`openai.ts`, option `deadline`): a request may use all the time left instead of 150 s, a failed one is repeated only while at least 60 s are left (checked before and after the wait), and none starts with less. So no image is requested when the text ends more than 210 s after the start.
  - The message says that the limit is about 5 minutes and that the input is not wrong (`GENERATION_TIME_LIMIT_MESSAGE`).
  - `/api/generate-image` (180 s) works the same way with 150 s from the start of the request: finished images are saved, the others are reported.
- Known limits of the change for ③:
  - A text request that hangs is no longer repeated after 150 s. A second one had 105 s at most, about what one article takes, and an article of 5,000 or 6,000 characters may need more than 150 s in one go (not measured).
  - 「画像のみ再作成」 makes every image of the article again, also the finished ones (unchanged).
  - An upload that is given up goes on. If it succeeds while the server is still running (up to 20 s more), its image is deleted (`after()` in `article-images.ts`). If the server stops first or the deletion fails, the file can stay in the storage without an article (a failed deletion is in the server log).
  - The routes for theme candidates (90 s) and competitor research (120 s) have no such deadline, so a repeated request there can still be cut off. No article is lost by that.

## 4. Files Changed
- `src/lib/server/generation-jobs.ts`, `src/lib/server/article-generation-job-runner.ts`, `src/lib/server/drafts.ts`, `src/types/aio.ts`
- `src/app/api/generation-logs/route.ts`, `src/app/api/generation-jobs/[id]/route.ts`, `src/app/api/save-draft/route.ts`, `src/app/api/approve-draft/route.ts`
- `src/components/aio/article-generator-app.tsx`
- Tests: new `tests/integration/generation-job-completion|generation-logs-pagination|draft-save-retry.integration.test.ts`; new E2E in `tests/e2e/aio-workflow.spec.ts`; `playwright.config.ts` isolates the E2E server's local store (`AIO_E2E_LOCAL_DATA_DIR`). Four existing tests that used the removed `listGenerationLogs` helper were migrated with unchanged assertions.
- `scripts/production-smoke.mjs`: adds read-only paged-log checks (paged API deployed, all pages without duplicates, load-more grows the list) and prints counts only; mutation blocking unchanged. Verified against a local production build with a git-ignored copy (host/browser lines only); not run on production.
- Docs: `docs/aizawa-nov16-followup.md`, `docs/testing.md`, this file. AGENTS.md / CLAUDE.md unchanged.
- PR #53: `src/lib/server/generation-jobs.ts`, `supabase/functions/aio-store/index.ts`, `scripts/production-older-draft-check.mjs`, `tests/integration/generation-logs-pagination.integration.test.ts`, `tests/integration/wordpress.integration.test.ts`, `tests/e2e/aio-workflow.spec.ts`.
- 12/14 branch:
  - Code: `src/lib/article-sources.ts` (new), `src/lib/article-table-style.ts` (new), `src/lib/draft-html.ts`, `src/lib/server/article-generation.ts`, `src/lib/server/ai-schemas.ts`, `src/lib/article-quality.ts`, `src/lib/quality-edit-guidance.ts`, `src/lib/quality-regeneration-action.ts`, `src/lib/publication-quality.ts`, `src/types/aio.ts`, `src/components/aio/article-generator-app.tsx`.
  - Tests: `tests/unit/article-sources.test.ts` (new), `tests/unit/article-table-style.test.ts` (new), `tests/unit/draft-html.test.ts`, `tests/unit/article-generation.test.ts`, `tests/unit/article-quality.test.ts`, `tests/e2e/aio-workflow.spec.ts`.
  - Docs: this file.
- PR #61:
  - Code: `src/lib/wordpress-rejection-hints.ts` (new), `src/lib/server/wordpress.ts`, `src/components/aio/article-generator-app.tsx`.
  - Tests: `tests/integration/wordpress-post-destination.integration.test.ts`, `tests/integration/wordpress.integration.test.ts`, `tests/e2e/aio-workflow.spec.ts`.
  - Docs: this file, `docs/aizawa-nov24-wordpress-destination.md`.
- Dependency audit (12/15, PR #66): `package-lock.json` (dev-only packages; `package.json` unchanged), this file.
- 12/16 branch `claude/dec16-natural-score` (PR #67):
  - Code: `src/lib/article-quality.ts`, `src/lib/quality-edit-guidance.ts`, `src/lib/quality-regeneration-action.ts`, `src/lib/server/article-generation.ts`.
  - Tests: `tests/unit/article-quality.test.ts`, `tests/unit/article-generation.test.ts`, `tests/unit/quality-edit-guidance.test.ts`, `tests/unit/quality-regeneration-action-coverage.test.ts`, `tests/e2e/aio-workflow.spec.ts`.
  - Docs: this file.
- 12/25 branch `claude/dec25-takeaways-spacing-timeout` (section 3i):
  - Code, ① ②: `src/lib/article-block-style.ts` (new), `src/lib/article-table-style.ts` (its helpers are exported, no change in behavior), `src/lib/draft-html.ts`, `src/lib/server/article-generation.ts`.
  - Code, ③: `src/lib/server/openai.ts`, `src/lib/server/generation-jobs.ts`, `src/lib/server/article-generation-job-runner.ts`, `src/lib/server/article-generation.ts`, `src/lib/server/article-images.ts`, `src/lib/server/draft-image-regeneration.ts`, `src/app/api/generate-image/route.ts`, `src/lib/server/with-timeout.ts` (new; the helper of `src/lib/server/file-extraction.ts`, moved so that both use it).
  - Tests, ① ②: `tests/unit/article-block-style.test.ts` (new), `tests/unit/draft-html.test.ts`, `tests/unit/article-generation.test.ts`, `tests/unit/article-quality.test.ts`, `tests/e2e/aio-workflow.spec.ts`.
  - Tests, ③: `tests/integration/generation-time-limit.integration.test.ts` (new), `tests/unit/openai.test.ts`, `tests/unit/article-images.test.ts`, `tests/integration/image-regeneration.integration.test.ts`, `tests/integration/generation-job-recovery.integration.test.ts`.
  - Docs: this file.

## 5. Current Status
- Local quality gate: see section 9 (all steps run in this session on 2026-11-16).
- Repro-first: ② 3 failed / 0 passed before fix; ③ 17 failed / 1 passed before fix (the passing one is the auth-gate regression guard); stale-overwrite test fails when the save route is reverted to the old call.
- PR #50 and PR #51: deployed; read-only smoke verified on both releases (section 2).
- `aio-store` v7 deployed and boot-checked; `list_job_page` is confirmed in use (section 3c).
- The approved write checks PASSED on 11/17 before the release (section 3c). After the release of PR #53, the older-draft check passed again and the `get_job_by_draft` path was confirmed on production (section 2).
- Production changes made from this session: `aio-store` v6 → v7; the app release `dpl_4vhEWVZSwNqnF3eeF3XKjPM4k55m`; one unchanged save of the team's own 11/13 article; one synthetic article (one paid generation) with its own edit save, later saved once more unchanged by the post-release check. No WordPress post. No customer article changed. No message to Aizawa (draft only).
- 2026-11-24: PR #58 and PR #59 are released (section 2). The local session that released PR #59 changed production only by that app release: no WordPress post, no production DB query, no message to Aizawa (the reply is a draft).
- 2026-12-15: PR #63 is released (section 2). The session changed production only by that app release: no paid generation, no WordPress post, no production DB query. Its only messages to Aizawa were comments on their request document, posted on the owner's instruction: the 7 answers before the release, and the release notice at 16:09 JST (section 0).
- 2026-12-16: the branch `claude/dec16-natural-score` is not merged and not released. The session that made it changed nothing on production: no paid generation, no env var change, no production DB query, no WordPress post, no message to Aizawa. The scores before and after (section 3g) come from local copies of the stored articles, kept outside this repository.
- 2026-12-25: PR kotakase2022-jpg/aio#72 is released (section 2). Apart from that release, the session changed nothing on production: no paid generation, no production DB query, no WordPress post, no message to Aizawa.

## 6. Known Issues
- Local file store on Windows (not used in production): two jobs that write at the same moment can fail with `EPERM` on the rename in `local-store.ts`. Seen once in a local check on 12/25; code not changed by that branch.
- The in-app preview shows lists without their bullets, because the CSS reset of the app removes them and `.article-preview` does not set them again. The exported HTML is not affected. Older than the 12/25 branch, not changed.
- Gateway window: resolved by `aio-store` v6 (`list_job_page`), confirmed in use on 11/17.
- Accepted by the owner as known limitations (11/17): the late-write duplicate window and the browser clock jump (sections 3b and 7). A full guard needs a save-RPC migration; a follow-up task was suggested.
- Security, separate task (owner, 11/17): `src/app/api/demo-auth/route.ts` accepts a default code committed in this public repository when `DEMO_ACCESS_CODE` is unset. The owner confirms the production `DEMO_ACCESS_CODE` holds a strong, non-default value (sets it and redeploys if not), then the fallback is removed. Production specifics are reported to the owner directly, not in this public repository.
- Log sync on save/post beyond the 100 most recently updated jobs: fixed in PR #53 and released on 11/17 (v7 + app); the new path is confirmed on production.
- Dependencies, `npm audit` on 2026-12-15 after PR #66 (before it: 1 critical and 11 moderate):
  - Dev-only: 0. PR #66 updated, within the existing ranges (only `package-lock.json` changed):
    - cross-spawn 7.0.6 → 7.1.2: GHSA-ghv9-86vm-4v8m (critical), GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f (high). Windows argument escaping through `cmd.exe`; only eslint's `--inspect-config` and `--env-info` use it.
    - typescript-eslint 8.72.1 → 8.76.0, which brings minimatch 10.2.6 → 11.0.13: GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4 (moderate).
  - Production: 4 moderate, all one chain: cheerio 1.2.0 → cheerio-select 2.1.0 → css-select 5.2.2 → css-what 6.2.2 (GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff). Not updated:
    - Only css-what 8.1.0 has the fix, and it is ESM-only since 8.0.0. No released cheerio or cheerio-select accepts it: cheerio-select 2.1.0 (2022, the latest) asks for css-what ^6.1.0 and css-select ^5.1.0. Its main branch moves to css-what ^8.1.0 together with css-select 7, domhandler 6 and domutils 4, but that is not released.
    - Not reachable in this app: all three need an untrusted selector passed to css-what's `parse()` or `stringify()`. Every cheerio selector in `src/` is a fixed string in the code. Article HTML and fetched pages are parsed by parse5 and htmlparser2, not css-what.
    - `npm audit fix --force` would install cheerio 0.22.0 (2016). That is a downgrade: it keeps css-what 2.1.3 (GHSA-2xp8-p559-r942) and adds 4 high advisories (lodash.pick, nth-check). Do not run it.
    - An `overrides` entry that forces css-what 8.1.0 clears `npm audit`. In an isolated copy it passed typecheck, all 715 tests and the build; E2E was not run. It is outside the ranges that cheerio-select and css-select declare, and no upstream release ships that combination, so it was not adopted. It stays an option for the owner.
    - Revisit when cheerio releases a version on css-what 8.1.0 or later: update cheerio and run the quality gate. The article HTML tests (`article-sources`, `draft-html`, `article-table-style` and others) cover the selectors.
  - GitHub Dependabot on main before PR #66: 6 open alerts. High 2 (cross-spawn), medium 4 (minimatch 2, css-what 2). Dependabot then had no alert for GHSA-ghv9-86vm-4v8m or GHSA-2xp8-p559-r942, which npm audit lists. They are fixed in the same versions as the alerts it showed: cross-spawn 7.1.0 (done) and css-what 8.1.0 (not done).
  - After the merge (checked 12/17 00:15 JST): the cross-spawn and minimatch alerts are closed. 3 css-what alerts are open, all on the cheerio chain left as it is: GHSA-4x64-245j-54h4, GHSA-9j36-46c5-8qff and, now listed too, GHSA-2xp8-p559-r942.
- The other Vercel account used first has no two-factor authentication (CLI warning). Its three tokens created for this release are unused now and can be revoked; the `kotakase2022-jpg` token saved on environment `aio` should be revoked when no longer needed.
- WordPress post requests have no client timeout (existing reservation prevents duplicates).
- WordPress errors:
  - Before PR #61, a 403 from the site appeared only as 「WordPressカテゴリーの検索に失敗しました。」 (section 3e).
  - PR #61 adds hints for 401 and 403 (released 11/24 20:12 JST).
  - Other statuses still show only the failed step and what the site said.
  - 保存 does not check the credentials, so a wrong Application Password shows up only when 投稿先 loads or when posting.
- The WordPress connection lives only in page state. After a reload the user enters the Application Password and presses 保存 again. 投稿先 loads only after 保存 or 「再読み込み」.
- Compare-and-set protects against delays after the server reads the revision, not before.
- Unverified in this session: Codex history, the Windows working tree, production version and data counts, the customer Google Doc.
- Earlier items still open: shared demo auth (no per-user isolation), human source review, 11/13 pending own records cleanup (below).
- PR #63 (released 12/15, section 3f):
  - CodeRabbit did not review the last two commits (`44ea0dd`, `42524d4`). Their tests fail on the previous code, and the quality gate and CI passed.
  - The inline table styles survive the classic editor and a Custom HTML block. A visual paste into the block editor may turn the table into a table block and drop the styles. Not checked on Aizawa's site.
  - The production `OPENAI_TEXT_MODEL` was not checked. The prompt changes were checked with mocks only; no paid generation was run.
  - The quality check id `repetitive-necessity-phrasing` is renamed `repeated-expression`. Stored drafts do not keep check ids (the UI recomputes them), so nothing needs migrating.
  - The source-name hint matches the listed sources only. A name of an unlisted competitor in the body is not found.
  - The editor cannot remove a source from 参考資料・出典. Before 12/14 the list could not be changed at all.
- 12/16 branch (section 3g):
  - `answer-first` is easier to pass: an intro of 80 or more visible characters before the first heading passes unless its first sentence holds a generic opening phrase. Whether the intro answers the reader is not judged.
  - `section-specificity` no longer looks at the kind of detail, so a long section without substance passes it. Other checks still look at the wording, for example `generic-phrases` and `repeated-expression`.
  - The prompt still asks for a 「〜とは〜を指します」 definition in the first paragraph and for concrete signals in every H2/H3. Out of scope (section 3g, item 1).
  - On the workstation, under heavy load from other projects, two full runs had 5 s timeouts in integration tests that use the temp folder (`generation-logs-pagination`, `generation-job-runner`, `generation-job-completion`). They do not import the changed code. The third full run passed (section 9). Not changed.

## 7. CodeRabbit Review
- PR kotakase2022-jpg/aio#50, review of `8344f5e`: 5 actionable comments.
  - Fixed: inherited `VERCEL` could split the E2E seed/read store (`VERCEL: ""` in webServer env); a 2xx response with an unreadable body is now an unconfirmed outcome; refresh assertions now wait for the `limit=` refresh response before counting rows.
  - Intentionally not adopted in this PR (recorded on the threads): (a) a stale request delayed *before* the server reads the revision can still win: not only after the 60 s timeout but also on a quick retry after an early connection drop if the old request starts processing late (an earlier "only >60 s delay" statement was wrong and was corrected after CodeRabbit's reply); concurrent editing from several screens stays last-writer-wins as before this PR; (b) concurrent *first* saves of a draft that has no stored row are not create-only (legacy drafts without a canonical row only). Both need client base-revision tracking plus a request ID and/or an RPC change (migration). Follow-up recommended.
- Re-review requested with `@coderabbitai review` after the rate limit reset (09:07 UTC): review of `8344f5e..0585dbb` raised 2 Minor findings, both fixed in the next commit: the smoke now rejects duplicate IDs inside the first page too, and a refresh of more than 100 listed logs reads the range page by page (≤100 per request) instead of dropping the oldest entries.
- PR kotakase2022-jpg/aio#51 (follow-up), review of `c796ef9`: 6 inline + 2 outside-diff findings (1 Major). All verified as real and fixed in `32409be` and the next commit:
  - (Major) a 5xx status read removed the stored job ID and re-enabled duplicate starts. Now 5xx is retried and keeps the ID; 404 still clears it.
  - A failing manual re-check keeps the ID while the job could still be generating: 7 min from start, past the 300 s worker budget and the 6 min server expiry. After that it releases the ID with guidance. Changed after CodeRabbit's follow-up reply on the thread.
  - The worker itself also enforces the 6 min deadline: `assertGenerationJobActive` runs before every step, including right before saving. Outside Vercel nothing stops the request at 300 s, so a job past its deadline fails without saving an article (integration test). It is checked once more, synchronously, right before the save call.
  - Remaining (CodeRabbit, awaiting the owner's decision): a save request that itself stalls for more than 1 minute could land after the browser released the ID, adding one late draft (no overwrite).
    - On Vercel the worker runs in `after()` within `maxDuration = 300` and never makes the completion write after it is stopped. A late in-flight save there only leaves an unlinked draft row (the existing "orphan draft" issue).
    - A completion update sent just before the stop and applied after 7 min could still show a second article. This needs that late write plus 5xx status reads for 7+ min plus a new start.
    - Outside Vercel, a save stalled for more than 1 minute is enough.
    - A full guard needs the deadline inside the save RPC transaction (migration).
  - The primary button now stays enabled for a re-check when the form was never restored.
  - Overlapping refreshes keep the requested range.
  - The article smoke has no access-code fallback.
  - The older-draft check bounds page loads by the listed pages and takes no screenshot.
  - Doc fixes: page to the end; the rollback target of the follow-up release is `dpl_3TyMQRKm6Z63o55mPRoysRvKnSKu`.
  - CodeRabbit was rate-limited after `32409be`; a re-review of the final head is requested when the limit resets.
- PR #51, CodeRabbit review of `a61adaf` (after the rate limit reset): 4 inline and 2 outside-diff findings.
  - The worker deadline now counts from job creation (the browser hold starts later), so a late worker start gets no extra time.
  - The overlapping-refresh E2E tests now wait until the held answers are delivered and handled.
  - The older-draft check also blocks a save whose stored body the save route would rewrite when sanitizing.
  - Docs: the SSO-protected stage step (inspect + `vercel curl` 401 + recorded decision), and a direct post-deploy check that `list_job_page` serves the list (function version + 200s, no 400 `Unsupported gateway action.`).
  - Also awaiting the owner, as part of the same residual-risk decision: a forward jump of the browser clock during a 5xx outage could end the 7 min hold early (CodeRabbit). A full guarantee needs server-side control of the save (migration).
  - Not changed, left for the owner: remove the default demo access code from `src/app/api/demo-auth/route.ts` and reject login when `DEMO_ACCESS_CODE` is unset. A valid security finding, but if production relies on the default it would lock everyone out. The owner asked to set the access-code topic aside.
- PR kotakase2022-jpg/aio#53: CodeRabbit review of `2aa463d` after the rate limit reset: no actionable comments, merge risk minimal.
- PR kotakase2022-jpg/aio#58: 4 findings fixed in `935a66c` before the merge (types without title and editor excluded, keys starting with `_` allowed, why a type may be missing, wording of unverified items). After the release CodeRabbit added that a missing `supports` still passed; fixed in PR #59 `8b93cfc` and answered on the thread.
- PR kotakase2022-jpg/aio#59, review of `8b93cfc`: 3 Minor findings, all fixed in `06e283b`, threads answered and resolved: the post error was not tied to its draft, the alert could be added off screen, the reply draft suggested deleting categories/tags that may be in use. The incremental review of `06e283b` was rate limited at first.
  - Re-review of `8b93cfc..1290d80` (requested 06:37 UTC, finished 06:43 UTC): 2 inline and 1 outside-diff Minor findings, all in docs, fixed in the next commit. No finding on the code.
    - 0 rows in `wordpress_posts` do not show that WordPress has no post: WordPress creates the post before it sets terms, so a 4xx at that stage leaves the post. The record, this file, the session handoff and the reply draft now say that the WordPress side is not verified, and the reply asks to check 投稿 drafts before posting again.
    - The release helper in the session handoff: `promote` exits non-zero on an HTTP error, and the rollback step checks `alias` afterwards.
  - Merged after CI PASS on `9398baa`. CodeRabbit did not review `9398baa` itself (rate limit: 1 review per hour); that commit only applies its suggestions.
- PR #61 (401/403 hints and the evening retest record):
  - Review of `8c22287` (docs only): 2 Minor findings, both fixed in `a6fdd58`.
    - Say the cause is inferred, not that the app has no defect.
    - Keep a check of 投稿 drafts before posting to コラム again, because the morning attempt is not verified. Aizawa cannot see 投稿, so the site's developer is asked to check.
  - `59092ef` and `a6fdd58` were first rate limited. A review was requested again at 09:56 UTC and finished at 10:02 UTC with 2 findings on `readWordpressError`, both fixed in the next commit:
    - Minor: markup was removed from every error detail, which could cut text such as 「<0 または >100」 out of a 400 message. Markup is now removed only after a 401/403 hint, and other failures keep the site's message as it is.
    - Major: `/<[^>]*>/g` is quadratic on a long body without `>` (64 KB took seconds). It is replaced by a single linear pass, and the site's message after a hint is cut to 300 characters.
    - Each finding has a test that fails on the previous code.
- Codex GitHub review: not performed on #50, #51, #53, #58 or #59 (usage limit); no credits added.
- PR kotakase2022-jpg/aio#63 (12/14 Phase 1, opened 12/15):
  - Codex GitHub review of `849673e`: 1 finding (P2), fixed in `40be52b`. After a source heading, every paragraph with a link moved to 参考資料・出典. A closing sentence such as ご相談は…お問い合わせ…から受け付けています。 therefore left the copied HTML and the posts, and only its link text was listed. Now only source entries move (section 3f). The 3 new tests fail on the previous code.
  - CodeRabbit review of `849673e` (finished after `40be52b` was pushed): 1 Major and 4 Minor findings, all real and fixed in the next commit. Each has a test that fails on the previous code.
    - Major: a paragraph or list item with a sentence after its link (資料Aは2026年度分だけが対象です。) moved to 参考資料・出典. Mostly covered by `40be52b`; a note after a link may no longer hold a sentence end.
    - The 8-source cap applied to declarations too. A ninth source absorbed from the body lost its link, and an edited label of a ninth source went back to the old one. Now only the guessed fallback is capped.
    - The export re-added a URL whose fetch was unusable when a body source list linked it. It now leaves out the same URLs as the source list.
    - `abstract-noun-ending` matched 鍵になる in the middle of a sentence. It now matches only at the end.
    - Both style checks counted the titles in 参考資料・出典. They now skip that block.
    - CodeRabbit then replied in the Major thread: text between two links was still lost (資料Aは2026年度分のみ対象、資料B). Fixed in the next commit. The same commit keeps text that runs into a 参照ページ or こちら link (詳しくはこちら) and text before a linked label (2026年度分は資料A). The 6 cases fail on the previous code; 2 more tests guard the accepted formats.
    - CodeRabbit then replied again in the same thread: a condition after a separator before こちら moved into the source list as that link's label (資料A、対象は2026年度分のみ（こちら）). Fixed in the next commit: between two links, and before こちら, only a clear label form is read as a label. The same commit keeps a line that no link takes as its label (資料A<br>2026年度分のみ対象). The cases fail on the previous code.
    - Codex review of `7ef9895`: 1 finding (P2), fixed in the same commit: 中小企業庁：<a>資料名</a> lost its publisher when moved. A publisher written before a linked title now stays with it; a lead-in such as 出典： does not count.
    - CodeRabbit re-review of `7e5fcb1` (requested at 14:53 JST): 1 Major, 4 Minor and 1 outside-diff finding, all real and fixed in the next commit. Each has a test that fails on the previous code.
      - Major: after a source heading, any short line with 参考 or 出典 counted as a note on the list and was removed (参考資料は申請時に提出しないでください。). Now only stock lines that introduce the list are removed.
      - The sources of a section that stayed in the body (a sub-heading came after its links) were still returned when another section moved, and generation added them to sources. A section now adds its sources only when it is removed.
      - Label reading split lines only at `<br>`, so a note in the first paragraph of an entry became part of the next label. Paragraphs and blocks now split lines there too, and source-code line breaks are spaces, so a publisher on its own source line is kept.
      - Before a first 参照ページ link, a condition was read as the label and moved (対象は2026年度分のみ（参照ページ）). Every generic link now needs a clear label form.
      - A 「／」 between two sources became part of the second publisher (／金融庁). Both label readers now drop the same leading separators.
      - Outside the diff: `generic-phrases` and `verbose-ai-phrasing` counted source titles in the block (3 titles with 一般的に failed the check). They now skip the block.
    - Found while checking the same code after `44ea0dd`: a list number written before a label (1. 中小企業庁「…」) became part of the publisher. Fixed in the next commit, with a test that fails on the previous code.
    - Merged at 15:44 JST on 12/15 without a CodeRabbit review of `44ea0dd` and `42524d4`: the owner asked to release without waiting for its hourly limit. CI PASS on `42524d4`; no review thread was open, and Codex left no comment on those commits.
- PR kotakase2022-jpg/aio#66 (dependency audit): CodeRabbit reviewed `d255f13` (the range `2e6eaad..d255f13`) and had no actionable comments.
  - When the PR opened at 16:38 JST on 12/15, CodeRabbit had used up its free reviews. It was asked again with `@coderabbitai review` at 21:48 JST, and the review finished at 21:51 JST.
  - `package-lock.json` was not reviewed. The review summary lists it as ignored by the path filter `!**/package-lock.json`. That filter is not in `.coderabbit.yaml`, so it is a default of CodeRabbit. The review read `AI_HANDOFF.md` only.
  - The Codex review of `0351475` (16:39 JST) had no findings.
  - CodeRabbit review of `e27b9e1` (12/16 22:00 JST): 1 Minor finding. This record had said that `.coderabbit.yaml` excludes `package-lock.json`, which was wrong. Fixed in the next commit (the item above). The Codex review of `e27b9e1` had no findings.
  - CodeRabbit resolved its thread itself after `8ded861`, the fix. It did not review `8ded861` (rate limit). Merged as `c3591c0` on 12/17 at 00:14 JST, after CI PASS on `8ded861`.
- PR kotakase2022-jpg/aio#67 (12/16 branch `claude/dec16-natural-score`): CodeRabbit had not reviewed it when the PR was opened (12/16 22:19 JST, rate limit).
  - Review of `44f9e5f` (12/17 00:26 JST), 3 Minor findings, all fixed in `e23fcac` (12/22):
    1. `answer-first` read an H1 in the body as the intro. The intro is now read without the H1, with a test.
    2. `section-specificity` counted the titles of H3s as text of the H2 above them, so a long H3 title could hide a thin section. Only their text is counted now, with a test.
    3. Reverting the model by promoting the previous deployment alone leaves `OPENAI_TEXT_MODEL` switched. The rollback in section 3g now sets the env var back too.
  - Review of `e23fcac` (12/22 18:45 JST), 1 Minor finding, fixed in `3e11c22`: the answer-first wording, the generic-opening checks and the first-party opening check read the first 420 characters with an H1 in the body. They now read them without the H1 (CodeRabbit noted it predates the PR), with a test.
  - CodeRabbit did not review `3e11c22` (rate limit: free OSS reviews used up). The two open threads were resolved after their fixes. Squash-merged as `1f8bfa0` on 12/22 at 18:51 JST, after CI PASS on `3e11c22`, as part of the release the owner asked for on 12/22.
- PR kotakase2022-jpg/aio#68 (12/22 branch `claude/dec22-key-takeaways`, section 3h), opened 19:42 JST.
  - Review of `a38c132` (19:51 JST), 2 Minor and 1 Major finding, all fixed on the branch with tests that fail on the old code:
    1. Minor: with the 要点 list after the first paragraph of a body without H2/H3, `answer-first` read only that paragraph as the intro. The opening checks now read the article without the 要点 section.
    2. Minor: a `aio-key-takeaways` block written by the model stopped the placement, so it stayed where the model put it. It is now removed and the list placed by the setting.
    3. Major: replacing an AI-written author section (uploaded portrait) matched from the first `<section>` of the body, now the 要点 section, to the author heading, so the preview, copy and export lost the body in between. The match now starts at the section that holds the heading.
  - Review of `2275252` (20:58 JST): it resolved findings 1 and 2. 2 new Minor findings, fixed on the branch with tests that fail on the old code:
    1. The structure-fit checks still read the 要点 list, so a textbook article with no list of its own passed on it. They now read the article without it.
    2. The fix of finding 3 above stopped matching an author section with a child section before its heading, so an old portrait stayed next to the new one. The section is now found by nesting (section 3h), which also keeps the body when one section wraps the whole article.
  - CodeRabbit did not review `6553a7a`, the fix of those two (rate limit). The three open threads were resolved after their fixes. Squash-merged as `ea3d4a0` on 12/22 at 21:06 JST, after CI PASS and a local `npm run quality` on `6553a7a`, as part of the release the owner asked for on 12/22.
- Separate review (Claude Code subagent, 12/22 21:57 JST) of `3e11c22` and `6553a7a`, the two commits CodeRabbit did not review: no regression; four edge cases. PR kotakase2022-jpg/aio#70 (branch `claude/dec22-review-followups`) fixes 1, 2 and 4 with tests that fail on `main`, and leaves 3:
  1. When the author heading sits in a section that wraps the whole article, the fallback removal ran past the wrapper's `</section>` and removed what followed it (a CTA, for example). It now stops at `</section>` too.
  2. A wrapper whose first heading is the author heading was removed whole, with the article (as before `6553a7a`). A heading of the author heading's level or higher after it now marks it as a wrapper.
  3. An author heading in a child section of its own (`<section><section><h2>この記事の執筆者</h2></section><div>…</div></section>`) removes only that child, so the old portrait stays (as before `6553a7a`). Not fixed: the first fix (`4fa3bf4`) went up to the section around it, and CodeRabbit (Major) and the Codex review both found that this removes article text when that section also holds the article. The next commit reverted it, with a test of their case.
  4. `opening-heading-angle` read the H1 as part of the intro, unlike the other opening checks after `3e11c22`. It now reads the intro without the H1 and the 要点 list.
  - Review of `4fa3bf4` on PR #70 (22:02–22:10 JST): the Codex review (P1) and CodeRabbit (1 Major, 1 Minor) on fix 3, as above. The Minor (an HTML comment or an empty element next to the heading defeated the "only the heading" test) concerned the same code and went with it. Each change left in the PR now removes less than `main` does.
  - Review of `3b532e9`, the revert: the Codex review had no findings (22:15 JST); CodeRabbit skipped it (rate limit). Both threads were resolved after the revert. Squash-merged as `132cf51` at 22:22 JST after CI PASS on `3b532e9`; `npm run quality` passed on `4fa3bf4` (unit 747, contract 15, E2E 91, build), and lint and unit 747 on `3b532e9`.
- PR kotakase2022-jpg/aio#72 (branch `claude/dec25-takeaways-spacing-timeout`, section 3i), reviews of `a387e38` on 12/25: the Codex review had no findings; CodeRabbit had 3 Minor findings. All three were real and are fixed in the next commit, with tests that fail on `a387e38`:
  1. A link that the editor had put on the former title 「要点」 was lost in the export, and with it a source that is linked only there. The default title is now replaced only when the heading holds nothing but its text.
  2. An upload that succeeded after it was given up left an image in the storage that belongs to no article. It is now deleted, without making the article wait.
  3. When the wait before a repeated OpenAI request took longer than planned, the request could start with less than 60 s left. The time is now checked again after the wait.
  - Reviews of the fix `a1d272d`: the Codex review had no findings. CodeRabbit did not review the commit (hourly limit); in the threads it accepted fixes 1 and 2 and added that an image also stays when its deletion fails (section 3i). All three threads are resolved. The owner decided not to wait for another review.

## 8. Optional Bugbot Findings
- Status: Not run.

## 9. Verification Results
- 12/25 (branch `claude/dec25-takeaways-spacing-timeout`), local Windows session:
  - Final tree with ① ② ③: typecheck, lint and integrity (69 files) PASS; 63 files / 784 tests PASS; contract 15 PASS; coverage S/B/F/L 89.64/81.38/93.73/90.32%; build PASS; E2E 92/92 PASS. The E2E tests ran in six parts at the same time, each with its own server and data folder.
  - ① ②: the changed expectations and the new export tests fail on the previous code. The new author-section case fails without the change in `findSectionOfHeading`.
  - ③: the time limit tests and the deadline tests of the OpenAI client were written first and fail on the previous code. With any one of nine parts of the change undone or altered (deadline of the text, deadline of the images, limits, time for the upload, message and others), at least one test fails.
  - ③ in real time, on a local production build with a real browser and a stand-in for OpenAI that never answers an image request:
    - No image finished: the article was saved 270.0 s after the job was created and was on the screen 2 s later, with the reason and the note about 「画像のみ再作成」. That button then made both images.
    - One of two images finished: the article was saved after 270.0 s with that image, and the message named the other one. 「画像のみ再作成」 made both again.
  - Late uploads, on a real local server with shortened limits and a stand-in for the storage gateway: a generation and 「画像のみ再作成」 both gave up a slow upload in time, and its image was deleted as soon as the upload ended.
  - ③ not checked: Vercel, and real OpenAI response times (no paid generation was run).
  - Nine articles saved locally (five production jobs, four gpt-6.3-astra trials), exported by the code of `main` and by the branch: apart from the new styles and the 要点 title, every byte is the same, and exporting the result again changes nothing.
  - Rendered in a page that imitates the described theme (numbered H2s, no top margin for an H2 inside a section): the space above FAQ, author and sources goes from 16px to 40px, the same as the other headings, and 要点 is no longer numbered. With a theme that keeps the margin it stays at 57px, not doubled. At a width of 375px nothing overflows.
  - Every CSS property used is in the list that WordPress core keeps in post content (`wp-includes/kses.php`, checked on 12/25).
  - Not checked: Aizawa's own site.
- 12/22 (PR #67 and PR #68), this session:
  - PR #67 head `3e11c22`: lint, typecheck, unit 729 PASS; CI PASS.
  - PR #68 at `7afdd92`, before main was merged in: `npm run quality` (`E2E_PORT=4394`) PASS (integrity 67 files, unit 733, contract 15, coverage, E2E 91, build).
  - PR #68 head `6553a7a`: `npm run quality` (`E2E_PORT=4395`) PASS (integrity 67 files, unit 743, contract 15, coverage S/B/F/L 89.3/80.88/93.47/89.95%, E2E 91, build); CI PASS. Each test added for a CodeRabbit finding fails on the code before its fix.
- 2026-11-16, this session only: baseline before changes 55 files / 598 tests, E2E 59/59. Final tree: typecheck/lint/integrity (64 files) PASS; 58 files / 622 tests PASS; contract 15 PASS; coverage S/B/F/L 87.95/79.76/92.98/88.61% on the last run (about ±0.1 pt run-to-run on identical code); Chromium PC E2E 77/77 PASS (59 existing + 18 new; the first full run of the final tree had one failure of the known favicon-abort flake, the re-run was 77/77); build PASS (19 routes).
- Intermittent pre-existing E2E failures seen in two earlier full runs (tests unchanged): `legacy fixed authentication cookie cannot bypass the login screen` (favicon `net::ERR_ABORTED` during redirect; reproduced 2/20 on untouched main `1077edc`) and `user can stop an in-progress generation job from the primary CTA` (asserts the cancel counter right after click; 20/20 in isolation on both main and branch). CI uses `retries: 1`. Worth a separate test-robustness fix.
- Follow-up after CodeRabbit (`32409be`): full gate PASS again (625 tests, contract 15, coverage 88.01/79.87/92.99/88.66%, E2E 81/81, build PASS). The final commit adds 1 more E2E (reload re-check without form input). Its gate result is recorded in the PR.
- Follow-up branch (self-verification fixes), 2026-11-16, this session: typecheck/lint/integrity (64 files) PASS; 58 files / 625 tests PASS (+3 net: 4 new gateway tests, 1 test now models the old gateway); contract 15 PASS; coverage S/B/F/L 88.04/79.91/93.11/88.69%; Chromium PC E2E 79/79 PASS (77 + 2 new); build PASS. The new tests fail on the previous code. One full run hit the known `user can stop an in-progress generation job` race (30/30 in isolation): the test asserted the cancel counter before the routed request was counted. It now waits for the count and still requires exactly one cancel at the end (not weakened).
- 11/17 (PR #53), this session: typecheck / lint / integrity (64 files) PASS; 58 files / 636 tests PASS; contract 15 PASS; coverage S/B/F/L 88.35/80.23/93.05/88.97%; build PASS; E2E first full run 82 passed / 1 failed (the known favicon-abort flake), second full run 83/83 PASS. CI PASS on both PR heads.
- 11/24 (PR #58), this session: typecheck / lint / integrity (65 files) PASS; 59 files / 646 tests PASS; contract 15 PASS; E2E 85/85 PASS (the first full run had the known favicon-abort flake); build PASS; CI PASS.
- 11/24 (PR #59 at `06e283b`), this session: typecheck / lint / integrity (65 files) PASS; 59 files / 647 tests PASS; coverage S/B/F/L 88.41/80.48/93.03/89.08%; contract 15 PASS; E2E 89/89 PASS (build run by the E2E web server); CI PASS. The 3 new E2E tests and the new integration test fail on the previous code.
- 11/24 (PR #59 at `9398baa`, docs only on top of `06e283b`), local Windows session: lint / typecheck / integrity (65 files) PASS; 59 files / 647 tests PASS; contract 15 PASS; CI (typecheck, lint, tests, E2E, build) PASS; the Vercel production build PASS. E2E and coverage were not run on the workstation.
- 11/24 evening (PR #61, 401/403 hints), local Windows session. These ran with the project config on the workstation (bundled Chromium, no local override):
  - After the CodeRabbit fixes, `npm run quality` PASS in one run (217 s):
    - typecheck, lint and integrity (65 files);
    - 59 files and 654 tests; contract 15;
    - coverage S/B/F/L 88.56/80.62/93.30/89.17%;
    - E2E 90/90;
    - build.
  - These fail on the previous code:
    - the 7 new integration tests (5, plus 2 for the CodeRabbit findings);
    - the updated 401 integration test;
    - the new E2E test.
  - Two contract tests were updated to the new detail. The alt-text 403 mock now carries the `code` and `data` that WordPress sends.
- 12/14 (Phase 1 branch), local Windows session, with the project config (Chrome channel):
  - Baseline on `5a57432` before the changes: 59 files and 654 tests PASS.
  - Final tree: `npm run quality` PASS in one run:
    - typecheck, lint and integrity (67 files);
    - 61 files and 693 tests; contract 15;
    - coverage S/B/F/L 88.89/80.09/93.32/89.62%;
    - E2E 91/91;
    - build.
  - Two text changes landed while that run was going (the quality regeneration instruction and the `reference-info-digestion` detail). The affected unit files (187 tests) and the three E2E flows that read those texts or the new editor were run again on a build made after them: PASS.
  - The first full E2E run had one failure: the expectation of the old 「各セクションの濃さ」 guidance (… 費用、期間、出典). The guidance now ends in 条件, because the body should not carry sources; the expectation was updated, not removed.
  - Changed expectations are the intended spec changes only: the new 参考資料・出典 format, competitor articles left out, usage notes not printed, 重要です and similar no longer generic, the renamed check id. No test was skipped or deleted.
  - A rendered sample of the export (PC width and phone width) was checked by eye: header row, borders, alternating rows, horizontal scroll on the phone, 「よくある質問（FAQ）」 and the 参考資料・出典 lines.
  - Not run: a paste into a real WordPress editor, a paid generation with the new prompt, CI.
- 12/15 (PR #63), local Windows session, with the project config:
  - `npm run quality` PASS in one run on `849673e`: 61 files and 693 tests; contract 15; coverage S/B/F/L 88.89/80.09/93.32/89.62%; E2E 91/91; build.
  - After the Codex fix (`40be52b`), `npm run quality` PASS again in one run: 696 tests; contract 15; coverage 88.88/80.02/93.36/89.69%; E2E 91/91; build.
  - After the CodeRabbit fixes, `npm run quality` PASS again in one run: 702 tests; contract 15; coverage 88.91/80.08/93.39/89.70%; E2E 91/91; build.
  - After the fix for text between two links, `npm run quality` PASS again in one run: 705 tests; contract 15; coverage 88.93/80.21/93.39/89.71%; E2E 91/91; build.
  - After the fixes for the condition before こちら, link-less lines and the publisher before a linked title, `npm run quality` PASS again in one run: 708 tests; contract 15; coverage 88.98/80.35/93.42/89.78%; E2E 91/91; build.
  - After the fixes for the CodeRabbit re-review of `7e5fcb1`, `npm run quality` PASS again in one run: 714 tests; contract 15; coverage 89.24/80.65/93.43/89.91%; E2E 91/91; build.
  - After the list-number fix, `npm run quality` PASS again in one run: 715 tests; contract 15; coverage 89.24/80.65/93.43/89.91%; E2E 91/91; build.
  - CI on the PR head `42524d4` PASS (typecheck, lint, tests, E2E, build). Production checks after the release are in section 2.
- 12/15 (dependency audit, PR #66), local Windows session, with the project config (Chrome channel) and `E2E_PORT=4391`:
  - `npm run quality` PASS in one run on the updated lockfile: typecheck, lint and integrity (67 files); 61 files and 715 tests; contract 15; coverage S/B/F/L 89.24/80.65/93.43/89.91% (the same as the final tree of PR #63); E2E 91/91; build.
  - `npm audit`: 1 critical and 11 moderate before, 4 moderate after (the cheerio chain). `npm audit --omit=dev`: 4 moderate before and after. Every changed lockfile entry is `dev: true`.
  - The css-what override check (section 6) ran in a copy outside the repository. There `openai-live-artifacts` failed once only because the copy sat inside the OS temp folder, which that helper accepts as an artifact folder. With TEMP pointed elsewhere, all 715 tests passed.
  - CI on the PR head `d255f13` PASS (typecheck, lint, tests, E2E, build). CI on the merged head `8ded861` PASS too.
- 12/16 (branch `claude/dec16-natural-score`), local Windows session, with the project config:
  - Before the changes, `2e6eaad` has 715 tests.
  - Final tree: `npm run quality` PASS in one run:
    - typecheck, lint and integrity (67 files);
    - 61 files and 726 tests (715 and 11 new); contract 15;
    - coverage S/B/F/L 89.25/80.67/93.43/89.92%;
    - E2E 91/91;
    - build.
  - That was the third full run of the same tree. The first two failed only in integration tests that use the temp folder and do not import the changed code: 1 test, then 6 (5 s timeouts, and one `ENOTEMPTY` while removing the temp folder). Other projects' dev servers and test runs were loading the workstation then. Run alone, `generation-logs-pagination` failed once (2 tests) and then passed twice. No test was changed for this.
  - 10 of the 11 new unit tests fail on the previous code (the source files of `2e6eaad` swapped in, then restored). The 11th (a short intro, or one that opens with 近年) passes on both: it guards the edge of the new rule.
  - The E2E flow 「editing the title to a generic label updates the quality checklist」 reads the texts of `answer-first` and `section-specificity`. Its expectations were updated to the new texts, not removed.
  - Scores before and after: section 3g.
  - Not run: a paid generation with the new prompt.
  - After `main` with PR #66 was merged into the branch (12/17): `npm ci`, then lint, typecheck, integrity (67 files), 726 tests and contract 15 PASS. E2E and the build are left to CI on the PR.
- Details and the list of new E2E flows: `docs/aizawa-nov16-followup.md` §検証 and §「11/17 厳密な自己検証」; for 11/24 `docs/aizawa-nov24-wordpress-destination.md` §検証.
- E2E ran with the container's Chromium rev 1243 through the git-ignored `.verification-files/playwright.local.config.ts` (project config targets the Chrome channel locally / bundled Chromium in CI). CI result must be checked on the PR.

## 10. Next Recommended Action
0. 12/25 (section 3i): PR #72 is released (section 2). The reply to Aizawa is drafted for the owner and not sent. Watch whether articles are saved without images often: then the text or the images take too long, and the time per step is worth storing.
0. 12/22 (section 3h): PR #67, the switch to gpt-6.3-astra and PR #68 (要点 setting) are released (section 2).
   - The reply to Aizawa (the answers about 【要点】, the new setting and the model switch) was sent by the owner on 12/22.
   - Production since 22:23 JST: `dpl_FNfsdFzZZrLh3n8pRcdkd2ZE9CSB` (PR #70). Left on purpose: an author heading in a section of its own can show the author twice (section 3h).
   - Watch the first production jobs under gpt-6.3-astra for time (Vercel limit 300 s) and length. If they run too long, revert the model as in section 2.
   - Next candidates from Aizawa's 12/16 report are listed at the end of section 3g.
0. 12/16 (section 3g): Aizawa checked PR #63 (released 12/15) and still finds the Japanese unnatural. The owner decided on 12/17:
   - merge and release PR kotakase2022-jpg/aio#67 after the CodeRabbit review;
   - ask Aizawa before switching the production model to gpt-6.3-astra (`OPENAI_TEXT_MODEL`, then a redeploy; section 3g);
   - draft a reply to Aizawa, sent only after the owner approves it. Nothing has been sent about the 12/16 report.

   The next candidates are listed at the end of section 3g. The first is the prompt's 「〜とは〜を指します」 opening and its per-section quotas.
1. Send Aizawa the evening reply. It was given to the owner outside this repository and has not been sent. It withdraws the 投稿 check from Aizawa and asks the site side for two changes (section 3e). Current production: `dpl_CoBKoovqfFPb3uKmk4B4hqNbN9Dv` (PR #63); rollback `dpl_BgQns9d74GwbtDGfyRzF14eYeomX` (PR #61).
2. After the site side reports the changes, and the developer's check of 投稿 drafts (no leftover test article, or what was found), Aizawa (or the owner):
   - saves the connection again;
   - checks that 「投稿先」 lists コラム;
   - posts a 下書き.

   Read the production request log within an hour of that test (section 14). A 401 means the user or Application Password is wrong. If 403 continues, check other blockers such as a WAF or a security plugin.
3. The 401/403 hints of PR #61 are released (section 2). Checking the credentials on 保存 is not done. It is a possible separate task.
4. Access code: done by the owner on 11/17 (production value set, session secret rotated). Remove the code fallback in `src/app/api/demo-auth/route.ts` as a separate task (open PR #55 replaces the shared code with per-user login; review it separately).
5. Cleanup, with approval: the three own test articles in section 12. Revoke Vercel tokens that are no longer needed and the Supabase token if unneeded.
6. Dependency audit PR #66 (section 6): merged as `c3591c0` on 12/17; it needed no release of its own. When cheerio releases a version on css-what 8.1.0 or later, update it in its own PR.

## 11. Suggested Review Scope for Codex
- `listGenerationLogsPage` (three storage paths) and `decodeGenerationLogCursor` input validation.
- `presentCompletedSaveStep` read-time presentation only for completed + running.
- `saveDraftAgainstStoredRevision` conflict mapping and the UI split between definite errors (top banner) and unconfirmed outcomes (near the buttons).

## 12. Risk Notes
- Pending own records from 11/13, Supabase `npdyfhqugniuxfxpgngh` (unchanged, not touched in this session):
  - marker `AIO-RELEASE-SMOKE-08c3240b-9b01-40c6-a6ca-ad75ab7f0106`; job `454104b7-aacb-4d21-bb69-e502370c038d`; draft `62f62b95-057a-4f6a-9a5b-b523a6069e8e`.
  - marker `AIO-RELEASE-SMOKE-ab7832f3-8e5a-4418-bda5-95c825bf61c0`; job `4f8e7082-32c6-4b94-8664-f9b904a86173`; draft `675536f8-b7dd-44b8-8ba7-6f8b5c211d72`.
  - Both unpublished, image0. Delete only after confirmed approval and ID/marker checks.
  - On 11/17 the second one (job `4f8e7082-…`) was saved once without changes by the approved older-draft check (fields unchanged, revision advanced).
- Own record from 11/17 (approved synthetic generation): marker `AIO-RELEASE-SMOKE-ba2a0609-402e-432b-a7e5-90ccbd070399`; job `f9f6177c-d568-4a2d-bb2f-3868e2b2110f`; draft `dd20f96b-57c6-4896-a396-d753084abf53`. Unpublished, unposted, image 0; its body has one added verification sentence. Local artifacts in the ignored `.verification-files/AIO-RELEASE-SMOKE-ba2a0609-…/`.
  - Saved once more without changes by the post-release older-draft check (16:04 JST).
- The list order changed from update time to creation time (matches the displayed date column). Mention it to the customer.

## 13. Do Not Touch
- Secrets/env/token values; user-owned `output/`; existing production articles; WP publication; customer messaging.
- No force push, protection bypass, weakened tests, silent evidence deletion, cleanup-confirmation bypass, bulk data rewrite.

## 14. Notes for the Next Owner
- Windows uses npm.cmd/npx.cmd. In this Linux container Node 24 lives at `/opt/node24/bin`.
- `.verification-files/` is ignored and deploy-excluded. It holds the local Playwright override, run manifests (IDs and booleans only), the `aio-store` v5/v6 backups, and `*.local.mjs` copies of the production scripts that change only the browser launch (container Chromium + session proxy) or, for local runs, the target host.
- Previous release evidence: `docs/aizawa-nov11-followup.md`, `docs/adversarial-verification-2026-11-09.md`.
- Session handoff of 2026-11-24 (state, next steps, the REST release helper, the no-sign-in check, the local Playwright config): `docs/session-handoff-2026-11-24.md`. A new cloud container does not have `.verification-files/`; recreate the Playwright override from that file.
- GitHub GraphQL is not available from cloud sessions: list review threads with `GET /repos/{o}/{r}/pulls/{n}/ccr/review_threads`, resolve with `POST /repos/{o}/{r}/pulls/{n}/ccr/comments/{id}/resolve`. On the Windows workstation the `ccr/` routes return 404 and GraphQL works (`gh api graphql`, `resolveReviewThread`).
- Release from the Windows workstation (used for PR #59): the signed-in Vercel CLI 54 serves the REST calls of the handoff's helper through `vercel api` (beta), so no token is handled. Upload with `vercel deploy --prod --skip-domain` from a clean worktree with `.vercel/project.json` copied in, and without `--yes`: on an unlinked folder, `--yes` can let the CLI create a new project and connect the Git repository to it.
- Production request logs (Vercel Hobby) can be read back for only about one hour. Older ranges return `Response Error (400)`. Read them right after a customer's test:
  - Command: `vercel logs --project aio-article-generator --scope sl2026 --environment production --no-branch --since <ISO> --json`.
  - Print only the time, path and status. `--query` with a path matched nothing, so filter locally.
  - The WordPress routes return the site's own status code.
- WebFetch on the Windows workstation goes out through the owner's line in Japan (ipinfo: JP), so it is not an overseas vantage point.
- Husky hooks in extra git worktrees:
  - Where `core.hooksPath` is the relative `.husky/_`, which `npm ci` did not create in the worktree, they get no hooks. Run the hook commands by hand before committing and pushing.
  - On the Windows workstation (checked 12/16), `core.hooksPath` is the absolute `C:\Dev\repos\AIO\.husky\_`, so extra worktrees run the hooks: `hook:pre-commit` (lint, integrity) and `hook:pre-push` (lint, typecheck, integrity, tests, contract).
- `npm run test:integrity` misreads a test whose body (comments included) has an odd number of apostrophes and reports "does not appear to contain an assertion"; avoid `'` in comments inside tests. A regex literal with an odd number of `"` (for example `/ style="[^"]*"/g`) has the same effect; build it with `new RegExp(...)` instead.
