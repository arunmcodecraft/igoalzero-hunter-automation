import { expect, Page } from '@playwright/test';
import { ISoftAssertState } from '../../support/ScenarioContext';

type AssertLogger = {
  info?: (msg: string) => void | Promise<void>;
  success?: (msg: string) => void | Promise<void>;
  failure?: (msg: string) => void | Promise<void>;
  logFailure?: (msg: string) => void | Promise<void>;
  warning?: (msg: string) => void | Promise<void>;
};

export default class Assert {
  // Usage convention:
  // - assert*     => hard assertion (throws immediately)
  // - softAssert* => soft assertion (collects error, scenario fails in After hook)
  private static async hardFail(message: string, error: unknown, logger?: AssertLogger): Promise<never> {
    await logger?.failure?.(message);
    if (error instanceof Error) {
      throw error;
    }
    throw new Error(message);
  }

  private static async softFail(message: string, logger?: AssertLogger, state?: ISoftAssertState): Promise<void> {
    if (!state) {
      throw new Error('softFail requires an ISoftAssertState (World context) — pass it via the soft assert call.');
    }
    const stepPrefix = state.currentStep ? `[${state.currentStep}] ` : '';
    const stepAwareMessage = `${stepPrefix}${message}`;
    const activeLogger = logger;
    const stepName = state.currentStep || 'Unknown step';
    state.currentStepHasWarning = true;
    state.currentStepHasSoftFailure = true;
    state.currentStepSoftFailures.push(stepAwareMessage);
    state.softAssertStepFailures.push({
      step: stepName,
      message,
    });

    try {
      if (activeLogger?.logFailure) {
        await activeLogger.logFailure(`SOFT ASSERT FAILED: ${stepAwareMessage}`);
      } else if (activeLogger?.warning) {
        await activeLogger.warning(`SOFT ASSERT FAILED: ${stepAwareMessage}`);
      } else if (activeLogger?.info) {
        await activeLogger.info(`SOFT ASSERT FAILED: ${stepAwareMessage}`);
      }
    } catch {
      // Soft assertion logging should never convert to a hard failure.
    }

    state.softAssertErrors.push(stepAwareMessage);
  }

  private static async verify(
    assertion: () => Promise<void> | void,
    successMessage: string,
    failureMessage: string,
    logger?: AssertLogger,
    soft: boolean = false,
    state?: ISoftAssertState,
  ): Promise<void> {
    try {
      await assertion();
      await logger?.success?.(successMessage);
    } catch (error) {
      if (soft) {
        await this.softFail(failureMessage, logger, state);
        return;
      }
      await this.hardFail(failureMessage, error, logger);
    }
  }

  static async assertTitle(page: Page, title: string, logger?: AssertLogger) {
    await logger?.info?.(`Asserting page title is: ${title}`);
    await this.verify(
      () => expect(page).toHaveTitle(title),
      `Page title matches: ${title}`,
      `Page title assertion failed: ${title}`,
      logger,
      false,
    );
  }

  static async softAssertTitle(page: Page, title: string, logger?: AssertLogger, state?: ISoftAssertState) {
    await logger?.info?.(`Soft-asserting page title is: ${title}`);
    await this.verify(
      () => expect(page).toHaveTitle(title),
      `Page title matches: ${title}`,
      `Page title assertion failed: ${title}`,
      logger,
      true,
      state,
    );
  }

  static async assertTitleContains(page: Page, title: string, logger?: AssertLogger) {
    await logger?.info?.(`Asserting page title contains: ${title}`);
    await this.verify(
      async () => {
        const pageTitle = await page.title();
        expect(pageTitle).toContain(title);
      },
      `Page title contains: ${title}`,
      `Page title does not contain: ${title}`,
      logger,
      false,
    );
  }

  static async softAssertTitleContains(page: Page, title: string, logger?: AssertLogger, state?: ISoftAssertState) {
    await logger?.info?.(`Soft-asserting page title contains: ${title}`);
    await this.verify(
      async () => {
        const pageTitle = await page.title();
        expect(pageTitle).toContain(title);
      },
      `Page title contains: ${title}`,
      `Page title does not contain: ${title}`,
      logger,
      true,
      state,
    );
  }

  static async assertURL(page: Page, url: string, logger?: AssertLogger) {
    await logger?.info?.(`Asserting page URL is: ${url}`);
    await this.verify(
      () => expect(page).toHaveURL(url),
      `Page URL matches: ${url}`,
      `Page URL assertion failed: ${url}`,
      logger,
      false,
    );
  }

  static async softAssertURL(page: Page, url: string, logger?: AssertLogger, state?: ISoftAssertState) {
    await logger?.info?.(`Soft-asserting page URL is: ${url}`);
    await this.verify(
      () => expect(page).toHaveURL(url),
      `Page URL matches: ${url}`,
      `Page URL assertion failed: ${url}`,
      logger,
      true,
      state,
    );
  }

  static async assertURLContains(page: Page, text: string, logger?: AssertLogger) {
    await logger?.info?.(`Asserting page URL contains: ${text}`);
    await this.verify(
      () => expect(page.url()).toContain(text),
      `Page URL contains: ${text}`,
      `Page URL does not contain: ${text}`,
      logger,
      false,
    );
  }

  static async softAssertURLContains(page: Page, text: string, logger?: AssertLogger, state?: ISoftAssertState) {
    await logger?.info?.(`Soft-asserting page URL contains: ${text}`);
    await this.verify(
      () => expect(page.url()).toContain(text),
      `Page URL contains: ${text}`,
      `Page URL does not contain: ${text}`,
      logger,
      true,
      state,
    );
  }

  static async assertElementExists(page: Page, locator: string, logger?: AssertLogger) {
    await logger?.info?.(`Asserting element exists: ${locator}`);
    await this.verify(
      () => expect(page.locator(locator)).toBeVisible(),
      `Element is visible: ${locator}`,
      `Element not visible: ${locator}`,
      logger,
      false,
    );
  }

  static async softAssertElementExists(page: Page, locator: string, logger?: AssertLogger, state?: ISoftAssertState) {
    await logger?.info?.(`Soft-asserting element exists: ${locator}`);
    await this.verify(
      () => expect(page.locator(locator)).toBeVisible(),
      `Element is visible: ${locator}`,
      `Element not visible: ${locator}`,
      logger,
      true,
      state,
    );
  }

  static async assertElementNotExists(page: Page, locator: string, logger?: AssertLogger) {
    await logger?.info?.(`Asserting element does not exist: ${locator}`);
    await this.verify(
      () => expect(page.locator(locator)).not.toBeVisible(),
      `Element is not visible: ${locator}`,
      `Element is visible (should not be): ${locator}`,
      logger,
      false,
    );
  }

  static async softAssertElementNotExists(
    page: Page,
    locator: string,
    logger?: AssertLogger,
    state?: ISoftAssertState,
  ) {
    await logger?.info?.(`Soft-asserting element does not exist: ${locator}`);
    await this.verify(
      () => expect(page.locator(locator)).not.toBeVisible(),
      `Element is not visible: ${locator}`,
      `Element is visible (should not be): ${locator}`,
      logger,
      true,
      state,
    );
  }

  static async assertTrue(condition: boolean, logger?: AssertLogger) {
    await logger?.info?.('Asserting condition is true');
    await this.verify(
      () => expect(condition).toBeTruthy(),
      'Condition is true',
      'Condition is not true',
      logger,
      false,
    );
  }

  static async softAssertTrue(condition: boolean, logger?: AssertLogger, state?: ISoftAssertState) {
    await logger?.info?.('Soft-asserting condition is true');
    await this.verify(
      () => expect(condition).toBeTruthy(),
      'Condition is true',
      'Condition is not true',
      logger,
      true,
      state,
    );
  }

  static async assertEquals(actual: any, expected: any, stepMessage: string, logger?: AssertLogger) {
    await logger?.info?.(`Verifying: ${stepMessage}`);
    await this.verify(
      () => expect(actual).toBe(expected),
      `PASS ${stepMessage}`,
      `FAIL ${stepMessage} | Expected: ${expected}, Actual: ${actual}`,
      logger,
      false,
    );
  }

  static async softAssertEquals(
    actual: any,
    expected: any,
    stepMessage: string,
    logger?: AssertLogger,
    state?: ISoftAssertState,
  ) {
    await logger?.info?.(`Soft-verifying: ${stepMessage}`);
    await this.verify(
      () => expect(actual).toBe(expected),
      `PASS ${stepMessage}`,
      `FAIL ${stepMessage} | Expected: ${expected}, Actual: ${actual}`,
      logger,
      true,
      state,
    );
  }

  static async assertTextContents(page: Page, locator: string, expectedText: string, logger?: AssertLogger) {
    await logger?.info?.(`Asserting text contents for ${locator} is: ${expectedText}`);
    await this.verify(
      () => expect(page.locator(locator)).toHaveText(expectedText),
      `Text contents match for ${locator}`,
      `Text contents do not match for ${locator}`,
      logger,
      false,
    );
  }

  static async softAssertTextContents(
    page: Page,
    locator: string,
    expectedText: string,
    logger?: AssertLogger,
    state?: ISoftAssertState,
  ) {
    await logger?.info?.(`Soft-asserting text contents for ${locator} is: ${expectedText}`);
    await this.verify(
      () => expect(page.locator(locator)).toHaveText(expectedText),
      `Text contents match for ${locator}`,
      `Text contents do not match for ${locator}`,
      logger,
      true,
      state,
    );
  }
}
