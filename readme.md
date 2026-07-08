# Playwright (TS) + Cucumber (BDD) — CRM Web QA Automation

Behaviour-driven test automation framework using **Playwright** (browser automation) and **Cucumber** (BDD scenarios written in Gherkin). TypeScript provides static typing across the entire codebase.

---

## Features

1. Rich HTML report with screenshots, videos & step logs
2. Multi-environment support (STG / PRD)
3. Parallel scenario execution
4. Rerun only failed scenarios
5. Retry failed tests on CI
6. GitHub Actions integration with downloadable report
7. Page Object Model with lazy-cached page instances per scenario
8. Soft assertions — collect failures across steps, report at end of scenario
9. ESLint + Prettier enforced via pre-commit hooks (Husky + lint-staged)

---

## Architecture

```
┌─────────────────────────────────────────────────┐
│  Feature Files (.feature)  →  Step Definitions  │
│         Gherkin BDD scenarios                   │
└───────────────────┬─────────────────────────────┘
                    │
          ┌─────────▼──────────┐
          │   ScenarioContext  │  ← Cucumber World
          │  (per-scenario)    │  page, logger, testData,
          │                    │  soft-assert state,
          │                    │  lazy page object cache
          └────┬──────────┬────┘
               │          │
     ┌─────────▼──┐  ┌────▼──────────┐
     │ Page Objects│  │    Hooks      │
     │ (POM)       │  │ Before/After  │
     │ LocatorRepo │  │ browser setup │
     └─────────┬───┘  └──────────────┘
               │
     ┌─────────▼──────────────┐
     │   Playwright Browser   │
     │   (Chromium/Firefox/   │
     │    WebKit)             │
     └────────────────────────┘

Config  → config/cucumber.js
Env     → src/helper/env/.env.STG | .env.PRD
Data    → src/resources/data/testData.csv
```

---

## Project Structure

```
src/
├── pages/                  Page Object Models (one class per screen)
│   └── LocatorRepo.ts      Centralised XPath/CSS locator constants
├── test/
│   ├── features/           Gherkin .feature files
│   └── steps/              TypeScript step definitions
├── support/
│   ├── ScenarioContext.ts  Cucumber World — per-scenario state & page cache
│   ├── hooks.ts            Browser lifecycle, tracing, screenshots, video
│   ├── customTypes.ts      Custom Cucumber parameter types (jObj, list)
│   └── htmlSubStepLogger.ts Sub-step HTML logging
├── helper/
│   ├── browsers/           Browser launch (env-driven headless/slowMo)
│   ├── env/                .env files per environment
│   ├── commonConfig/       configuration.json (timeout)
│   ├── report/             Report generation (init, report, runner)
│   ├── parsers/            CSV test data parser
│   ├── types/              TypeScript declaration files
│   └── wrapper/
│       └── assert.ts       Hard & soft assertion helpers
config/
└── cucumber.js             Cucumber profiles (default, rerun)
test-results/               Generated reports, screenshots, videos, traces
```

---

## Get Started

### Prerequisites

- Node.js ≥ 18
- npm ≥ 9

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Install Playwright browsers
npx playwright install

# 3. Set up git hooks (runs automatically via `prepare` script on install)
npm run prepare
```

---

## Running Tests

### Standard runs

```bash
# All tests (STG)
npm run test:all

# Smoke tests
npm run test:smoke

# Regression tests
npm run test:regression

# In-progress / WIP tests
npm run test:inprogress

# Sanity tests (PRD)
npm run test:sanity

# Rerun only previously failed scenarios
npm run test:failed
```

### Browser display mode

By default all runs are **headless** (no browser window). Override with env vars:

```bash
# Headed — see the browser window
HEADLESS=false npm run test:inprogress

# Headed with slow motion (500 ms per action) — good for debugging
HEADLESS=false SLOW_MO=500 npm run test:inprogress

# Choose a different browser (chrome | firefox | webkit)
npm run test:inprogress --BROWSER=firefox
```

### Environment

```bash
# Staging (default)
cross-env ENV=STG npm run test:all

# Production
cross-env ENV=PRD npm run test:sanity
```

### Run by tag

```bash
npm run test:smoke            # @smoke
npm run test:regression       # @regression
npm run test:inprogress       # @inprogress

# Ad-hoc tag
cross-env ENV=STG TAGS="--tags @myTag" npx ts-node src/helper/report/runCucumberWithReport.ts
```

---

## Code Quality

```bash
# Lint
npm run lint

# Lint with auto-fix
npm run lint:fix

# Format with Prettier
npm run format

# Check formatting without writing
npm run format:check
```

Pre-commit hooks (Husky + lint-staged) automatically run `eslint --fix` and `prettier --write` on staged `.ts` files before every commit.

---

## Reports

After each run, open:

```
test-results/reports/index.html   ← Multiple Cucumber HTML report
test-results/cucumber-report.html ← Default Cucumber HTML report
test-results/screenshots/         ← Failure screenshots
test-results/videos/              ← Failure videos
test-results/trace/               ← Playwright traces (open with npx playwright show-trace <file>)
```

---

## Key Design Decisions

| Decision | Detail |
|---|---|
| **ScenarioContext** | Extends Cucumber's `World` — all per-scenario state (page, logger, soft-assert buckets, test data) lives here. No global singletons. Enables safe parallel execution. |
| **Lazy page cache** | Each page object (`this.loginPage`, `this.producersPage`, etc.) is created once per scenario on first access. Steps never call `new XyzPage(...)`. |
| **LocatorRepo** | Single file of XPath/CSS locator constants. Only imported by page objects — never by step definitions. |
| **Soft assertions** | Failed verifications are collected and reported at the end of the scenario rather than stopping execution immediately. |
| **Headless via env** | `HEADLESS=false` shows the browser; default is headless for CI compatibility. `SLOW_MO=<ms>` adds per-action delay for visual debugging. |