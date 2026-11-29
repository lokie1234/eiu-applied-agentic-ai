# Applied Agentic AI for Manager — Section 1

## Binding and template

- Folder: AI Training for Manager.
- Course: `500c7192-961d-4e41-9917-9b9f85f0b667` (`applied-agentic-ai-for-manager`).
- Section: `98694749-2879-46e2-82bd-03fd27f23c5e`.
- Effective template at verification: unassigned. Preserve the self-branded native
  960×540 frame, navy/gold/cream palette, fonts and EIU branding. Read the current
  assignment before any template-dependent redesign.
- `course-content/sources.json` remains the registry. `section1.js` and `build.json`
  are generated; do not hand-edit compiled bytes. The binding script copies an
  immutable revision and updates only this section. Keep original uploaded JS
  and revision hashes for safe binding/rollback; they are not runtime payload.

## Current 23-slide composition

1. Từ Prompt đến Web App — cover, official logos and shared system diagram.
2. Outcomes, with the orientation inside “Lưu ý!”.
3. Eight business ideas and their approved/rejected workflow illustrations.
4. Learner idea submission / authorized presenter idea board.
5. AI across the software lifecycle (native page 6).
6. Automatic lifecycle reveal and Admin-only AI classification.
7. Software architecture, with the animated leave-app example in a dialog.
8. Lab introduction and Apps Script/Workspace tool discovery.
9. Basic flow: AI tools, Sheets, Apps Script and automatic app illustration.
10. GenAI role, with a warning dialog (native page 17).
11. App requirements explorer.
12. Eight prompt components.
13. Full prompt example, topic picker, section navigation and full-copy review.
14. Google Apps Script opening routes and official tool links.
15. Code.gs/Index.html file roles and automatic missing-file illustrations.
16. Source-to-app flow, setup note and eight-topic Emergency code library.
17. First-run authorization and a compact permission explanation.
18. Testing flow with success/failure, screenshot shortcuts and repair loop.
19. Improvement options, UI/chart style packs and redeployment reminder.
20. Four-stage genAI improvement loop with sequential animated arrows.
21. Lab completion: app components and real process dialogs.
22. Apply a personal idea using a general prompt plus required purpose input.
23. Không gian chia sẻ bài làm: learner GAS link/app credentials and presenter board.

The work-sharing slide is restored at 23, replacing the realtime dashboard rather
than adding another page. Only this final slide changes; the optimized packing,
first 22 slides and exact Emergency sources remain intact. No durable learner
records or report history are deleted.

`workSource` replaces the old final dashboard with `work-submission.tsx.txt`.
Its native showcase marker selects ManagerWorkSubmissionSlide only for the
actual Manager section ID. Learners enter a GAS `/exec` URL and that app's
username/password, separately from their signed course identity. The scoped
work endpoint persists SHOWCASE_SUBMITTED in the existing audit store under
workSpace manager-gas, then notifies the existing showcase revision topic.
GET returns only the learner's own latest card, or the authorized presenter
board, retaining all submission revisions for reporting. Only actual Admin
deletes one card's revisions or clears current scoped work. The existing report
includes the work URL and time, never app credentials. Offline supports a local
draft download and never simulates authenticated submission.

## Sources and design contract

Manager-specific editable `.tsx.txt`, CSS and JSON live in this folder. Shared
native HTML/CSS components remain intact for other lessons. Native pages 6, 9,
17, 26 and 29 are still required: architecture and role wrappers reuse 9/17 in
addition to direct deck renderers. `SectionOneSlide11` retains all four animated
example panels. The final realtime dashboard retains its existing interactions.

Headings use the existing 46px native placement; card typography and whitespace
must fit the fixed frame without clipping or outer scrolling. Dialogs keep focus
trapping, Escape/backdrop closing, trigger focus restoration and inert backgrounds.
Reduced motion disables ongoing pulses and moving arrows. Keep clickable tool
links as buttons opening official sites in new tabs. Do not restore removed
subtitle/instruction text or numbered layouts merely to fill space.

`selection.css` is bundled only into this Manager Section 1. Static slide and
dialog text cannot be selected by double-click or dragging. Inputs, textareas
and editable fields retain text selection; explicit prompt/code copy buttons
and their clipboard fallbacks retain their existing handlers. This is a CSS
policy, not a click/double-click event interceptor. Focused acceptance uses
`node scripts/verify-manager-selection.cjs` against the opaque offline player.

Slide 6 and Workspace expansion use the existing reveal bridge and actual section
IDs. Follow `docs/interactive-data-flow.md`. Root identity and Supabase remain
responsible for learner results; Convex supplies scoped ephemeral notifications.
Slide 4 uses the shared IdeaSubmissionView/controller and scoped ideas endpoint:
repeated sends update one stable card by signed session while preserving report
history; only actual Admin deletes cards or clears the active board. No second
learner identity, result store, websocket or polling loop is introduced.

## Prompt and idea adaptation

`prompt-data.json` is the single source of the eight-part app requirements.
`prompt-topics.json` supplies eight topic label/value variants; `prompt-topics.mjs`
resolves and highlights substitutions. Slide 13 retains all topic-specific full
copy/review behavior. Keep the plain setup() name, fast batch Sheet writes, 50
marked sample requests, execution-log Sheet URL, Admin/User controls, owner-sent
optional emails, refresh-resistant sessions and varied responsive SVG charts.
The source output remains complete code.gs and Index.html plus chat instructions.

`apply-prompt.mjs` reuses these same eight parts with generic business labels for
slide 22. It appends the learner's trimmed purpose and an instruction to adapt
business fields, sample data and dashboards before generating code. Blank input
cannot be copied. Editing invalidates pending copy feedback. This dialog has no
topic dropdown or separate paste/copy instruction captions. Purpose/open state is
local presentation state; clipboard denial exposes manual copying without fake
success. It does not change slide 13 or the Emergency app sources.

## Emergency and downloads

All eight app pairs are the user's supplied replacements. The only authoritative
code files are `emergency-app-overrides/<topic>/code.gs` and `Index.html`.
`build-manager-emergency-apps.cjs` validates that every pair is present and builds
`emergency-apps.json`. Old generated copies, the obsolete app template and its
shared-API-only test harness are removed. Never regenerate supplied code from an
older template or silently normalize its line endings.

The compact Emergency dialog has code.gs above Index.html, each with Copy and
Download, without showing source panels. Its dropdown shows all eight topics
without scrolling. Only the latest copied file retains success. Exact downloads,
opaque clipboard fallback, manual-copy recovery, topic/open cache and keyboard
behavior are preserved. `style-prompts.json` and the six Markdown files under
`public/downloads/manager-ui` retain UI/chart style downloads and continuation
prompts. The design packs apply to all relevant screens/charts, preserving app
logic, API names, session behavior and data.

## Build cleanup and payload ownership

`node scripts/build-manager-reuploaded-cover.cjs` packages supplied apps, builds
this section and records inputs/assets. The Manager-only build options prune
native switch cases that were replaced, retain the five required native pages,
and keep only the realtime-dashboard renderer from the shared HTML component.
Shared component source is not destructively pruned; other course builds keep
all their branches. The unused model renderer is omitted when its slide is absent.

`scripts/lib/pooled-emergency.cjs` stores identical code lines once in the bundle,
including CRLF/trailing newlines, then reconstructs the original file strings.
It never changes source bytes, copy output or downloads. Profile the build with
`MANAGER_BUILD_PROFILE` when needed. Before cleanup, the 23-slide export was
3,131,984 bytes; the cleaned export is approximately 1.75 MB. The required React
runtime, fonts, icons, diagrams, data and local downloads stay embedded.

## Verification and delivery

For a local edit, verify only the affected slides/states first. For this bundle
cleanup, compare all 23 slides against the pre-cleanup export: initial text,
images, links, SVG/typography geometry and bounds at 960×540, 1280×720, 1428×804
and 1920×1080 fullscreen with template on/off. Pixel comparison at 960×540 must
match after finite entrance transitions settle; pause ongoing motion consistently
only in the QA harness. Never force final-state content in the generated lesson.

Run the focused interaction verifiers for Emergency, style packs, prompt review,
lab-end dialogs and the idea-adaptation dialog. Verify all 16 Emergency copy and
download payloads against the supplied files, plus six Markdown downloads. The
unchanged Windows player fixture uses its actual opaque sandbox with network off.
Keep source JS executable, local drafts functional and cached effects paused.
Authenticated idea submission, classroom presence, reports and quiz results stay
website-only; offline exports never acknowledge invented server submissions.

Use `node scripts/bind-manager-reuploaded-cover.cjs` after successful verification.
No Drive upload is needed. Report remaining limits honestly; do not claim an
external GAS deployment or a real authenticated learner submission was tested.
