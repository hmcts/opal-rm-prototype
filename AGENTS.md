# AGENTS.md

## Project context
- This repository is a prototype built with the GOV.UK Prototype Kit.
- It uses the GOV.UK Design System, GOV.UK Prototype Components, and the MOJ Design System / MOJ Frontend.
- Treat this as a prototype, not a production service. Prioritise speed of iteration, clarity, and faithful use of the design systems over production-grade architecture.

## Git collaboration workflow
- Multiple designers work in this repository. Before starting any work, inspect the working tree and identify the repository, remote, agreed base branch and intended working branch. Preserve existing local changes and other contributors' work.
- Fetch the latest remote changes, then update the relevant branch with `git pull --ff-only <remote> <branch>` before editing. Use `origin/main` as the base for new work unless the user specifies another base.
- Work on a branch specific to the task. Create a new `codex/` branch from the updated agreed base if one does not already exist for that task. Reuse an existing branch only when it belongs to the same task and has been brought up to date. Do not start new work on an unrelated task's branch or directly on `main`.
- If updating fails, histories have diverged, changes would conflict, or the destination is unclear, stop and explain the issue. Never force-push, reset, discard changes or bypass this workflow without the user's explicit authorisation.
- Before every push to an existing remote branch, identify the repository, remote and destination branch, then run `git pull --ff-only <remote> <branch>` again. Push only if the pull succeeds and the relevant checks pass.
- Before the initial push of a new remote branch, fetch and confirm that the agreed base branch is incorporated.
- In the completion report, state which branch was pulled, whether the pull succeeded, and whether a push was performed and succeeded.

## Deployment authorisation
- Deploy only when the user explicitly instructs deployment of the specific changes being delivered. An instruction to inspect, review, fix, test, commit or push does not itself authorise deployment.
- Earlier deployment permission applies only to the changes it covered. Do not carry it forward to subsequent fixes, follow-up requests or unrelated work.
- A merge or push that triggers automatic deployment is a deployment action and requires the same explicit instruction. This includes merging or pushing to `main`, which triggers the Azure deployment workflow.
- If deployment has not been explicitly instructed for the current changes, complete the authorised local work and verification, leave the result ready for review, and wait for the user's deployment instruction.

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
