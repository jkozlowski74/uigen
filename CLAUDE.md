# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Setup & Running

```bash
# Initial setup (install deps, generate Prisma client, run migrations)
npm run setup

# Development server (http://localhost:3000)
npm run dev
```

Set `ANTHROPIC_API_KEY` in `.env` to use real Claude AI. Without it, the app runs with a mock provider returning static code.

## Testing

```bash
# Run all tests
npx vitest

# Run a single test file
npx vitest src/components/chat/__tests__/ChatInterface.test.tsx
```

Tests use Vitest with jsdom environment and `@vitejs/plugin-react`.

## Architecture

**UIGen** is a Next.js 15 App Router app where users describe React components in a chat, and Claude generates them with live preview.

### Data Flow

1. User sends a message in `ChatInterface` → POST to `/api/chat`
2. The API route uses Vercel AI SDK's `streamText` with two tools: `str_replace_editor` and `file_manager`
3. Claude calls these tools to create/modify files in a server-side `VirtualFileSystem` instance
4. Tool calls stream back to the client; `FileSystemContext.handleToolCall()` mirrors the changes in the client-side VFS
5. `PreviewFrame` watches `refreshTrigger` and re-renders: it transforms files via Babel (`jsx-transformer.ts`) into blob URLs, builds an ES import map, and injects it into a sandboxed `<iframe>`

### Virtual File System

`VirtualFileSystem` (`src/lib/file-system.ts`) is an in-memory tree of `FileNode` objects. It has no disk I/O. The server reconstructs it from serialized JSON sent by the client on each request; after generation, the updated state is saved to the database as `project.data` (JSON).

The client wraps it in `FileSystemContext` (`src/lib/contexts/file-system-context.tsx`) which provides React state management and a `handleToolCall` dispatcher for AI tool results.

### Live Preview Pipeline

`createImportMap()` in `src/lib/transform/jsx-transformer.ts`:
1. Transforms each `.jsx/.tsx/.ts/.js` file with Babel standalone
2. Creates blob URLs for each transformed file
3. Builds an ES import map with `@/` alias support and fallback to `esm.sh` for third-party packages
4. Returns HTML injected into the iframe via `srcdoc`

The generated app's entry point must be `/App.jsx` (default) exporting a default React component.

### Auth

Custom JWT-based auth (`src/lib/auth.ts`) with `jose`. Sessions stored in `httpOnly` cookies (7-day expiry). No auth library—sign-up/sign-in are plain server actions hashing passwords. Anonymous users get session-stored work (`anon-work-tracker.ts`) that can be migrated on sign-up.

### Database

Prisma + SQLite (`prisma/dev.db`). Two models: `User` and `Project`. `Project.messages` and `Project.data` are JSON stored as strings. Migrations are in `prisma/migrations/`.

### Key Directories

- `src/app/api/chat/route.ts` — AI streaming endpoint
- `src/lib/file-system.ts` — VirtualFileSystem class
- `src/lib/transform/jsx-transformer.ts` — Babel transform + import map + preview HTML generation
- `src/lib/contexts/` — React contexts for file system and chat state
- `src/lib/tools/` — AI tool definitions (`str_replace_editor`, `file_manager`)
- `src/lib/prompts/generation.tsx` — System prompt for Claude
- `src/actions/` — Next.js server actions for project CRUD
