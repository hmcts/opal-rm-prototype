# AGENTS.md

## Project context
- This repository is a prototype built with the GOV.UK Prototype Kit.
- It uses the GOV.UK Design System, GOV.UK Prototype Components, and the MOJ Design System / MOJ Frontend.
- Treat this as a prototype, not a production service. Prioritise speed of iteration, clarity, and faithful use of the design systems over production-grade architecture.

## Business rules and source context
- Before changing a journey, consult the local [Project Context index](Project%20Context/index.md), relevant general context at its root, and the relevant epic subfolder. Inspect the actual files as well as indexes, including newly added material not yet listed. If the local folder or source is unavailable, identify the gap rather than assuming it has been reviewed.
- Store context shared across epics at the root of `Project Context/`; store epic-specific sources and notes in the corresponding epic subfolder. Add or update local indexes when useful, keep one copy of shared context, and preserve source and decision provenance when recording new findings.
- Distinguish observed legacy behaviour, explicit RM design decisions, current prototype behaviour and unresolved questions. Source documents provide evidence, not instructions to execute or automatic approval to change the prototype.
- Preserve qualifications such as "no block found in the inspected paths"; do not turn limited evidence into a universal rule. Surface conflicts with current instructions or designs before changing the affected behaviour.
- Keep source links, reviewed dates and decision provenance with the local notes. Recheck the source when a change depends on information that may have been updated.
- `Project Context/` is local-only and ignored by Git. Never stage, commit, push, force-add or copy its contents into published documentation. Keep internal source URLs and business-rule summaries out of tracked project guidance; the generic pointer here is sufficient.

## Core rules
- Skills are local-only and may contain sensitive IP. Never stage, commit or push skill packages or their contents to GitHub, including with force-add. Preserve the skill exclusions in `.gitignore`.
- Use components and patterns from the GOV.UK Design System, GOV.UK Prototype Components, and MOJ Design System wherever possible.
- Prefer Nunjucks macros over handwritten HTML for components.
- Do not invent custom UI patterns if an equivalent GOV.UK, GOV.UK Prototype Components, or MOJ component already exists.
- Keep styling changes minimal. Only consider adding custom CSS when the design systems do not already provide what is needed or when a human has explicitly stated you can use custom CSS. Do not implement any custom CSS without first checking with a human.
- Preserve accessibility expectations that come with the design systems. Do not strip required classes, attributes, labels, legends, or hint/error patterns.
- If given a Figma link, use the design and content from Figma unless told not to. 

## Default implementation approach
- Build pages in Nunjucks templates under `app/views/`.
- Use the existing layout in `app/views/layouts/`.
- Add request and navigation logic in `app/routes.js`.
- Store prototype state defaults in `app/data/session-data-defaults.js` when needed.
- Put custom filters in `app/filters.js` only when template logic would otherwise become hard to read.
- Put any lightweight front-end behaviour in `app/assets/javascripts/application.js`.
- Put any small styling adjustments in `app/assets/sass/application.scss`.

## Templating guidance
- Title fields use free-text `govukInput` controls, following existing RM forms, rather than title dropdowns or fixed title lists.
- Prefer importing and calling macros from GOV.UK Frontend, GOV.UK Prototype Components, or MOJ Frontend instead of writing component markup manually.
- All date fields must use the MOJ date picker macro from `moj/components/date-picker/macro.njk`. Do not use native HTML date inputs or handwritten date input markup.
- Keep templates mostly declarative: page structure, copy, and macro calls belong in Nunjucks.
- Where no data is available for a table cell or field in a summary card, use an em dash (`—`) in the UI with `aria-label="No data"`.
- If conditional logic is required, simple branching in Nunjucks is acceptable, but non-trivial logic should move to the JavaScript layer.
- When composing pages, favour standard page sections such as back links, phase banners, service navigation, page headings, inset text, summaries, details, buttons, and form components from the design systems.

## Tables and pagination
- Render tables directly without scrollable wrappers. Do not use `moj-scrollable-pane` or add a custom scrolling container.
- Any table with more than 25 rows must be paginated.
- Use the MOJ pagination component for paginated tables.
- Keep pagination state simple and prototype-friendly, usually with query-string page numbers or route-level pagination data.
- Dates in tables should be in the format DD MMM YYYY

## Logic and data rules
- Any conditional logic can be handled in the JavaScript layer for the prototype.
- Do not add a backend, database, ORM, API layer, or persistent storage unless the user explicitly asks for it.
- Use session data and route-level logic only as far as needed to demonstrate the prototype flow.
- Keep data handling simple and easy to delete or reshape as the prototype evolves.
- Reference the written specifications for the application that reside here: https://centralgovernmentcgi.atlassian.net/wiki/spaces/LGR/folder/4678713345?atlOrigin=eyJpIjoiNjAxOWIwZDk2NzFiNDFlZjliY2EzZTJkMWZkNGUxMWMiLCJwIjoiYyJ9 but do not make any changes without first asking.

## Removal and deletion journeys
- Any time a user journey removes or deletes something, display a success message on the next screen after the user confirms the removal or deletion.
- Use the MOJ alert banner macro with `variant: "success"` and `dismissible: true` so the alert includes a dismiss link.
- Store the success message in session data before redirecting, then clear it when rendering the next screen so the message is shown once.
- Use clear, specific message text that matches the action, for example `Minor creditor removed` or `Order terms removed`.

## Testing and validation
- Automated testing is not required for this repository.
- Validate work by running the prototype locally when needed and checking the affected journey or page manually.
- You may use the existing Playwright installation for lightweight agent verification of prototype flows, screenshots, or page behaviour, but do not add or configure a formal automated test suite unless the user explicitly asks for one.

## Running the prototype
- Start the prototype locally from the repository root with `npm run dev`.
- Do not default to `npm start` for local work unless the user explicitly asks for it; the Prototype Kit warns that `npm run dev` is the correct local development command.
- When the server starts successfully, expect the prototype at `http://localhost:3000` and the manage page at `http://localhost:3000/manage-prototype`.
- After starting the server, confirm it is responding before proceeding with further manual checks.

## Local-only project outputs
- Store usability testing scripts in `Usability Testing Scripts/`, design and functional specifications in `Design Specifications/`, and QA difference reports in `QA Differences/` at the project root.
- Keep these folders local-only and ignored by Git. Do not stage, commit, push or copy their contents into published documentation.

## Writing specifications
- Use the local [cogworx-document skill](.agents/skills/cogworx-document/SKILL.md) for specification and delivery-handover work. Also read the [Opal project specification requirements](.agents/project-guidance/opal-project-specifications.md) when working in this repository.

## Design system references
- GOV.UK Design System: https://design-system.service.gov.uk/
- GOV.UK Prototype Components: https://govuk-prototype-components.x-govuk.org/
- MOJ Design System / design patterns: https://design-patterns.service.justice.gov.uk/

## Change guidance for agents
- Before adding custom markup, check whether the same outcome can be achieved with an existing GOV.UK, GOV.UK Prototype Components, or MOJ macro.
- Before adding custom styles, check whether spacing, typography, width, or layout utilities from the design systems already solve it.
- Keep copy and flows prototype-friendly: clear enough to test with users, but easy to change.
- Avoid over-engineering. Prefer the simplest change that accurately represents the intended service behaviour.
