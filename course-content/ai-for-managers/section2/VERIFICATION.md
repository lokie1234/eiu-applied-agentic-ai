# Section 2 acceptance — 2026-11-29

- Effective Manager template: unassigned; binding rechecks the current course and
  section configuration and refuses an unexpected source/template change.
- New 19-slide native lesson; Section 1 and the other section records preserved.
- `node scripts/verify-manager-section2.cjs`: eight runs, zero content-bound
  failures, zero browser errors and zero network requests. Uses the unchanged
  Windows 1.2.1 player, opaque iframe, actual sandbox without allow-forms.
- Every slide at 960×540, 1280×720, 1428×804 and 1920×1080, template on/off.
  Actual fullscreen checked at 1920×1080. Self-branding prevents a second frame.
- Cover added from Section 1: title changed, system hub and six module icons.
  Original branding/tool dock retained; reduced-motion disables its entrance
  animations. Cover title line height checked for Vietnamese accents.
- Removed footer annotations, repeated detail-click hints and filter/creator
  explanatory captions. Existing business content and prompt copy stay intact.
- Every main detail dialog, prompt part, model installation step and Excel rule
  checked at logical 960×540; uniform scaling retains their composition.
- Full ten-part prompt copy, filter-choice copy, custom skill-creator prompt,
  navigation/cache retention and opaque-frame clipboard fallback verified.
- Markdown bytes and ZIP's business-data-schema-review/SKILL.md verified exactly.
  Font and model logos load offline. Only the manual-copy textarea may scroll.
- Fixed a Chromium SVG/foreignObject hover/focus scroll issue: no moving button
  transform, preventScroll focus restoration, non-scrolling logical root. QA
  asserts horizontal offsets as well as outer and dialog content bounds.
- Editable renderer lint: zero warnings/errors. Typecheck included a temporary
  .tsx copy of the editable renderer, removed after the check. App typecheck and
  production build passed. Build retains two existing broad-filesystem-tracing
  warnings in lib/localSectionContent.ts; unrelated to this content change.

The focused harness combines offline and template acceptance for this section.
Unfiltered verify:offline / verify:templates were not run: they render unrelated
built-in exports and other courses. No shared runtime/template system changed.

Not executed: real Google login, Calendar/email operations, live Excel analysis,
skill installation or generated app tests. This lesson deliberately stops at
prompts, specifications and installation instructions. Official links and actual
installation require internet and the relevant platform/account capabilities.

## Cover follow-up

Moved the diagram upward 35 logical pixels; added six employee nodes beneath
the modules and translated its four tier labels into Vietnamese. Ran the cover
only at all four sizes, template on/off, including actual fullscreen, embedded
images, text/circle bounds and six module/employee count assertions. Eight runs,
zero failures. Renderer/cover lint passed; rebuilt and rebound the 19-slide JS.
Other slides were not rescanned; their earlier acceptance remains applicable.

## Recap insertion

Added a three-point Section 1 recap after the cover, bringing Section 2 to 20
slides. `node scripts/verify-manager-recap.cjs` checked the new slide at four
sizes with template on/off, actual fullscreen, one-line text, content bounds,
offline assets and navigation to the adjacent cover/first content slide.
Eight runs passed. Recap lint and section bundling passed; other slide content
was unchanged and was not rescanned for this insertion.

## Slide removal and header strip

Deleted the then-current slides 3 and 5, leaving 18 slides. Removed the repeated
EIU/course/SECTION text strip from the shared content renderer and recorded the
no-strip rule in AGENTS.md for future slides. Because this renderer affects all
Section 2 content pages, reran its focused full-section harness: all 18 slides
at four sizes, template on/off, dialogs/tabs, prompt copy, editable fields,
MD/ZIP downloads, cache revisit and actual fullscreen. Eight runs, zero layout
failures, browser errors or network requests. Recap/adjacent navigation also
passed eight runs. Source lint, bundling and binding passed. Section 1 was not
rescanned or changed for this request.

Release packaging fixes ZIP parent-directory timestamps as well as file dates.
Two successive Section 2 builds are byte-identical; ZIP markdown bytes, bound
section hashes and production output tracing were rechecked before pushing.

## Shared-cover follow-up

Removed all diagram labels, added a distinct crowned executive glyph and reused
the exact diagram source in Section 1. Section 1's cover title changed to
Đào tạo AI cho cấp quản lý; its Vietnamese heading line height was adjusted.
Cover-only QA for each section: eight viewport/template runs per cover, actual
fullscreen, no SVG labels, six module and six employee nodes, one executive
glyph, loaded assets and content bounds. Both passes had zero failures. Rebuilt
and rebound both sections (23 and 19 slides); did not scan their other slides.
