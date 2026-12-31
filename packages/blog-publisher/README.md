# @knowledge-next/blog-publisher

Standalone Node.js CLI and stdio MCP server for the Knowledge Next AI Post API. It reads Markdown and local images, performs a server-side dry-run preflight, and only publishes when the caller explicitly invokes `publish` / `publish_post` without `dryRun`.

## Requirements

- Node.js 20 or newer
- A Knowledge Next site that exposes `/api/ai-posts` and `/api/ai-upload`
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

Updates require the exact `updatedAt` returned by `blog get` or the list/detail API. The timestamp can be in YAML frontmatter or passed as `--expected-updated-at`; the CLI never fetches a newer timestamp to retry a conflict.

Legacy JSON/Tiptap posts may return Markdown conversion warnings. Review the warnings and only after the user explicitly accepts the conversion loss, manually rerun the update with `--allow-lossy` (or MCP `allowLossy: true`). The tool never retries automatically and includes returned warnings in its output.

## MCP

Run `blog-publisher-mcp` as a local stdio server. The package exposes `list_posts`, `get_post`, `publish_post`, and `update_post`. Configure the host to launch the binary and pass `AI_POST_URL` plus the token through the host's environment secret facility. `publish_post` supports the old `mode: update` frontmatter convention and `allowLossy` when the user explicitly approves conversion warnings.

See the repository's `docs/ai-post.md` for MCP host examples, API setup, Markdown rules, and the Skill.

## Image and safety behavior

- Local image references must resolve inside the Markdown file's directory.
- Supported formats: PNG, JPEG, WebP, and GIF. Each image is at most 4 MB; 20 unique files per post.
- Images resolving to the same file are uploaded once. Remote image URLs stay as they are.
- Every operation first runs the API's `dryRun` preflight. Explicit `--dry-run` stops before image uploads and database writes.
- Likely credentials and private key blocks in the Markdown are rejected before network requests.
- Uploads are sequential. If a later upload or publish fails, already uploaded blobs are not automatically deleted.
