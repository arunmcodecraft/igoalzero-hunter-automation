# Copilot Instructions — CRM Web QA Automation

## Build, Test & Lint

```bash
# Install dependencies + Playwright browsers (first-time setup)
npm install && npx playwright install

# Run all tests (STG environment)
npm run test:all

# Run by tag
npm run test:smoke            # @smoke
npm run test:regression        # @regression
npm run test:inprogress        # @inprogress (WIP scenarios)
npm run test:sanity            # @sanity (PRD environment)

# Run a single scenario by ad-hoc tag
cross-env ENV=STG TAGS="--tags @Key:Supplier_01" npx ts-node src/helper/report/runCucumberWithReport.ts

# Rerun only previously failed scenarios
npm run test:failed

# Headed browser for debugging
HEADLESS=false SLOW_MO=500 npm run test:inprogress

# Lint & format
npm run lint                   # ESLint check
npm run lint:fix               # ESLint auto-fix
npm run format:check           # Prettier check
npm run format                 # Prettier auto-fix
```

Pre-commit hooks (Husky + lint-staged) run `prettier --write` and `eslint --fix` on staged `.ts` files automatically.

## Architecture

This is a **Playwright + Cucumber (BDD)** test automation framework in TypeScript for a CRM web application (ChemRemSy). Tests run in parallel (2 workers by default).

### Core flow

```
Feature file (.feature) → Step definitions → ScenarioContext (World) → Page objects → Playwright
```

### Key components

- **ScenarioContext** (`src/support/ScenarioContext.ts`) — Extends Cucumber's `World`. Holds all per-scenario state: browser page, logger, test data, soft-assertion buckets, and a lazy cache of page objects. Every step definition types `this` as `ScenarioContext`. No global singletons — this enables safe parallel execution.
- **Hooks** (`src/support/hooks.ts`) — `BeforeAll` launches a shared browser; `Before` creates a per-scenario context/page, loads test data from CSV/JSON, replaces `td.*` placeholders in step text, and sets up tracing/video. `After` collects soft-assertion failures and throws if any accumulated.
- **Page Objects** (`src/pages/`) — Each page class extends `Basepage`. Methods represent business actions, not raw clicks. All locators are imported from `LocatorRepo.ts` — page objects are the only consumers of locators.
- **Basepage** (`src/pages/Basepage.ts`) — Provides reusable helpers for both static and dynamic (searchable, API-loaded) dropdowns, element interaction (`waitAndClick`, `typeText`, `typePassword`), assertions (`verifyText`, `verifyElementIsVisible`), and navigation. Each method auto-waits and logs sub-steps.
- **LocatorRepo** (`src/pages/LocatorRepo.ts`) — Centralized XPath/CSS constants. Grouped by page with comment headers.
- **Soft assertions** — `Basepage.verifyText` and `Basepage.verifyInputText` record failures via `HTMLSubStepLogger.softFailure` instead of throwing. The `After` hook checks collected failures and throws a summary error if the scenario otherwise passed.
- **Test data** — Pipe-delimited CSV (`src/resources/data/testData.csv`) or JSON files, keyed by `@Key:` tag and `Env` column. The `Before` hook resolves `td.<column>` placeholders in step text. Passwords come from `src/resources/data/.env.passwords`.
- **Dynamic expressions** (`src/helper/util/expressionResolver.ts`) — Inline `#FunctionName(args)` expressions in test data or step text are resolved to generated values at runtime (e.g., `#RandStr(5)`, `#RandInt(4)`, `#RandIntBtw(1,100)`, `#RandFloat(3,2)`). See `guide/adding-new-scenario.md` §6c for full usage.
- **Custom Cucumber parameter types** (`src/support/customTypes.ts`) — `{jObj}` parses inline JSON from step text; `{list}` parses comma-separated values.

### Environment configuration

- `.env` files per environment: `src/helper/env/.env.STG`, `.env.PRD`
- Select environment with `ENV` env var (default: `STG`)
- Browser controlled via `HEADLESS` (default: `true`), `SLOW_MO`, and `--BROWSER` (chrome/firefox/webkit)

## Key Conventions

### Adding a new test scenario (see `guide/adding-new-scenario.md` for full details)

1. Write a `.feature` file under `src/test/features/` with `@Key:<id>` and execution tags
2. Add locators to `LocatorRepo.ts` with the correct element-type prefix
3. Create a page object in `src/pages/` extending `Basepage`
4. Register it in `ScenarioContext.ts` as a private field + lazy getter
5. Write step definitions in `src/test/steps/` using `this.<pageName>`
6. Add test data rows to the CSV (and `.env.passwords` if needed)
7. Tag with `@inprogress` during development, remove when stable

### Locator naming prefixes

| Prefix | Element type |
|--------|-------------|
| `btn` | Button |
| `tbx` | Text box / input |
| `lbl` | Label / text |
| `ddl` | Dropdown |
| `rdb` | Radio button |
| `chk` | Checkbox |
| `tab` | Tab |
| `lnk` | Link |
| `frm` | Form |
| `lst` | List |

### Step definitions

- Always type `this` as `ScenarioContext`
- Access page objects via lazy getters (`this.loginPage`, `this.homePage`, etc.) — never call `new XyzPage(...)`
- **Never import from LocatorRepo in step files** — all UI interaction goes through page object methods
- Keep steps thin: one or two page method calls, no business logic or logging

### Page objects

- Extend `Basepage` and accept `(page: Page, subStepLogger: HTMLSubStepLogger)` in the constructor
- Import locators from `LocatorRepo.ts` — locators are never used directly outside page objects
- Methods should represent business actions (e.g., `fillOrderDetails`) not raw Playwright calls
- **Reusable UI interaction methods belong in `Basepage`** — any helper that is not specific to a single page (e.g., clicking, typing, dropdown selection, option verification) must be defined in `Basepage` so all domain-specific pages inherit it. Domain pages should only contain methods tied to their own business logic.
- Use inherited `Basepage` helpers for auto-wait and logging (see `guide/adding-new-scenario.md` for full method signatures):
  - `waitAndClick`, `typeText`, `typePassword`, `clearText`, `check`/`uncheck` — element interaction
  - `verifyText`, `verifyPartialText`, `verifyInputText`, `verifyElementIsVisible`, `verifyElementIsNotVisible` — soft assertions
  - `verifyToastMessage`, `verifyValidationErrorMessage`, `verifyAndDismissDialog`, `verifyNoDialogIsVisible` — toast/dialog assertions
  - `verifyElementIsEnabled`, `verifyElementIsDisabled` — state assertions (auto-retry)
  - `isElementVisible`, `isElementEnabled`, `doesElementExist` — boolean checks
  - **Static dropdowns** (fixed options, mat-select):
    - `selectDropdownByXPath`, `selectDropdownByExactText`, `selectDropdownByIndex`
    - `getDropdownOptions`, `getSelectedValueFromDropdown`, `verifyDropdownOptions`
    - `verifyDropdownItemDisabledByIndex`
  - **Dynamic dropdowns** (searchable mat-select, options loaded via API, has "Loading..." state and a `debounceDelay` (1.5s) search debounce):
    - `searchAndSelectInDynamicDropdownByIndex` — search + select by index (default 1); pass `''` as keyword to skip filtering
    - `searchAndSelectInDynamicDropdown` — search + select by exact text match
    - `searchInDynamicDropdown`, `getDynamicDropdownOptions`, `selectFromDynamicDropdown`
    - `verifyItemIsDisabledInDropdown` — search + verify specific option is disabled
- **Passing data between steps** — use `this.testData` (a `Record<string, any>` on ScenarioContext) to store/retrieve values across steps within the same scenario (e.g., `this.testData.selectedProducer`).

### ESLint rules to note

- `@typescript-eslint/no-floating-promises: error` — all async calls must be awaited
- `no-console: warn` — use the logger/subStepLogger instead of `console.log` (exceptions: report and env helper files)
- `@typescript-eslint/no-explicit-any: warn` — avoid `any` where possible

### Formatting (Prettier)

Single quotes, semicolons, trailing commas (`all`), 120-char print width, 2-space indent, LF line endings.
