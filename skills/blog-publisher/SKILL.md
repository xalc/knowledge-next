---
name: blog-publisher
description: Use the blog-publisher CLI or MCP tools to list, read, preflight, publish, and update Markdown posts on a Knowledge Next site.
---

# Blog Publisher

Use this Skill only for the user's Knowledge Next blog work.

## Safety and authorization

- Listing and reading posts are read-only.
- Run `blog publish <file> --dry-run` or call `publish_post` with `dryRun: true` for preflight. A preflight sends article text to the configured site for validation but does not upload local images or write a post.
- Publish or update only after the user clearly asks to publish or update the specified article. Do not infer permission from an edit, preview, or request to prepare a draft.
- Before a live write, inspect the Markdown, confirm title/slug/tags/cover and local image references, run preflight, and show the user the intended target and effect if the instruction is ambiguous.
- Never put `AI_POST_TOKEN`, another credential, or private user data in the article, YAML, Skill, MCP config, command arguments, or repository files. Keep credentials in the MCP host's environment secret settings.
- If the tool reports likely sensitive content, stop and remove it from the article before retrying.
- For updates, use the exact `updatedAt` from the user's supplied value or a recent `get_post` / `blog get` result. Pass it in YAML or `expectedUpdatedAt`. If the API returns a conflict, stop and show the conflict; never fetch a newer timestamp to retry automatically.
- Drafts have no version history or rollback. Verify the exact content and target before live update.

## Workflow

1. Derive the proposed topic from what the user actually said in the current conversation: capture the subject, intended reader, concrete problem, and the user's stated takeaway. Ask before filling a material gap; separate observed facts from interpretation and never invent the user's experience, credentials, results, or opinions.
2. Match the user's personal voice using writing samples they provided or the tone they used in the conversation. Preserve their point of view and characteristic level of formality. Prefer specific examples over generic marketing language, and do not claim a first-person experience the user did not provide.
3. Before drafting a new post, use `list_posts` with relevant phrases and tags, then use `get_post` for close matches. Avoid publishing the same idea again; if the conversation adds a new angle, make that difference clear in the title and article.
4. Use images the user supplied or explicitly authorized. Check that each local image is in the article folder, referenced in its own paragraph, and appropriate for public viewing. Do not imply an image is original or licensed when its source is unknown.
5. Review the final article and image assets for names, email addresses, locations, private links, screenshots, chat excerpts, unpublished project details, credentials, and identifying information about other people. Redact sensitive details or ask the user before including them.
6. Check that `AI_POST_URL` and `AI_POST_TOKEN` are configured in the host environment without displaying the token.
7. For a new post, inspect its Markdown and assets, then run `blog publish path/to/post.md --dry-run` or MCP `publish_post` with `dryRun: true`.
8. For an update, first use `blog get <slug>` or `get_post`, then put the returned `updatedAt` in the update file or tool parameter. Preflight with `blog update path/to/post.md --dry-run` or `update_post` with `dryRun: true`.
9. Report preflight findings. A dry-run request ends here unless the user separately gave a clear publish/update instruction.
10. After explicit authorization, invoke the live `blog publish`, `blog update`, `publish_post`, or `update_post` action once and report the returned URL or error.

If an update preflight returns conversion warnings for a legacy JSON/Tiptap post, show the warnings to the user and stop. Only after the user explicitly accepts the stated conversion loss may you manually rerun the update with `allowLossy: true` or `--allow-lossy`. Never add this flag based on a guess and never auto-retry a failed update.

## MCP tools

- `list_posts`: optional `q`, `tag`, `page`, `limit`.
- `get_post`: required `slug`; returns Markdown content and `updatedAt`.
- `publish_post`: required `file`, optional `dryRun`, optional `expectedUpdatedAt`, optional `allowLossy`. YAML `mode: update` remains supported.
- `update_post`: required `file`, optional `slug`, optional `expectedUpdatedAt`, optional `allowLossy`, optional `dryRun`.

The CLI update command accepts `--allow-lossy` with the same confirmation rule.

For a new article, see [templates/post.md](templates/post.md). For an update, see [templates/update.md](templates/update.md).
