import { expect, Locator, Page } from '@playwright/test';
import { HTMLSubStepLogger } from '../support/htmlSubStepLogger';
// Imported settleDelay alongside defaultTimeOut
import { defaultTimeOut, settleDelay, debounceDelay } from '../helper/commonConfig/configuration.json';

export default class Basepage {
  constructor(
    protected page: Page,
    protected subStepLogger: HTMLSubStepLogger,
  ) {}

  async waitforLoadingToComplete(): Promise<void> {
    await this.page.waitForLoadState('domcontentloaded');
  }

  async waitForElement(locator: string, timeout: number = defaultTimeOut): Promise<Locator> {
    const element = this.page.locator(locator);
    await element.waitFor({ state: 'visible', timeout });
    return element;
  }

  async goto(path: string) {
    const baseUrl = process.env.BASEURL;
    if (!baseUrl) {
      throw new Error(' BASEURL is undefined. Check your .env file and dotenv.config()');
    }

    const url = new URL(path, baseUrl).toString();
    const response = await this.page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: defaultTimeOut,
    });

    if (!response || !response.ok()) {
      throw new Error(`Navigation failed: ${response?.status()} ${response?.statusText()} for URL: ${url}`);
    }
  }

  async waitAndClick(locator: string, objName: string = '', timeout: number = settleDelay) {
    const element = await this.waitForElement(locator, timeout);
    await element.click();
    await this.subStepLogger.success(`Clicked on element: ${objName || locator}`);
  }

  async waitForEnableThenClick(locator: string, objName: string = '', timeout: number = defaultTimeOut) {
    const element = this.page.locator(locator).first();
    await element.waitFor({ state: 'visible', timeout });
    await expect(element).toBeEnabled({ timeout });
    await this.page.locator('body').click();
    await element.click();
    await this.subStepLogger.success(`Successfully waited for and clicked on element: ${objName || locator}`);
  }

  /**
   * Click an element that may be reported as "outside of the viewport" (e.g. tabs in a
   * paginated/scrolled header). Scrolls it into view and falls back to a direct DOM click
   * if the normal actionable click cannot land.
   */
  async scrollIntoViewAndClick(locator: string, objName: string = '', timeout: number = settleDelay) {
    const element = this.page.locator(locator).first();
    await element.waitFor({ state: 'visible', timeout: defaultTimeOut });
    await element.scrollIntoViewIfNeeded().catch(() => {});
    try {
      await element.click({ timeout });
    } catch {
      await element.dispatchEvent('click');
    }
    await this.subStepLogger.success(`Clicked on element: ${objName || locator}`);
  }

  async waitAndClickFirst(locator: string, objName: string = '', timeout: number = settleDelay) {
    const element = await this.page.locator(locator).first();

    await element.waitFor({ state: 'visible', timeout: defaultTimeOut });
    await element.click();
    await this.subStepLogger.success(`Clicked on first matching element: ${objName || locator}`);
  }

  /**
   * Wait for an in-button loading spinner to appear and then disappear.
   * Useful after clicking an action button that shows an inline spinner while processing.
   */
  async waitForButtonSpinnerToDisappear(buttonLocator: string, timeout: number = settleDelay): Promise<void> {
    const spinner = this.page
      .locator(buttonLocator)
      .locator('mat-spinner, mat-progress-spinner, .mdc-circular-progress, .mat-mdc-progress-spinner');
    await spinner
      .first()
      .waitFor({ state: 'visible', timeout: settleDelay })
      .catch(() => {});
    await spinner
      .first()
      .waitFor({ state: 'hidden', timeout })
      .catch(() => {});
  }

  async navigateTo(link: string) {
    await this.page.locator(link).click();
  }

  async waitForURL(expectedURL: string | RegExp, timeout: number = defaultTimeOut) {
    if (typeof expectedURL === 'string') {
      const escaped = expectedURL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      await expect(this.page).toHaveURL(new RegExp(escaped), { timeout });
      return;
    }
    await expect(this.page).toHaveURL(expectedURL, { timeout });
  }

  async waitForURLAfterAction(
    action: () => Promise<void>,
    expectedURL: string | RegExp,
    timeout: number = defaultTimeOut,
  ) {
    await Promise.all([action(), this.page.waitForURL(expectedURL, { timeout })]);
  }

  async typeText(locator: string, text: string, objName: string = '') {
    const element = await this.waitForElement(locator, settleDelay);
    await element.fill(text);
    await this.subStepLogger.success(`Typed ${text} into element: ${objName || locator}`);
  }

  async clearText(locator: string, objName: string = '') {
    const element = await this.waitForElement(locator, settleDelay);
    await element.clear();
    await this.subStepLogger.success(`Cleared text from element: ${objName || locator}`);
  }

  async typePassword(locator: string, text: string, objName: string = '') {
    const element = await this.waitForElement(locator, settleDelay);
    await element.fill(text);
    await this.subStepLogger.success(`Typed ******** into element: ${objName || locator}`);
  }

  async selectOption(locator: string, value: string, objName: string = '') {
    const element = await this.waitForElement(locator, settleDelay);
    await element.selectOption({ label: value });
    await this.subStepLogger.success(`Selected option ${value} in element: ${objName || locator}`);
  }

  async check(locator: string, objName: string = '') {
    const element = await this.waitForElement(locator, settleDelay);
    await element.check();
    await this.subStepLogger.success(`Checked element: ${objName || locator}`);
  }

  async uncheck(locator: string, objName: string = '') {
    const element = await this.waitForElement(locator, settleDelay);
    await element.uncheck();
    await this.subStepLogger.success(`Unchecked element: ${objName || locator}`);
  }

  async getText(locator: string): Promise<string | null> {
    const element = await this.waitForElement(locator, settleDelay);
    return await element.textContent();
  }

  async getInputText(locator: string): Promise<string | null> {
    const element = await this.waitForElement(locator, settleDelay);
    return await element.inputValue();
  }

  async getSelectedValueFromDropdown(locator: string): Promise<string> {
    const element = await this.waitForElement(locator, settleDelay);
    return (await element.textContent())?.trim() || '';
  }

  /**
   * Poll a text reader until it satisfies `matches` or the timeout elapses.
   * Returns the outcome and the last value read.
   */
  private async pollForText(
    read: () => Promise<string | null>,
    matches: (actual: string | null) => boolean,
    timeout: number,
  ): Promise<{ passed: boolean; actual: string | null }> {
    const deadline = Date.now() + timeout;
    const pollInterval = 250;
    let actual: string | null;

    do {
      try {
        actual = await read();
      } catch {
        actual = null;
      }
      if (matches(actual)) {
        return { passed: true, actual };
      }
      if (Date.now() >= deadline) break;
      await this.page.waitForTimeout(Math.min(pollInterval, Math.max(0, deadline - Date.now())));
    } while (Date.now() < deadline);

    return { passed: false, actual };
  }

  private async logTextVerification(passed: boolean, name: string, expected: string, actual: string | null) {
    if (passed) {
      await this.subStepLogger.success(`Text verification passed for ${name}: "${actual}"`);
      return;
    }
    await this.subStepLogger.softFailure(
      `Text verification failed for ${name}. Expected: "${expected}", Actual: "${actual}"`,
    );
  }

  private getNormalizedText(locator: string): Promise<string | null> {
    return this.page
      .locator(locator)
      .first()
      .textContent()
      .then((text) => text?.replace(/\n/g, ' ').trim() ?? null);
  }

  async verifyText(locator: string, expectedText: string, objName: string = '', timeout: number = settleDelay) {
    const expected = expectedText.trim();
    const { passed, actual } = await this.pollForText(
      () => this.getNormalizedText(locator),
      (a) => a === expected,
      timeout,
    );
    await this.logTextVerification(passed, objName || locator, expectedText, actual);
  }

  async verifyPartialText(locator: string, expectedText: string, objName: string = '', timeout: number = settleDelay) {
    const expected = expectedText.trim();
    const { passed, actual } = await this.pollForText(
      () => this.getNormalizedText(locator),
      (a) => a !== null && a.includes(expected),
      timeout,
    );
    await this.logTextVerification(passed, objName || locator, expectedText, actual);
  }

  async verifyInputText(locator: string, expectedText: string, objName: string = '', timeout: number = settleDelay) {
    const expected = expectedText.trim();
    const { passed, actual } = await this.pollForText(
      () =>
        this.page
          .locator(locator)
          .first()
          .inputValue()
          .then((v) => v?.trim() ?? null),
      (a) => a === expected,
      timeout,
    );
    await this.logTextVerification(passed, objName || locator, expectedText, actual);
  }

  async doesElementExist(locator: string, timeout: number = settleDelay): Promise<boolean> {
    const element = this.page.locator(locator);
    await element
      .first()
      .waitFor({ state: 'attached', timeout })
      .catch(() => {});
    return (await element.count()) > 0;
  }

  async isElementVisible(locator: string, timeout: number = settleDelay): Promise<boolean> {
    const element = this.page.locator(locator);
    await element
      .first()
      .waitFor({ state: 'visible', timeout })
      .catch(() => {});
    return await element.first().isVisible();
  }

  async isElementNotVisible(locator: string, timeout: number = settleDelay): Promise<boolean> {
    const element = this.page.locator(locator).first();
    await element.waitFor({ state: 'hidden', timeout }).catch(() => {});
    return !(await element.isVisible());
  }

  async verifyElementIsVisible(locator: string, objName: string = '', timeout: number = settleDelay) {
    const isVisible = await this.isElementVisible(locator, 60000);
    if (isVisible) {
      await this.subStepLogger.success(`Element is visible: ${objName || locator}`);
      return;
    }
    await this.subStepLogger.failure(`Element is NOT visible: ${objName || locator}`);
  }

  async waitForElementHasValue(
    locator: string,
    objName: string = '',
    timeout: number = defaultTimeOut,
  ): Promise<string> {
    const element = this.page.locator(locator);

    try {
      // Uses the structural Regex rule (/.+/) to wait dynamically until the value attribute contains text
      await expect(element).toHaveValue(/.+/, { timeout });

      const actualValue = await element.inputValue();
      await this.subStepLogger.success(`Success: ${objName || locator} successfully loaded value: "${actualValue}"`);
      return actualValue;
    } catch (err) {
      const fallbackValue = await element.inputValue().catch(() => 'Unreadable');
      await this.subStepLogger.failure(
        `Hard Failure: ${objName || locator} remained empty or unreadable. Current value: "${fallbackValue}"`,
      );
      throw err;
    }
  }

  async verifyElementIsNotVisible(locator: string, objName: string = '', timeout: number = settleDelay) {
    if (await this.isElementNotVisible(locator, timeout)) {
      await this.subStepLogger.success(`Element is not visible as expected: ${objName || locator}`);
      return;
    }
    await this.subStepLogger.failure(`Element is visible but expected to be hidden: ${objName || locator}`);
  }

  async isElementEnabled(locator: string, timeout: number = settleDelay): Promise<boolean> {
    const element = this.page.locator(locator).first();
    try {
      await expect(element).toBeEnabled({ timeout });
      return true;
    } catch {
      return false;
    }
  }

  async verifyElementIsEnabled(locator: string, objName: string = '', timeout: number = settleDelay) {
    if (await this.isElementEnabled(locator, timeout)) {
      await this.subStepLogger.success(`Element is enabled: ${objName || locator}`);
      return;
    }
    await this.subStepLogger.softFailure(`Element is disabled but expected to be enabled: ${objName || locator}`);
  }

  async isElementDisabled(locator: string, timeout: number = settleDelay): Promise<boolean> {
    const element = this.page.locator(locator).first();
    try {
      await expect(element).toBeDisabled({ timeout });
      return true;
    } catch {
      return false;
    }
  }

  async verifyElementIsDisabled(locator: string, objName: string = '', timeout: number = settleDelay) {
    if (await this.isElementDisabled(locator, timeout)) {
      await this.subStepLogger.success(`Element is disabled as expected: ${objName || locator}`);
      return;
    }
    await this.subStepLogger.softFailure(`Element is enabled but expected to be disabled: ${objName || locator}`);
  }

  async verifyElementIsClickable(locator: string, objName: string = '', timeout: number = defaultTimeOut) {
    const element = this.page.locator(locator).first();
    // Ensure it is attached to the DOM first
    await element.waitFor({ state: 'attached', timeout }).catch(() => {});
    try {
      // toBeEnabled() implicitly checks that the element is both visible and enabled (clickable)
      await expect(element).toBeEnabled({ timeout });
      await this.subStepLogger.success(`Element is clickable: ${objName || locator}`);
    } catch {
      await this.subStepLogger.softFailure(
        `Element is NOT clickable (either hidden or disabled): ${objName || locator}`,
      );
    }
  }

  async isElementClickable(locator: string, timeout: number = defaultTimeOut): Promise<boolean> {
    const element = this.page.locator(locator).first();
    try {
      await element.waitFor({ state: 'visible', timeout });
      return await element.isEnabled({ timeout });
    } catch {
      return false;
    }
  }

  async getChildElements(parentLocator: string, childLocator: string): Promise<Locator[]> {
    const parentElement = await this.waitForElement(parentLocator, settleDelay);
    await parentElement.locator(childLocator).first().waitFor({ state: 'visible', timeout: settleDelay });
    const childElements = parentElement.locator(childLocator);
    return await childElements.all();
  }

  async selectDropdownByXPath(
    dropdownLocator: string,
    optionText: string,
    optionLocatorTemplate: string = `//mat-option//span[normalize-space()="{TEXT}"]`,
  ) {
    const dropdown = this.page.locator(dropdownLocator);
    await dropdown.waitFor({ state: 'visible', timeout: settleDelay });
    await dropdown.click();
    const optionLocator = optionLocatorTemplate.replace('{TEXT}', optionText);
    const option = this.page.locator(optionLocator);
    await option.waitFor({ state: 'visible', timeout: settleDelay });
    await option.click();

    // Brief settle for the selection to apply before dismissing the panel.
    await this.page.waitForTimeout(debounceDelay);
    await this.dismissDropdown();
    await this.subStepLogger.success(`Selected dropdown value: ${optionText}`);
  }

  static parseStringArray(values: string): string[] {
    return values
      .replace(/^\[|\]$/g, '')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  }

  async verifyValidationErrorMessage(message: string): Promise<boolean> {
    const locatorStr = `//mat-error[text()='${message}']`;
    const isVisible = await this.page.locator(locatorStr).isVisible();
    if (isVisible) {
      await this.subStepLogger.success(`Validation error message "${message}" is displayed.`);
    } else {
      await this.subStepLogger.failure(`Validation error message "${message}" is NOT displayed.`);
    }
    return isVisible;
  }

  async pressEscapeKey() {
    await this.page.keyboard.press('Escape');
  }

  // -------------------- Shared Dropdown Infrastructure --------------------

  private getDropdownPanel(): Locator {
    return this.page.locator('div.cdk-overlay-pane').getByRole('listbox');
  }

  protected async openDropdownPanel(dropdownLocator: string): Promise<Locator> {
    const dropdown = this.page.locator(dropdownLocator);
    await dropdown.waitFor({ state: 'visible', timeout: settleDelay });
    await dropdown.click();
    const panel = this.getDropdownPanel();
    await panel.waitFor({ state: 'visible', timeout: settleDelay });
    return panel;
  }

  protected async waitForOverlayDismiss(): Promise<void> {
    // Wait only for the dropdown's own option panel (listbox) to close — NOT a
    // .cdk-overlay-backdrop. A surrounding modal dialog (e.g. Add Producer/Plant)
    // keeps its own backdrop mounted the whole time it is open, so waiting for the
    // backdrop to detach blocks for the full timeout and destabilizes the browser
    // whenever a dropdown is used inside a dialog.
    await this.getDropdownPanel()
      .first()
      .waitFor({ state: 'hidden', timeout: settleDelay })
      .catch(() => {});
  }

  private async dismissDropdown(): Promise<void> {
    const panel = this.getDropdownPanel().first();
    // A searchable (dynamic) dropdown consumes the first Escape to clear its search
    // text rather than closing the panel, so press up to twice and confirm the panel
    // actually closes between presses.
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!(await panel.isVisible().catch(() => false))) return;
      await this.page.keyboard.press('Escape');
      // Only wait for the dropdown's option panel to close (dialog-safe — see
      // waitForOverlayDismiss), not the shared overlay backdrop/pane.
      await panel.waitFor({ state: 'hidden', timeout: settleDelay }).catch(() => {});
    }
  }

  protected locateOptionByExactText(optionText: string): Locator {
    return this.getDropdownPanel()
      .locator('mat-option')
      .filter({ hasText: new RegExp(`^\\s*${optionText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) });
  }

  protected async readOptionsFromPanel(excludeSelected: boolean = false): Promise<string[]> {
    const options = this.getDropdownPanel().locator('mat-option');
    const count = await options.count();
    const optionTexts: string[] = [];
    for (let i = 0; i < count; i++) {
      const opt = options.nth(i);
      if (!(await opt.isVisible())) continue;
      // Dynamic dropdowns pin the currently-selected value at the top (after the
      // "Reset selection" control) before listing the actual results; skip it.
      if (excludeSelected && (await this.isOptionSelected(opt))) continue;
      const text = (await opt.textContent())?.trim() || '';
      if (text && !this.isIgnoredDropdownControl(text) && text.length > 1) {
        optionTexts.push(text);
      }
    }
    return optionTexts;
  }

  // Control entries that are not real data options and must be ignored, e.g. the
  // "Reset selection" item a dynamic dropdown shows at the top once a value is selected.
  protected isIgnoredDropdownControl(text: string): boolean {
    const normalized = text.trim().toLowerCase();
    return normalized === 'close' || normalized === 'reset selection' || normalized === 'load more';
  }

  protected async isOptionSelected(option: Locator): Promise<boolean> {
    if ((await option.getAttribute('aria-selected')) === 'true') return true;
    const classes = (await option.getAttribute('class')) || '';
    return (
      classes.includes('mdc-list-item--selected') ||
      classes.includes('mat-mdc-option-selected') ||
      classes.includes('mat-selected')
    );
  }

  protected async isOptionDisabled(option: Locator): Promise<boolean> {
    return (
      (await option.getAttribute('aria-disabled')) === 'true' ||
      (await option.getAttribute('class'))?.includes('disabled') ||
      false
    );
  }

  // -------------------- Static Dropdown Public API --------------------

  async selectDropdownByExactText(dropdownLocator: string, optionText: string): Promise<void> {
    await this.openDropdownPanel(dropdownLocator);
    const option = this.locateOptionByExactText(optionText);
    await option.first().waitFor({ state: 'visible', timeout: settleDelay });
    await option.first().click();
    await this.waitForOverlayDismiss();
    await this.subStepLogger.success(`Selected dropdown value (exact): ${optionText}`);
  }

  async selectDropdownByIndex(dropdownLocator: string, index: number, objName: string = ''): Promise<string> {
    const panel = await this.openDropdownPanel(dropdownLocator);
    const option = panel.locator('mat-option').nth(index - 1);
    await option.waitFor({ state: 'visible', timeout: settleDelay });
    const optionText = (await option.textContent())?.trim() || '';
    await option.click();
    await this.waitForOverlayDismiss();
    await this.subStepLogger.success(`Selected item #${index} "${optionText}" from ${objName || 'dropdown'}`);
    return optionText;
  }

  async verifyDropdownItemDisabledByIndex(dropdownLocator: string, index: number, objName: string = ''): Promise<void> {
    const panel = await this.openDropdownPanel(dropdownLocator);

    const option = panel.locator('mat-option').nth(index - 1);
    await option.waitFor({ state: 'visible', timeout: settleDelay });
    const optionText = (await option.textContent())?.trim() || '';
    const isDisabled = await this.isOptionDisabled(option);
    await this.dismissDropdown();
    const label = `item #${index} "${optionText}" in ${objName || 'dropdown'}`;
    if (isDisabled) {
      await this.subStepLogger.success(`${label} is disabled as expected.`);
    } else {
      await this.subStepLogger.softFailure(`${label} is enabled but expected to be disabled.`);
    }
  }

  async getDropdownOptions(dropdownLocator: string): Promise<string[]> {
    await this.openDropdownPanel(dropdownLocator);
    const optionTexts = await this.readOptionsFromPanel();
    await this.dismissDropdown();
    return optionTexts;
  }

  async verifyDropdownOptions(dropdownLocator: string, dropdownName: string, expectedOptions: string[]): Promise<void> {
    const actualOptions = await this.getDropdownOptions(dropdownLocator);
    const normalizedActual = actualOptions.map((o) => o.toLowerCase());
    const normalizedExpected = expectedOptions.map((o) => o.toLowerCase());
    const missing = expectedOptions.filter((e) => !normalizedActual.includes(e.toLowerCase()));
    const extra = actualOptions.filter((a) => !normalizedExpected.includes(a.toLowerCase()));

    if (missing.length === 0 && extra.length === 0) {
      await this.subStepLogger.success(`${dropdownName}: All ${expectedOptions.length} expected options are present.`);
    } else {
      const messages: string[] = [];
      if (missing.length > 0) {
        messages.push(`Missing (${missing.length}): ${missing.join(', ')}`);
      }
      if (extra.length > 0) {
        messages.push(`Extra (${extra.length}): ${extra.join(', ')}`);
      }
      await this.subStepLogger.softFailure(`${dropdownName} mismatch — ${messages.join(' | ')}`);
    }
  }

  // -------------------- Dynamic Dropdown Helpers --------------------

  private async waitForDynamicDropdownToLoad(timeout: number = defaultTimeOut): Promise<void> {
    const loadingIndicator = this.page.locator('div.cdk-overlay-pane').getByText('Loading...');
    await loadingIndicator.waitFor({ state: 'hidden', timeout }).catch(() => {});
  }

  private async openDynamicDropdown(dropdownLocator: string): Promise<void> {
    await this.waitForOverlayDismiss();
    await this.openDropdownPanel(dropdownLocator);
    await this.waitForDynamicDropdownToLoad();
  }

  private async closeDynamicDropdown(): Promise<void> {
    await this.dismissDropdown();
    // Brief settle after the panel closes (not a full element-wait timeout).
    await this.page.waitForTimeout(debounceDelay);
  }

  private async typeInDynamicDropdownSearch(keyword: string): Promise<void> {
    const panel = this.getDropdownPanel();
    const searchInput = panel.locator('input[placeholder="Search"]');
    await searchInput.first().waitFor({ state: 'visible', timeout: defaultTimeOut });
    await searchInput.first().click({ force: true });
    // Brief settle for the search field to focus before typing.
    await this.page.waitForTimeout(debounceDelay);
    await searchInput.first().pressSequentially(keyword, { delay: 50 });

    // UPDATED: Replaced 500 hardcoded with settleDelay
    await this.page.waitForTimeout(settleDelay);
    await this.waitForDynamicDropdownToLoad();
  }

  // ---- Public Dynamic Dropdown API ----

  async searchInDynamicDropdown(dropdownLocator: string, keyword: string): Promise<string[]> {
    await this.openDynamicDropdown(dropdownLocator);
    await this.typeInDynamicDropdownSearch(keyword);
    return await this.readOptionsFromPanel(true);
  }

  async searchAndSelectInDynamicDropdown(
    dropdownLocator: string,
    keyword: string,
    optionText: string,
    objName: string = '',
  ): Promise<void> {
    await this.searchInDynamicDropdown(dropdownLocator, keyword);
    const option = this.locateOptionByExactText(optionText);
    await option.first().waitFor({ state: 'visible', timeout: settleDelay });
    await option.first().click();
    await this.closeDynamicDropdown();
    await this.subStepLogger.success(`Selected "${optionText}" from ${objName || 'dynamic dropdown'}`);
  }

  async searchAndSelectInDynamicDropdownByIndex(
    dropdownLocator: string,
    keyword: string,
    objName: string = '',
    index: number = 1,
  ): Promise<string> {
    const options = await this.searchInDynamicDropdown(dropdownLocator, keyword);

    if (options.length === 0) {
      await this.closeDynamicDropdown();
      throw new Error(`No options found for keyword "${keyword}" in ${objName || 'dynamic dropdown'}`);
    }

    if (index > options.length) {
      await this.closeDynamicDropdown();
      await this.subStepLogger.softFailure(
        `Index ${index} out of bounds in ${objName || 'dynamic dropdown'} (only ${options.length} options available).`,
      );
      return '';
    }

    const selectedText = options[index - 1];
    const option = this.locateOptionByExactText(selectedText);
    await option.first().waitFor({ state: 'visible', timeout: settleDelay });
    await option.first().click();

    await this.closeDynamicDropdown();
    await this.subStepLogger.success(
      `Selected option #${index} "${selectedText}" from ${objName || 'dynamic dropdown'}`,
    );
    return selectedText;
  }

  async getDynamicDropdownOptions(dropdownLocator: string): Promise<string[]> {
    await this.openDynamicDropdown(dropdownLocator);
    const options = await this.readOptionsFromPanel(true);
    await this.closeDynamicDropdown();
    return options;
  }

  // Opens a dynamic dropdown, searches for a keyword (filtering the list), then
  // clears the search using the search box's dedicated clear button — all within a
  // single open-panel session — and returns the restored unfiltered options. The
  // clear button (ngx-mat-select-search) must be used because the search input is
  // disabled once results load, so filling it empty is not possible. Self-contained
  // so it never depends on a panel surviving across separate test steps. The panel
  // is closed before returning.
  async searchThenClearDynamicDropdown(dropdownLocator: string, keyword: string): Promise<string[]> {
    await this.openDynamicDropdown(dropdownLocator);
    await this.typeInDynamicDropdownSearch(keyword);

    const clearButton = this.page.locator('div.cdk-overlay-pane button.mat-select-search-clear').first();
    await clearButton.waitFor({ state: 'visible', timeout: defaultTimeOut });
    // The clear control can report as "not stable"/obscured by the panel's ripple
    // overlay, so force the click (it is a deterministic control).
    await clearButton.click({ force: true });
    // Allow the dropdown's search debounce + API call to reload the default list.
    await this.page.waitForTimeout(debounceDelay);
    await this.waitForDynamicDropdownToLoad();

    const options = await this.readOptionsFromPanel(true);
    await this.closeDynamicDropdown();
    return options;
  }

  // Closes an open dynamic dropdown panel.
  async dismissDynamicDropdown(): Promise<void> {
    await this.closeDynamicDropdown();
  }

  // Opens a dynamic dropdown, clicks its "Load More" control to fetch the next page
  // of options, then closes it. Returns the count of real (non-control) options
  // before and after loading more.
  async loadMoreInDynamicDropdown(dropdownLocator: string): Promise<{ before: number; after: number }> {
    await this.openDynamicDropdown(dropdownLocator);
    const before = (await this.readOptionsFromPanel(true)).length;

    const loadMore = this.locateOptionByExactText('Load More');
    await loadMore.first().waitFor({ state: 'visible', timeout: defaultTimeOut });
    await loadMore.first().click();
    // Allow the next-page API call to complete and the new options to render.
    await this.page.waitForTimeout(debounceDelay);
    await this.waitForDynamicDropdownToLoad();

    const after = (await this.readOptionsFromPanel(true)).length;
    await this.closeDynamicDropdown();
    return { before, after };
  }

  // Clicks "Load More" in a dynamic dropdown and verifies the expected number of
  // additional options were appended (soft success/failure).
  async loadMoreAndVerifyIncrement(
    dropdownLocator: string,
    name: string,
    expectedIncrement: number = 20,
  ): Promise<void> {
    const { before, after } = await this.loadMoreInDynamicDropdown(dropdownLocator);
    const increment = after - before;
    if (increment === expectedIncrement) {
      await this.subStepLogger.success(
        `${name}: "Load More" loaded the next ${expectedIncrement} items (${before} → ${after}).`,
      );
    } else {
      await this.subStepLogger.softFailure(
        `${name}: expected "Load More" to load ${expectedIncrement} more items but loaded ${increment} (${before} → ${after}).`,
      );
    }
  }

  // Compares two option lists (case-insensitive, order-independent) and records a
  // soft success/failure. Used to verify a dropdown's displayed options match a
  // previously noted set.
  async verifyOptionListsMatch(name: string, expected: string[], actual: string[]): Promise<void> {
    const normalizedActual = actual.map((o) => o.toLowerCase());
    const normalizedExpected = expected.map((o) => o.toLowerCase());

    const missing = expected.filter((e) => !normalizedActual.includes(e.toLowerCase()));
    const extra = actual.filter((a) => !normalizedExpected.includes(a.toLowerCase()));

    if (missing.length === 0 && extra.length === 0) {
      await this.subStepLogger.success(`${name}: displayed options match the noted ${expected.length} options.`);
    } else {
      const messages: string[] = [];
      if (missing.length > 0) {
        messages.push(`Missing (${missing.length}): ${missing.join(', ')}`);
      }
      if (extra.length > 0) {
        messages.push(`Extra (${extra.length}): ${extra.join(', ')}`);
      }
      await this.subStepLogger.softFailure(`${name} mismatch — ${messages.join(' | ')}`);
    }
  }

  async selectFromDynamicDropdown(dropdownLocator: string, optionText: string, objName: string = ''): Promise<void> {
    await this.openDynamicDropdown(dropdownLocator);
    const option = this.locateOptionByExactText(optionText);
    await option.first().waitFor({ state: 'visible', timeout: settleDelay });
    await option.first().click();
    await this.closeDynamicDropdown();
    await this.subStepLogger.success(`Selected "${optionText}" from ${objName || 'dynamic dropdown'}`);
  }

  async verifyItemIsDisabledInDropdown(
    dropdownLocator: string,
    keyword: string,
    optionText: string,
    objName: string = '',
  ): Promise<void> {
    await this.searchInDynamicDropdown(dropdownLocator, keyword);
    const option = this.locateOptionByExactText(optionText);
    await option.first().waitFor({ state: 'visible', timeout: defaultTimeOut });

    const isDisabled = await this.isOptionDisabled(option.first());
    await this.closeDynamicDropdown();
    if (isDisabled) {
      await this.subStepLogger.success(`"${optionText}" is disabled in ${objName || 'dynamic dropdown'} as expected.`);
    } else {
      await this.subStepLogger.softFailure(
        `"${optionText}" is NOT disabled in ${objName || 'dynamic dropdown'} but expected to be.`,
      );
    }
  }

  async verifyStaticDropdownOptionsInOrder(
    dropdownLocator: string,
    dropdownName: string,
    expectedOptions: string[],
  ): Promise<void> {
    const actual = await this.getDropdownOptions(dropdownLocator);
    const maxLen = Math.max(actual.length, expectedOptions.length);
    let mismatchCount = 0;

    for (let i = 0; i < maxLen; i++) {
      const got = actual[i];
      const exp = expectedOptions[i];

      if (got === undefined) {
        await this.subStepLogger.softFailure(`${dropdownName} [Pos ${i + 1}]: Expected "${exp}" but dropdown ended.`);
        mismatchCount++;
      } else if (exp === undefined) {
        await this.subStepLogger.softFailure(`${dropdownName} [Pos ${i + 1}]: Unexpected extra item "${got}".`);
        mismatchCount++;
      } else if (got !== exp) {
        await this.subStepLogger.softFailure(`${dropdownName} [Pos ${i + 1}]: Expected "${exp}" but got "${got}".`);
        mismatchCount++;
      }
    }

    if (mismatchCount === 0) {
      await this.subStepLogger.success(`${dropdownName}: All ${actual.length} options match expected order.`);
    }
  }

  async selectMultipleDropdownOptions(dropdownLocator: string, optionTexts: string[]): Promise<void> {
    const dropdown = this.page.locator(dropdownLocator);
    await dropdown.waitFor({ state: 'visible', timeout: settleDelay });
    await dropdown.click();
    const panel = this.page.locator('.cdk-overlay-pane');
    await panel.waitFor({ state: 'visible', timeout: defaultTimeOut });

    for (const optionText of optionTexts) {
      const option = panel
        .locator('mat-option')
        .filter({ hasText: new RegExp(`^\\s*${optionText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) });
      await option.first().waitFor({ state: 'visible', timeout: settleDelay });
      await option.first().click();
      await option.first().waitFor({ state: 'visible', timeout: settleDelay });
    }

    await this.page.keyboard.press('Escape');
    await this.page
      .waitForSelector('.cdk-overlay-backdrop', { state: 'detached', timeout: settleDelay })
      .catch(() => {});
    await this.subStepLogger.success(
      `Selected ${optionTexts.length} option(s) in multi-select dropdown: ${optionTexts.join(', ')}`,
    );
  }
}
