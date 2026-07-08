# Adding a New Feature / Scenario — Step-by-Step Guide

This guide walks through the complete process of adding a new automated test scenario to the ChemRemSy Web Automation framework.

---

## Overview of the Flow

```
1. Write Feature (.feature)  →  Gherkin scenario in plain English
2. Add Locators (LocatorRepo) →  XPath/CSS selectors for new UI elements
3. Create Page Object (pages/) →  Business methods wrapping locators
4. Register in ScenarioContext →  Lazy getter so steps can use this.<pageName>
5. Write Step Definitions       →  Glue code connecting Gherkin to page objects
6. Add Test Data (if needed)   →  CSV rows + .env passwords
7. Tag & Run                   →  Execute, verify, commit
```

---

## Step 1 — Write the Feature File

Create or edit a `.feature` file under `src/test/features/`.

```gherkin
# src/test/features/smoke/orders.feature
Feature: Order Management

  @Key:Order_01 @smoke
  Scenario: Create a new order
    Given Navigate to the application
    When Login with username "td.username" and password "td.password.admin"
    Then Navigate to the Orders page
    When Click on Create New Order button
    And Fill in order details from {td.orderinfo}
    Then Verify the order is created successfully
```

### Key conventions

| Pattern | Meaning |
|---------|---------|
| `@Key:Order_01` | Links the scenario to a row in `testData.csv` (column `Key`, value `Order_01`) |
| `@smoke` / `@regression` | Tag for selective execution (`npm run test:smoke`) |
| `"td.username"` | Replaced at runtime with the `username` column from test data |
| `"td.password.admin"` | Replaced with the value from `.env.passwords` |
| `{td.orderinfo}` | Custom type `{jObj}` — resolves to a JSON object from the test data column `orderinfo` |

---

## Step 2 — Add Locators to LocatorRepo

Open `src/pages/LocatorRepo.ts` and add your new locators **grouped with a comment header**:

```ts
// Order Page Objects
export const btnCreateNewOrder = '//button//*[contains(text(), "Create Order")]';
export const tbxOrderName = '//input[@formcontrolname="orderName"]';
export const tbxOrderQuantity = '//input[@formcontrolname="quantity"]';
export const btnSubmitOrder = '//button[@type="submit"]';
export const lblOrderSuccessMessage = '//div[contains(text(), "Order created successfully")]';
export const lblOrdersTitle = '//h1[contains(text(), "Orders")]';
```

### Naming conventions

| Prefix | Element type | Example |
|--------|-------------|---------|
| `btn` | Button | `btnSubmitOrder` |
| `tbx` | Text box / input | `tbxOrderName` |
| `lbl` | Label / text | `lblOrdersTitle` |
| `ddl` | Dropdown | `ddlOrderStatus` |
| `rdb` | Radio button | `rdbOrderType` |
| `chk` | Checkbox | `chkTermsAccepted` |
| `tab` | Tab | `tabOrderDetails` |
| `lnk` | Link | `lnkViewOrder` |
| `frm` | Form | `frmHybridTypes` |
| `lst` | List | `lstSearchResults` |

---

## Step 3 — Create the Page Object

Create a new file in `src/pages/`:

```ts
// src/pages/OrdersPage.ts
import { Page } from '@playwright/test';
import Basepage from './Basepage';
import { HTMLSubStepLogger } from '../support/htmlSubStepLogger';
import {
  btnCreateNewOrder,
  tbxOrderName,
  tbxOrderQuantity,
  btnSubmitOrder,
  lblOrderSuccessMessage,
  lblOrdersTitle,
} from './LocatorRepo';

export default class OrdersPage extends Basepage {
  constructor(page: Page, subStepLogger: HTMLSubStepLogger) {
    super(page, subStepLogger);
  }

  async verifyOrdersPageDisplayed(): Promise<void> {
    await this.verifyElementIsVisible(lblOrdersTitle, 'Orders Title');
  }

  async clickCreateNewOrder(): Promise<void> {
    await this.waitAndClick(btnCreateNewOrder, 'Create New Order');
  }

  async fillOrderDetails(orderDetails: Record<string, string>): Promise<void> {
    await this.typeText(tbxOrderName, orderDetails.name, 'Order Name');
    await this.typeText(tbxOrderQuantity, orderDetails.quantity, 'Quantity');
  }

  async submitOrder(): Promise<void> {
    await this.waitAndClick(btnSubmitOrder, 'Submit Order');
  }

  async verifyOrderCreatedSuccessfully(): Promise<void> {
    await this.verifyElementIsVisible(lblOrderSuccessMessage, 'Order Success Message');
  }
}
```

### Rules

- **Only page objects import from LocatorRepo** — never step definitions.
- Each public method represents a **business action** (e.g., `fillOrderDetails`), not a raw click.
- **Reusable UI interaction methods belong in `Basepage`** — any helper not specific to a single page must be defined in `Basepage` so all domain-specific pages inherit it.
- Use the inherited `Basepage` helpers:

#### Element Interaction

| Method | Use for |
|--------|---------|
| `waitAndClick(locator, name)` | Click with auto-wait + logging |
| `waitForEnableThenClick(locator, name?, timeout?)` | Wait for element to become enabled then click — use for buttons that transition from disabled to enabled |
| `typeText(locator, text, name)` | Type into input (fills/replaces) |
| `typePassword(locator, text, name)` | Type with masked logging |
| `clearText(locator, name)` | Clear an input field |
| `check(locator, name)` / `uncheck(locator, name)` | Toggle a checkbox |
| `goto(path)` | Navigate to a URL path |
| `waitForElement(locator, timeout?)` | Wait for element to be visible |
| `waitForElementHasValue(locator, name?, timeout?)` | Wait for an input to auto-populate a value; returns the value — use after actions that trigger auto-fill (e.g. selecting a code that fills related fields) |
| `waitforLoadingToComplete()` | Wait for DOM content loaded |

#### Assertions & State Checks

| Method | Use for |
|--------|---------|
| `verifyText(locator, expected, name)` | Assert visible text (soft failure) |
| `verifyPartialText(locator, expected, name)` | Assert visible text contains expected (soft failure) |
| `verifyInputText(locator, expected, name)` | Assert input value (soft failure) |
| `verifyElementIsVisible(locator, name?, timeout?)` | Assert element is visible |
| `verifyElementIsNotVisible(locator, name?, timeout?)` | Assert element is hidden |
| `verifyElementIsEnabled(locator, name?, timeout?)` | Assert element is enabled (auto-retries) |
| `verifyElementIsDisabled(locator, name?, timeout?)` | Assert element is disabled (auto-retries) |
| `verifyElementIsClickable(locator, name?, timeout?)` | Soft assert element is both visible and enabled (clickable) |
| `verifyToastMessage(expected, name?)` | Assert a toast/snackbar message appears |
| `verifyValidationErrorMessage(locator, expected, name?)` | Assert an inline validation error |
| `verifyAndDismissDialog(...)` / `verifyAndDismissMatDialog(...)` | Assert a dialog and dismiss it |
| `verifyNoDialogIsVisible(...)` | Assert no dialog is currently shown |
| `isElementVisible(locator, timeout?)` | Returns boolean |
| `isElementEnabled(locator, timeout?)` | Returns boolean (checks `disabled` attr) |
| `isElementClickable(locator, timeout?)` | Returns boolean — true if visible and enabled |
| `doesElementExist(locator, timeout?)` | Returns boolean (attached in DOM) |
| `getText(locator)` | Read text content |
| `getInputText(locator)` | Read input value |

#### Static Dropdowns (mat-select with fixed options)

| Method | Use for |
|--------|---------|
| `selectDropdownByExactText(locator, optionText)` | Select by exact visible text (regex match) |
| `selectDropdownByIndex(locator, index, name?)` | Select by 1-based index, returns selected text |
| `selectDropdownByXPath(locator, optionText, template?)` | Select via XPath template |
| `getDropdownOptions(locator)` | Read all option texts (opens/closes) |
| `getSelectedValueFromDropdown(locator)` | Read currently selected value |
| `verifyDropdownOptions(locator, name, expected[])` | Compare options, report missing/extra |
| `verifyDropdownItemDisabledByIndex(locator, index, name?)` | Verify nth option is disabled |

#### Dynamic Dropdowns (searchable mat-select, API-loaded options)

| Method | Use for |
|--------|---------|
| `searchAndSelectInDynamicDropdownByIndex(locator, keyword, name?, index?)` | Search + select by index (default 1) |
| `searchAndSelectInDynamicDropdown(locator, keyword, optionText, name?)` | Search + select by exact text |
| `searchInDynamicDropdown(locator, keyword)` | Search, return options (leaves open) |
| `getDynamicDropdownOptions(locator)` | Read all loaded options |
| `selectFromDynamicDropdown(locator, optionText, name?)` | Select from initial items (no search) |
| `verifyItemIsDisabledInDropdown(locator, keyword, optionText, name?)` | Search + verify option is disabled |
| `verifyDynamicDropdownOptionsInOrder(locator, name, expected[])` | Open dropdown, read all options, compare position-by-position against expected list (soft failures per mismatch) |

#### Passing Data Between Steps

Use `this.testData` (a `Record<string, any>` on ScenarioContext) to store/retrieve values across steps within the same scenario:

```ts
// In one step:
this.testData.selectedProducer = await this.materialPage.searchAndSelectFirstProducer(keyword);

// In a later step:
const producerName = this.testData.selectedProducer;
```

---

## Step 4 — Register in ScenarioContext

Open `src/support/ScenarioContext.ts` and add:

### 4a. Import the page class

```ts
import OrdersPage from '../pages/OrdersPage';
```

### 4b. Add private field + lazy getter

```ts
// In the class body, alongside the other page getters:

private _ordersPage?: OrdersPage;

get ordersPage(): OrdersPage {
  if (!this._ordersPage) this._ordersPage = new OrdersPage(this.page, this.subStepLogger);
  return this._ordersPage;
}
```

That's it — now any step can use `this.ordersPage.someMethod()`.

---

## Step 5 — Write Step Definitions

Create a new file in `src/test/steps/`:

```ts
// src/test/steps/OrdersSteps.ts
import { Given, When, Then } from '@cucumber/cucumber';
import { ScenarioContext } from '../../support/ScenarioContext';

Then('Navigate to the Orders page', async function (this: ScenarioContext) {
  await this.homePage.navigateToOrdersPage();
  await this.ordersPage.verifyOrdersPageDisplayed();
});

When('Click on Create New Order button', async function (this: ScenarioContext) {
  await this.ordersPage.clickCreateNewOrder();
});

When('Fill in order details from {jObj}', async function (this: ScenarioContext, orderDetails) {
  await this.ordersPage.fillOrderDetails(orderDetails);
});

Then('Verify the order is created successfully', async function (this: ScenarioContext) {
  await this.ordersPage.verifyOrderCreatedSuccessfully();
});
```

### Rules

- **Always type `this` as `ScenarioContext`** — gives access to all page getters and world state.
- **Never instantiate pages** — use `this.ordersPage` (lazy-cached by ScenarioContext).
- **No logging in steps** — page objects and Basepage handle sub-step logging automatically.
- **Keep steps thin** — one or two page method calls per step, no business logic.

> ### ⛔ IMPORTANT — No Locators in Step Definitions
>
> Step definition files must **never** import from `LocatorRepo` or use locators/selectors directly.
> All UI interactions must go through **page object methods**.
>
> **Why?** Steps describe *what* the user does in business terms. *How* the UI is interacted with
> (which XPath, which CSS selector) is an implementation detail that belongs in page objects.
> This keeps steps readable, reusable, and resilient to UI changes — if a locator changes,
> you update one page object method, not dozens of step files.
>
> ❌ **Wrong** — locator used directly in step file:
> ```ts
> import { tbx_OrderName } from '../pages/LocatorRepo';
>
> When('User enters the order name {string}', async function (this: ScenarioContext, name: string) {
>   await this.page.fill(tbx_OrderName, name);     // BAD: locator in step file
> });
> ```
>
> ✅ **Correct** — step delegates to page object:
> ```ts
> When('User enters the order name {string}', async function (this: ScenarioContext, name: string) {
>   await this.ordersPage.enterOrderName(name);     // GOOD: page object handles locator
> });
> ```
>
> The page object owns the locator internally:
> ```ts
> // src/pages/OrdersPage.ts
> import { tbx_OrderName } from './LocatorRepo';
>
> async enterOrderName(name: string) {
>   await this.typeText(tbx_OrderName, name, 'Order Name');
> }
> ```

---

## Step 6 — Add Test Data (if needed)

### 6a. CSV test data

Edit `src/resources/data/testData.csv` (pipe-delimited):

```
Key|Env|username|orderinfo
Order_01|STG|uie27734|{"name": "Test Order 001", "quantity": "50"}
Order_01|PRD|uie27734|{"name": "Test Order 001", "quantity": "50"}
```

- The `Key` column matches the `@Key:Order_01` tag on the scenario.
- The `Env` column filters by the current environment (STG/PRD).
- JSON columns (like `orderinfo`) are parsed by the `{jObj}` custom type in step parameters.

### 6b. Passwords

If you need new credentials, add them to `src/resources/data/.env.passwords`:

```
password.admin=$Adm!nO0O0
password.readonly=R3ad0nly!
```

Reference in feature files as `"td.password.admin"`.

### 6c. Dynamic expressions (random / generated data)

Instead of hard-coding unique values in test data, use **inline expressions** with the `#FunctionName(args)` syntax. Expressions can be placed in CSV/JSON cell values or directly in `.feature` step text — they are resolved at runtime before each scenario.

#### Available expressions

| Expression | Description | Example input | Example output |
|---|---|---|---|
| `#RandStr(n)` | Random alphabetic string of length `n` | `"Supplier #RandStr(5)"` | `"Supplier xKqPm"` |
| `#RandStr(n,chars)` | Random string including special characters | `"User #RandStr(8,@# )"` | `"User aB@c #De"` |
| `#RandInt(n)` | Random integer with exactly `n` digits | `"INV-#RandInt(4)"` | `"INV-3847"` |
| `#RandIntBtw(min,max)` | Random integer between `min` and `max` | `"Select option #RandIntBtw(1,5)"` | `"Select option 3"` |
| `#RandFloat(n,m)` | Random float with `n` integer and `m` decimal digits | `"Enter price #RandFloat(3,2)"` | `"Enter price 123.45"` |

#### In CSV test data

```
Key|Env|supplierName|invoiceNumber
Supplier_01|STG|Automation #RandStr(5)|INV-#RandInt(6)
```

The `supplierName` column will resolve to something like `"Automation xKqPm"` before `td.*` replacement happens in steps.

#### Directly in .feature step text

```gherkin
When Enter "Automation #RandStr(5)" as the supplier name
And Enter "#RandInt(6)" as the invoice number
```

#### Key behaviour

- Each occurrence generates a **fresh random value** — two `#RandStr(5)` in the same scenario produce different strings.
- Unknown expressions (e.g., `#Foo(1)`) are **left as-is** — no errors thrown.
- Resolution order: CSV/JSON values are resolved first, then `td.*` placeholders are substituted, then any remaining expressions in step text are resolved.

### 6d. Reusing one generated value across multiple steps

Because each inline `#...` expression resolves independently, writing `#RandIntBtw(0,17)` in two steps yields **two different** numbers. To generate a value **once** and reuse the **same** value across several steps, put the expression in a **test-data column** and reference it with `td.*`.

Test data values are resolved **once per scenario** (before `td.*` substitution), so every `td.*` referencing that column gets the identical value.

```
Key|Env|username|randomIndex
CRM_01|STG|uie27734|#RandIntBtw(0,17)
```

```gherkin
# Both steps use the SAME random index resolved at scenario start:
And I store API response field "data[td.randomIndex].name" as "usedMaterialName"
And I store API response field "data[td.randomIndex].id" as "usedMaterialId"
```

- Keep the bounds within the available data size (e.g. an array that always has ≥ 18 items for `#RandIntBtw(0,17)`) to avoid an undefined-path error.
- This also works for any reused string/number, not just indices (e.g. a name generated once and asserted later).

### 6e. Capturing a value from an API response and reusing it

API step definitions can store a value from a response and reuse it later in a request **path**, **body**, or **params** via `td.*`. Unlike CSV `td.*` (resolved once in the `Before` hook), these placeholders are resolved **at request time** inside the API steps — so values captured mid-scenario work.

```gherkin
When I send a POST request to "material_management" at "/search" with body {"searchType":"REGULAR","class1Id":"CRM","limit":1,"page":1}
And I store API response field "data[0].id" as "targetId"
# Reused at runtime in a later request path:
When I send a GET request to "material_management" at "/td.targetId"
```

- `I store API response field "<jsonPath>" as "<name>"` — stores a single field (supports dot + `[index]` notation).
- `I store full API response as "<name>"` — stores the whole body; index into it later, e.g. `td.searchResults.data[0].id`.
- Runtime `td.*` resolution applies only inside the API request steps (path/body/params).

### 6f. Custom step parameter types

Two custom Cucumber parameter types (`src/support/customTypes.ts`) let steps accept structured arguments instead of plain strings:

| Type | Matches | Parsed into | Example step text |
|---|---|---|---|
| `{jObj}` | inline `{...}` (single **or** double quotes) | a JS object | `... with body {"q":"rubber","limit":5}` |
| `{list}` | a `"..."` quoted value | a `string[]` (comma-split, trimmed) | `Verify options "Active, Inactive, Draft"` |

```ts
// Step using {jObj}
When('I send a POST request to {string} at {string} with body {jObj}',
  async function (this: ScenarioContext, service: string, path: string, body: Record<string, unknown>) { ... });

// Step using {list}
Then('the dropdown shows options {list}',
  async function (this: ScenarioContext, expected: string[]) { ... });
```

All of the techniques above compose — e.g. a `{jObj}` body can contain `td.*` placeholders and `#...` expressions.

---

## Step 7 — Tag, Run & Verify

### Tag your scenario for development

Add `@inprogress` while developing:

```gherkin
@Key:Order_01 @smoke @inprogress
Scenario: Create a new order
```

### Run

```bash
# Run just your new scenario
npm run test:inprogress

# Headed with slow-mo for debugging
HEADLESS=false SLOW_MO=500 npm run test:inprogress
```

### Verify

1. Check terminal output — all steps green
2. Open `test-results/reports/index.html` for the HTML report
3. Remove `@inprogress` tag when the scenario is stable
4. Commit — pre-commit hooks will auto-lint and format

---

## Quick Checklist

```
☐  Feature file written with @Key and test tags
☐  Locators added to LocatorRepo.ts with correct prefix
☐  Page object created extending Basepage
☐  Page object registered in ScenarioContext (import + lazy getter)
☐  Step definitions created using this.<pageName>
☐  Test data added to CSV (and .env.passwords if needed)
☐  Tests pass with npm run test:inprogress
☐  @inprogress tag removed
☐  Code committed (lint + format enforced by pre-commit hook)
```

---

## Timing Configuration

All wait timeouts and settle delays used in `Basepage` are driven by a single JSON file:

**`src/helper/commonConfig/configuration.json`**

```json
{
  "defaultTimeOut": 30000,
  "hookTimeOut": 60000,
  "settleDelay": 10000,
  "debounceDelay": 1500
}
```

| Key | Default | Purpose |
|-----|---------|---------|
| `defaultTimeOut` | `30000` ms (30 s) | Maximum wait used for element interactions — `waitFor`, `verifyElementIsVisible`, dropdown opens, etc. Also set as Cucumber's per-step timeout via `setDefaultTimeout` in `hooks.ts`. |
| `hookTimeOut` | `60000` ms (60 s) | Timeout for the `Before`/`After` hooks in `hooks.ts` (browser/context setup, test-data loading, screenshot/teardown). Separate from `defaultTimeOut`. |
| `settleDelay` | `10000` ms | Short wait used as the default timeout for click/interaction helpers (`waitAndClick`, spinner waits) and after dropdown interactions, to let the UI settle before the next action. |
| `debounceDelay` | `1500` ms | Debounce wait applied after typing into a dynamic (searchable, API-loaded) dropdown, so the framework waits for the search request to fire and options to reload. |

`Basepage` imports these constants directly:

```ts
import { defaultTimeOut, settleDelay, debounceDelay } from '../helper/commonConfig/configuration.json';
```

`hooks.ts` imports the whole config and uses `defaultTimeOut` (step timeout) and `hookTimeOut` (hook timeout):

```ts
import * as configuration from '../helper/commonConfig/configuration.json';

setDefaultTimeout(configuration.defaultTimeOut);
Before({ timeout: configuration.hookTimeOut }, async function (...) { ... });
```

### When to change these values

- **Increase `defaultTimeOut`** if tests fail with timeout errors in slow/staging environments.
- **Increase `hookTimeOut`** if setup/teardown (browser launch, data load, screenshots) times out.
- **Increase `settleDelay`** if dropdowns or dynamic lists are still loading when the next interaction fires.
- **Increase `debounceDelay`** if dynamic dropdown options have not finished reloading after a search keystroke.
- **Never hard-code `page.waitForTimeout(500)` or similar magic numbers** in page objects — use these constants instead so the values stay in one place.

---

## Adding Navigation from an Existing Page

If you need to navigate to your new page from an existing page (e.g., HomePage), add a method there too:

```ts
// src/pages/HomePage.ts — add:
async navigateToOrdersPage(): Promise<void> {
  await this.waitAndClick(sidenavOrders, 'Orders');
}
```

And the corresponding locator in `LocatorRepo.ts`:

```ts
export const sidenavOrders = '//mat-sidenav//span[text()="Orders"]';
```

No changes needed in step files — they already call `this.homePage.navigateToOrdersPage()`.
