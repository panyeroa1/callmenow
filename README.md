# Eburon Voice Studio

A Vite + React 19 workbench for building, testing, and operating conversational voice agents backed by Gemini, Bland AI, Supabase, and Google Workspace. The studio ships with desktop and mobile layouts, an IVR-style dialer, AI chatbot/dev-mode tooling, and deep CRM/TTS utilities so product teams can simulate an entire contact center flow end-to-end.

---

## Overview

Eburon Voice Studio brings every artifact required to launch a branded voice agent into a single interface:

- Design personas, prompts, and tool access in the Agent view.
- Clone and curate voices, then generate SSML-tuned speech samples.
- Run realistic call flows (dialer + IVR) or the Gemini Live Web Demo to validate latency, transcription, and grounding.
- Maintain bookings inside the integrated CRM so test agents can call real data via tool calls.
- Capture call logs, audio, transcripts, AI analysis, and feedback for QA loops.

React Contexts keep global state for calls, CRM data, auth, and dialer agents, while `services/dataService.ts` abstracts persistence between Supabase (online) and IndexedDB (offline) caches. The UI is split into “views” (Call Logs, Agents, CRM, Voices, TTS Studio, Chatbot) that are lazy-loaded inside `components/CenterPanel`.

---

## Core Feature Map

| Area | Key Files | Highlights |
| --- | --- | --- |
| Call Logs & QA | `components/CallLogsView.tsx`, `services/dataService.ts` | Pulls logs from Bland AI (with local fallbacks), streams recordings, generates diarized transcripts + Gemini summaries, and exports transcript text. |
| Agent Studio | `components/AgentsView.tsx`, `contexts/DialerAgentContext.tsx` | CRUD for agents, voice previews, tool assignment, and dialer selection tied into Supabase/IDB sync. |
| CRM Console | `components/CrmView.tsx`, `contexts/CrmContext.tsx` | CSV import/export, booking CRUD, notes, Google Auth powered email sending, and tool-call backing data. |
| Voice Library & Cloner | `components/VoicesView.tsx`, `components/CloneVoiceView.tsx`, `services/blandAiService.ts` | Lists Bland AI voices, caches tags, records/uploads samples, and calls the clone API to mint new IDs. |
| TTS Studio | `components/TTSStudioView.tsx`, `components/SsmlEditor.tsx` | SSML-aware editor, voice chooser, render + Supabase upload flow, and history with clipboard helpers. |
| Multimodal Chatbot & Dev Mode | `components/ChatbotView.tsx`, `services/geminiService.ts` | Streams Gemini responses with search/maps grounding, handles audio transcription, image upload via Supabase storage, and developer-mode HTML previews surfaced in the simulator. |
| Web Demo & Dialer | `components/WebDemoView.tsx`, `components/Dialer.tsx`, `hooks/useGeminiLive.ts` | Gemini Live session orchestration, IVR prompts, hold music, live transcripts, analyser visualizers, and the shared simulator frame (`components/IphoneSimulator.tsx`). |
| Mobile Shell | `components/MobileApp.tsx` + related mobile components | Reuses every major view inside a drawer + bottom-nav UX with overlay dialer and feedback modal. |

Supporting UI such as `components/LeftSidebar.tsx`, `components/RightSidebar.tsx`, `components/GlobalCallIndicator.tsx`, and `components/FloatingToggleButton.tsx` provide navigation, theming, simulator access, and active-call surfacing.

---

## Architecture at a Glance

- **Frontend stack:** React 19, React Router-less view switching, Tailwind-esque utility classes, Suspense + lazy routes, and custom hooks/contexts.
- **State & data:**
  - `contexts/CallContext.tsx`, `CrmContext.tsx`, `DialerAgentContext.tsx`, `GoogleAuthContext.tsx` expose global behaviour.
  - `services/dataService.ts` is the single entry point for persistence; it auto-detects Supabase availability and mirrors to IndexedDB (via `services/idbService.ts`) for offline caching.
- **3rd-party services:**
  - Bland AI REST endpoints for calls, recordings, and voices (`services/blandAiService.ts`).
  - Google Gemini text, audio analysis, and live WebRTC streaming (`services/geminiService.ts`, `hooks/useGeminiLive.ts`).
  - Supabase Postgres + Storage for structured data, file uploads, and auth-friendly APIs (`services/supabaseService.ts`).
  - Google Identity + Gmail APIs for outbound email (`contexts/GoogleAuthContext.tsx`, `services/googleApiService.ts`).
- **Static mocks:** `voices.json`, `list-calls.json`, `web-demo-agent.json`, `personas.json`, etc. Double-check they live under `public/` during deployment so the relative fetches used across the app resolve in production.

---

## Directory Reference

- `components/` – All view panels (Agents, CRM, etc.), layout chrome, modals, and shared widgets.
- `contexts/` – Global state providers (calls, CRM data, dialer agent, Google auth).
- `hooks/` – `useGeminiLive` for realtime sessions and `useIsMobile` for breakpoint detection.
- `services/` – Data layer wrappers for Supabase, IndexedDB, Bland AI, Gemini, Google APIs.
- `constants.ts` – Navigation metadata, mock templates/bookings/voices, and Gemini tool definitions.
- `types.ts` – Shared TypeScript models (agents, voices, bookings, call logs, transcripts, tasks, etc.).
- `dataService.ts` (root) and `utils/audioUtils.ts` – currently placeholders; the real logic lives in `services/dataService.ts`.
- `supabase_schema.sql` / `database.sql` – reference DDL for provisioning the backing Postgres tables.

---

## Getting Started

1. **Install prerequisites**
   - Node.js 20+
   - npm (ships with Node) or any compatible package manager

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   - Copy `.env.local.example` (or create `.env.local`) and set at least:
     ```bash
     GEMINI_API_KEY=your-google-generative-ai-key
     ```
   - For production you should also inject:
     - `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`
     - `VITE_BLAND_API_KEY`
     - Google OAuth client details (served via `/public/google-client-secret.json`)
   - The repo currently contains sample secrets used for local demos; replace them before shipping.

4. **Expose static config**
   - Move `list-calls.json`, `voices.json`, `web-demo-agent.json`, `google-client-secret.json`, and any persona/demo assets into `public/` (or configure Vite aliases) so runtime `fetch('/...')` calls resolve.

5. **Run locally**
   ```bash
   npm run dev
   ```
   The dev server binds to `http://localhost:3000` (see `vite.config.ts`).

6. **Build for production**
   ```bash
   npm run build
   npm run preview  # optional smoke-test of the static build
   ```

---

## External Services & Credentials

| Service | Usage | Key Files |
| --- | --- | --- |
| Google Gemini (REST + Live) | Chatbot, transcription, diarization, TTS prompt generation, live WebRTC agent (`useGeminiLive`). | `services/geminiService.ts`, `hooks/useGeminiLive.ts` |
| Bland AI | Voice listing, sample generation, call logs, live call listening, cloning, phone dialer operations. | `services/blandAiService.ts`, `components/Dialer.tsx`, `components/ActiveCallView.tsx` |
| Supabase | Persistent store for agents/voices/call logs/tasks, chat & feedback storage, TTS audio uploads. | `services/supabaseService.ts`, `services/dataService.ts` |
| Google Identity + Gmail | OAuth for CRM emailing + token management. | `contexts/GoogleAuthContext.tsx`, `services/googleApiService.ts` |

All keys are currently in plain text for developer convenience. Before publishing, migrate them to runtime environment variables and gate API calls through a trusted backend.

---

## Data & Persistence

- **Online mode:** On load the app pings Supabase (`services/dataService.ts::initializeDataLayer`). Successful responses route reads/writes to Supabase and mirror results to IndexedDB caches for resilience.
- **Offline mode:** Network errors automatically fall back to IndexedDB-only operations; users can still browse cached agents, voices, call logs, chatbot history, and tasks.
- **File storage:** Generated TTS audio and chat-uploaded images are sent to Supabase Storage buckets. Ensure public read policies or signed URL logic are configured as needed.

---

## Working With the Web Demo

1. Pick a template via the right sidebar and open the “Web Demo”.
2. `WebDemoView` will fetch `/web-demo-agent.json`, resolve recommended voices, and call `useGeminiLive` to open a Gemini Live session.
3. The dialpad drives the scripted IVR prompts (language + department menus) before handing off to the live agent. Use the floating toggle to swap between the dialer and the demo.
4. Feedback transcripts are stored locally via `dataService.submitAgentFeedback`.

---

## Brand & Compliance Notes

- Follow the mandate in `IMPORTANT.md`: all UI surfaces must remain Eburon-branded (logos, palette, outbound links).
- Sensitive API keys and Google OAuth secrets are currently committed for demo purposes. Replace them with environment-driven configuration or proxy calls through a backend before release.

---

## Known Limitations / TODO

- `services/blandAiService.ts` and `services/supabaseService.ts` expose real keys in the client bundle—swap to env-based injection or server proxies.
- `hooks/useIsMobile.ts` references `window` during initial render, which will break server-side rendering and some unit tests; guard with `typeof window !== 'undefined'`.
- Module-level `process.env` assertions in `services/geminiService.ts` throw as soon as the module loads if the key is missing. Consider lazy validation so offline features still boot.
- Static JSON configs are required for the demo but currently reside outside `public/`. Move or import them before packaging.
- `dataService.ts` / `utils/audioUtils.ts` placeholders can be removed to avoid confusion.

---

## Further Resources

- `supabase_schema.sql` – canonical schema for provisioning the backend tables.
- `database.sql` – example dataset.
- `script.md` – ad-hoc setup notes.
- `IMPORTANT.md` – branding requirements.

With this reference you can navigate every page/file of the studio, wire up the required services, and extend or audit the system confidently.
