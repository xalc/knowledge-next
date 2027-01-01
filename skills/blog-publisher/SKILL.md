---
name: blog-publisher
description: Create, edit, illustrate, and submit Markdown blog drafts to a Knowledge Next site through Blog Publisher MCP or CLI. Use for turning conversations, notes, and technical practice into blog articles, including updates to existing posts and cover images. Authors review and publish in the site dashboard.
---

# Blog Publisher

Use for the user's Knowledge Next blog. Treat writing, illustrations, and remote draft submission as one workflow when the user requests an article for the blog.

## 1. Understand the article

- Identify the reader, their concrete question, the user's intended takeaway, and supplied evidence. Ask only when a material gap would change the article; otherwise proceed with a reasonable, stated assumption.
- Default to a technical essay with personal observations and concrete practice. Adapt to a tutorial, reference, or short note when the topic calls for it. Read [the editorial guide](references/editorial-guide.md) for voice, structure, and visual decisions.
- Use the current conversation, user-authorized materials, and relevant existing articles. Keep observed facts, interpretation, and unverified ideas distinct. Do not invent first-person experiences, opinions, metrics, quotes, or implementation details.
- Before drafting a new article, search `list_posts` with relevant keywords and tags and read close matches with `get_post`. Also check the intended slug with `get_post` before creating. The list API returns formal posts, not all unpublished drafts; if the author dashboard is already accessible, check its draft list for similar topics. If unavailable, acknowledge the limited search and use the slug check; do not claim complete duplicate coverage. A draft with the same slug requires explicit update intent.

## 2. Write and illustrate

- Use the Markdown frontmatter in [templates/post.md](templates/post.md). Give the article a specific title, meaningful description and tags, and a stable lowercase slug. Write to the chosen audience and let the subject determine length.
- Prepare one relevant cover by default for a new article. Prefer relevant user-provided or explicitly authorized assets; otherwise generate an original illustration when an image tool is available, as part of an article-writing request. Add body images or diagrams when they materially clarify a point. Respect explicit requests for text-only work or a different visual style. If no image tool or suitable asset is available, report the missing cover rather than silently omitting it.
- Inspect the actual image output, cropping, readability, content, and public suitability. Use supported local image formats (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`), at most 4 MB per image and 20 unique images per post including the cover. Keep files within the Markdown directory or its subdirectories; place body image references on separate paragraphs and give informative alt text. Set `cover` in YAML.
- Review title, opening, argument, Markdown formatting, links, conclusion, image choice, and any factual claims against the supplied evidence. Remove unsupported statements and unnecessary repetition. Review privacy for names, email addresses, locations, private links, screenshots, chat excerpts, unpublished project details, credentials, and identifying details of other people. Images are public as soon as uploaded; redact or ask before including sensitive material.

## 3. Preflight and save

- Use the configured `blog-publisher` MCP tools first when available; CLI is an equivalent supported entry point. Verify host connectivity through `list_posts` without exposing secrets. Hosts may inject credentials at process startup, so do not require the shell to expose them. Keep `AI_POST_TOKEN` in the host's local secret environment or equivalent secure storage, never in article files, checked-in configuration, arguments, or logs.
- A request to prepare or preview an article permits local writing. A request to submit or save a draft in the blog permits a remote draft write, including approved/generated article images; do not ask again for the same authorization. Only the author can publish through the dashboard. Clarify if remote write intent is ambiguous.
- Preflight a new article with `publish_post` and `dryRun: true` (CLI: `blog publish <file> --dry-run`). Preflight sends the Markdown to the configured site for validation, without uploading assets or saving data. Respect a user request for local-only preparation.
- For updates, read the target with `get_post` (CLI: `blog get <slug>`). Preserve the returned `draftId` when present and the exact `updatedAt` as `expectedUpdatedAt`. Use [templates/update.md](templates/update.md), then preflight with `update_post` and `dryRun: true` (CLI: `blog update <file> --dry-run`). A metadata-only change such as adding a cover should leave the Markdown body empty; compare the original and returned body after saving. Non-empty Markdown replaces the entire body.
- Review preflight findings before the authorized remote save. Stop on a failed preflight, an incompatible `draft-v1` protocol, or sensitive-content findings; resolve the concrete issue before another explicitly permitted attempt. Never fall back to an older client or direct publishing route.
- If an update preflight reports legacy JSON/Tiptap conversion warnings, show the warnings and wait for explicit acceptance of the conversion loss. Only then rerun manually with `allowLossy: true` (CLI: `--allow-lossy`). On a version conflict, stop and show the conflict; never fetch a newer timestamp and retry automatically.
- After successful preflight, perform the authorized live tool call once (`dryRun: false` or CLI without `--dry-run`). If only a dry-run was requested, finish at preflight. If a write produces an ambiguous response or error, check the existing target read-only before deciding the next step; do not blindly repeat the write.

## 4. Verify and hand off

- Expect the draft save result to include `draftId`, `updatedAt`, and the review URL. Read the same slug again to confirm `status: draft`, the returned draft identity, intended title/description/tags, actual cover and body. For metadata-only updates, confirm the body is unchanged. Report any unavailable evidence or mismatch rather than declaring success. Do not retry a conflicting update automatically.
- Return the title, review URL and a concise summary of the article and assets; mention missing items and unresolved warnings. Never claim a saved draft is public. The site keeps one current draft per article with separate history, and the author reviews and publishes in the dashboard.

## MCP tools

- `list_posts`: optional `q`, `tag`, `page`, `limit`.
- `get_post`: required `slug`; returns Markdown, `updatedAt`, status and `draftId` when present.
- `publish_post`: required `file`, optional `dryRun`, `expectedUpdatedAt`, `allowLossy`. YAML `mode: update` remains supported.
- `update_post`: required `file`, optional `slug`, `expectedUpdatedAt`, `allowLossy`, `dryRun`.

Installation and protocol details are maintained in the [upstream Blog Publisher guide](https://github.com/xalc/knowledge-next/blob/master/docs/ai-post.md). Use a client supporting `draft-v1`; the CLI and MCP share the same publisher implementation.
