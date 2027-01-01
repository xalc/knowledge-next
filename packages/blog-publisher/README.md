# @knowledge-next/blog-publisher

Standalone Node.js CLI and stdio MCP server for the Knowledge Next AI Post API. The existing `publish`, `update`, `publish_post` and `update_post` commands save a draft for human review. Only a reviewer in the dashboard can publish it. A successful save returns a review link, the draft ID and the timestamp for the next edit.

## Requirements

- Node.js 20 or newer
- A Knowledge Next site supporting `draft-v1` with `/api/ai-posts` and `/api/ai-upload`
- `AI_POST_URL` set to the site root and `AI_POST_TOKEN` set in the process environment

`AI_POST_URL` must use HTTPS, except localhost URLs used for development. Never put the token in Markdown, a Skill, or a checked-in MCP config.

## Install and run from another repository

The package can be installed globally from this repository while it is being developed:

```sh
npm install --global /absolute/path/to/knowledge-next/packages/blog-publisher
```

For another machine or repository, install the package from the npm registry after it has been published there:

```sh
npm install --global @knowledge-next/blog-publisher
```

Set `AI_POST_URL` and `AI_POST_TOKEN` in the terminal environment or your MCP host's secret environment configuration. The CLI and MCP server read them at startup and never print them.

## CLI

```sh
blog list --q "search words" --tag notes --page 1 --limit 20
blog get existing-slug
blog publish ./posts/new-post.md --dry-run
blog publish ./posts/new-post.md
blog publish ./posts/legacy-update.md --expected-updated-at "2026-12-30T10:20:30.000Z" --allow-lossy
blog update ./posts/existing-post.md --expected-updated-at "2026-12-30T10:20:30.000Z" --dry-run
blog update ./posts/existing-post.md --expected-updated-at "2026-12-30T10:20:30.000Z"
blog update ./posts/existing-post.md --expected-updated-at "2026-12-30T10:20:30.000Z" --allow-lossy
```

`blog get` and `get_post` return the pending draft when one exists, otherwise the published article. On update, copy the exact `updatedAt` from the detail response into `expectedUpdatedAt`. Keep the returned `draftId` in YAML when editing an existing draft. The timestamp can be in YAML frontmatter or passed as `--expected-updated-at`; the CLI never fetches a newer timestamp to retry a conflict.

```markdown
---
mode: update
slug: existing-post
draftId: "674bbce4f54d7bd192a1a133"
expectedUpdatedAt: "2026-12-30T10:20:30.000Z"
---

Revised Markdown for review.
```

Legacy JSON/Tiptap posts may return Markdown conversion warnings. Review the warnings and only after the user explicitly accepts the conversion loss, manually rerun the update with `--allow-lossy` (or MCP `allowLossy: true`). The tool never retries automatically and includes returned warnings in its output.

## MCP

Run `blog-publisher-mcp` as a local stdio server. The package exposes `list_posts`, `get_post`, `publish_post`, and `update_post`. Configure the host to launch the binary and pass `AI_POST_URL` plus the token through the host's environment secret facility. `publish_post` supports the old `mode: update` frontmatter convention and `allowLossy` when the user explicitly approves conversion warnings.

See the repository's `docs/ai-post.md` for MCP host examples, API setup, Markdown rules, and the Skill.

## Image and safety behavior

- Local image references must resolve inside the Markdown file's directory.
- Supported formats: PNG, JPEG, WebP, and GIF. Each image is at most 4 MB; 20 unique files per post.
- Images resolving to the same file are uploaded once. Remote image URLs stay as they are.
- Each create or update first sends `dryRun: true` and requires the server to confirm `protocol: "draft-v1"`, `dryRun: true` and a slug. A legacy response stops the operation before uploads or writes. Explicit `--dry-run` stops before image uploads and database writes.
- Likely credentials and private key blocks in the Markdown are rejected before network requests.
- Draft images use public storage. Uploads are sequential. If an upload or draft save fails, the client requests cleanup for that batch. If cleanup cannot be confirmed, the error includes the batch ID.
