import {
  BeforeAll,
  AfterAll,
  Before,
  After,
  BeforeStep,
  AfterStep,
  Status,
  setWorldConstructor,
  setDefaultTimeout,
} from '@cucumber/cucumber';
import { Browser, BrowserContext, Page } from '@playwright/test';
import { ScenarioContext } from './ScenarioContext';
import { invokeBrowser } from '../helper/browsers/browserManager';
import { createLogger } from 'winston';
import { options } from '../helper/util/logger';
import { CSVParser } from '../helper/parsers/CSVParser';
import * as fs from 'fs-extra';
import * as path from 'path';
import { getEnv } from '../helper/env/env';
import { loadPasswordsMap } from '../helper/env/passwordResolver';
import { HTMLSubStepLogger } from './htmlSubStepLogger';
import { resolveExpressions, resolveExpressionsInData } from '../helper/util/expressionResolver';
import * as configuration from '../helper/commonConfig/configuration.json';

// Register the custom World so every hook/step gets its own instance via `this`.
setWorldConstructor(ScenarioContext);
setDefaultTimeout(configuration.defaultTimeOut);

/**
 * Replace `td.<key>` placeholders (dot notation supported) in a string with values
 * from the scenario's test data. Unresolved keys are left as `td.<key>`.
 *
 * Run both in the Before hook (for values present at scenario start) and again in
 * BeforeStep, so values stored mid-scenario (e.g. via the API "store response field"
 * steps) are resolved for any later step that references them.
 */
function resolveTdPlaceholders(text: string, testData: Record<string, any>): string {
  return text.replace(/td\.([\w.]+)/g, (_, k) => {
    const keys = k.split('.');
    let value: any = testData;
    for (const part of keys) {
      if (value && typeof value === 'object') {
        // Try exact match first, then case-insensitive
        const foundKey = Object.keys(value).find((key) => key === part || key.toLowerCase() === part.toLowerCase());
        value = foundKey ? value[foundKey] : undefined;
        value = typeof value === 'string' && value.startsWith('{') && value.endsWith('}') ? value.slice(1, -1) : value;
      } else {
        value = undefined;
      }
    }
    return Array.isArray(value) ? value[0] : (value ?? `td.${k}`);
  });
}

// ---------------- Global ----------------
let browser: Browser;

// ---------------- BEFORE ALL ----------------
BeforeAll(async function () {
  getEnv();
  browser = await invokeBrowser();
  console.log('✅ Browser launched for all tests');
});

// ---------------- BEFORE EACH SCENARIO ----------------
Before({ timeout: configuration.hookTimeOut }, async function (this: ScenarioContext, { pickle }) {
  const scenarioName = `${pickle.name}_${pickle.id}`;
  const env = process.env.ENV || 'STG';
  this.env = env;
  // Reset per-scenario soft assertion bucket.
  this.softAssertErrors = [];
  this.softAssertStepFailures = [];
  this.currentStepSoftFailures = [];
  this.currentStepHasSoftFailure = false;
  this.currentStepHasWarning = false;

  // Logger
  this.logger = createLogger(options(scenarioName));
  this.logger.info(`🚀 Starting Scenario: ${pickle.name}`);

  // Sub-step logger with safe attach binding — pass `this` (World) as state.
  this.subStepLogger = new HTMLSubStepLogger(async (data: any, mediaType?: string) => {
    if (typeof this.attach === 'function') {
      await this.attach(data, mediaType);
    }
  }, this);

  // Wrap terminal logging
  (['success', 'info', 'warning', 'failure', 'logFailure', 'softFailure'] as const).forEach((fnName) => {
    const orig = (this.subStepLogger as any)[fnName].bind(this.subStepLogger);
    (this.subStepLogger as any)[fnName] = (msg: string) => {
      console.log(msg);
      return orig(msg);
    };
  });

  // ---------------- Data File Selection ----------------
  const dataFileTag = pickle.tags.find((tag) => tag.name.startsWith('@DataFile:'));
  const dataFilePath = dataFileTag
    ? dataFileTag.name.replace('@DataFile:', '').trim()
    : 'src/resources/data/testData.csv';

  // Resolve path relative to project root
  const fullPath = path.resolve(__dirname, '../..', dataFilePath);
  const fileExt = path.extname(fullPath).toLowerCase();

  const keyTag = pickle.tags.find((tag) => tag.name.startsWith('@Key:'));
  const key = keyTag ? keyTag.name.replace('@Key:', '').trim() : null;

  if (key) {
    // Load data based on file extension
    let dataSource: Record<string, any>[] = [];

    if (!fs.existsSync(fullPath)) {
      throw new Error(`❌ Data file not found: ${fullPath}`);
    }

    if (fileExt === '.json') {
      try {
        const jsonContent = fs.readFileSync(fullPath, 'utf-8');
        dataSource = JSON.parse(jsonContent);
        console.log(`📊 JSON data loaded from: ${dataFilePath} (${dataSource.length} records)`);
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        throw new Error(`❌ Failed to parse JSON file: ${fullPath} - ${message}`);
      }
    } else if (fileExt === '.csv') {
      try {
        dataSource = await CSVParser.parseData(fullPath, '|');
        console.log(`📊 CSV data loaded from: ${dataFilePath} (${dataSource.length} rows)`);
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        throw new Error(`❌ Failed to parse CSV file: ${fullPath} - ${message}`);
      }
    } else {
      throw new Error(`❌ Unsupported data file format: ${fileExt}. Use .csv or .json`);
    }

    const testData = dataSource.find((row) => {
      const rowKey = row.Key ?? row.TestCaseID ?? row.key ?? row.testcaseid;
      const rowEnv = row.Env ?? row.env;
      return rowKey === key && rowEnv?.toLowerCase() === env.toLowerCase();
    });

    if (!testData) throw new Error(`❌ No data found for Key=${key} in Env=${env} (File: ${dataFilePath})`);

    if (testData.Group) {
      try {
        testData.Group = JSON.parse(testData.Group);
      } catch {}
    }

    testData.password = loadPasswordsMap();
    resolveExpressionsInData(testData);
    this.testData = testData;

    // Replace placeholders in steps
    pickle.steps.forEach((step, idx) => {
      // Replace all td.<key> (dot notation supported) with testData values
      pickle.steps[idx].text = resolveTdPlaceholders(step.text, testData);
      pickle.steps[idx].text = resolveExpressions(pickle.steps[idx].text);
      console.log(`🔄 Step updated → ${pickle.steps[idx].text}`);
    });

    // Step args proxy
    // @ts-ignore
    this.stepArgsMap = new Proxy(
      {},
      {
        get: (_, prop: string) => testData[prop] ?? testData[prop.toLowerCase()] ?? `<${prop}>`,
      },
    );

    this.logger.info(`🔹 Loaded scenario data → Key: ${key}, Env: ${env}, File: ${dataFilePath}`);
  } else {
    this.testData = {};
  }

  // ---------------- Browser / Page ----------------
  const context = await browser.newContext({
    viewport: null,
    ignoreHTTPSErrors: true,
    recordVideo: { dir: 'test-results/videos' },
  });

  await context.tracing.start({
    name: scenarioName,
    title: pickle.name,
    screenshots: true,
    snapshots: true,
    sources: true,
  });

  const page: Page = await context.newPage();
  this.page = page;
  this.context = context;
});

// ---------------- STEP HOOKS ----------------
BeforeStep(async function (this: ScenarioContext, { pickleStep }) {
  // Re-resolve td.<key> against the latest test data so values stored mid-scenario
  // (e.g. via API "store response field" steps) are substituted for this step.
  // Step arguments are computed from pickleStep.text at invoke time, which happens
  // after BeforeStep hooks run, so mutating it here takes effect for the current step.
  pickleStep.text = resolveTdPlaceholders(pickleStep.text, this.testData ?? {});

  let stepText = pickleStep.text;
  // Mask password in logs
  if (stepText.toLowerCase().includes('password')) {
    stepText = stepText.replace(/"([^"]+)"/g, (match, value) => {
      if (stepText.toLowerCase().indexOf('password') < stepText.indexOf(match)) {
        return '"********"';
      }
      return match;
    });
  }
  this.currentStep = stepText;
  this.currentStepSoftFailures = [];
  this.currentStepHasSoftFailure = false;
  this.currentStepHasWarning = false;
  this.logger?.info(`🟡 Step started → ${stepText}`);
  await this.subStepLogger?.info(`Step started → ${stepText}`);
});

AfterStep(async function (this: ScenarioContext, { pickleStep, result }) {
  let stepText = pickleStep.text;
  // Mask password in logs
  if (stepText.toLowerCase().includes('password')) {
    stepText = stepText.replace(/"([^"]+)"/g, (match, value) => {
      if (stepText.toLowerCase().indexOf('password') < stepText.indexOf(match)) {
        return '"********"';
      }
      return match;
    });
  }
  const status = result?.status ?? 'UNKNOWN';

  if (status === Status.PASSED) {
    if (this.currentStepHasSoftFailure) {
      this.logger?.error(`❌ Step soft-failed → ${stepText}`);
      await this.subStepLogger?.logFailure(`Step soft-failed → ${stepText}`);
    } else if (this.currentStepHasWarning) {
      this.logger?.warn(`⚠️ Step passed with warning → ${stepText}`);
      await this.subStepLogger?.warning(`Step has warning -> ${stepText}`);
    } else {
      this.logger?.info(`✅ Step passed → ${stepText}`);
    }
  } else {
    this.logger?.error(`❌ Step failed → ${stepText}`);
    await this.subStepLogger?.logFailure(`Step failed → ${stepText}`);

    if (this.page) {
      try {
        const screenshot = await this.page.screenshot({
          path: `./test-results/screenshots/${Date.now()}_${stepText.replace(/[^a-zA-Z0-9]/g, '_')}.png`,
          type: 'png',
          animations: 'disabled',
          timeout: configuration.settleDelay,
        });
        if (typeof this.attach === 'function') await this.attach(screenshot, 'image/png');
      } catch (err) {
        this.logger?.warn?.(`Failed-step screenshot failed for "${stepText}": ${(err as Error).message}`);
      }
    }
  }
  this.currentStep = '';
  this.currentStepSoftFailures = [];
  this.currentStepHasSoftFailure = false;
  this.currentStepHasWarning = false;
});

// ---------------- AFTER SCENARIO ----------------
After({ timeout: configuration.hookTimeOut }, async function (this: ScenarioContext, { pickle, result }) {
  const scenarioSoftFailures = [...this.softAssertStepFailures];
  const context = this.context;
  let videoPath: string | undefined;

  if (context) {
    const scenarioPath = `./test-results/trace/${pickle.id}.zip`;
    await context.tracing.stop({ path: scenarioPath });
  }

  if (this.page && typeof this.attach === 'function') {
    try {
      const img = await this.page.screenshot({
        path: `./test-results/screenshots/${pickle.name}.png`,
        type: 'png',
        animations: 'disabled',
        timeout: configuration.settleDelay,
      });
      await this.attach(img, 'image/png');
    } catch (err) {
      this.logger?.warn?.(`After-hook screenshot failed for "${pickle.name}": ${(err as Error).message}`);
    }
    videoPath = await this.page.video()?.path();
  }

  if (this.page) await this.page.close();
  if (context) await context.close();

  // Dispose API client if it was used
  if ((this as any)._apiClient) {
    await this.apiClient.dispose();
  }

  if (typeof this.attach === 'function') {
    if (videoPath && fs.existsSync(videoPath)) {
      await this.attach(fs.readFileSync(videoPath), 'video/webm');
    }

    await this.attach('<a href="https://trace.playwright.dev/" target="_blank">Open Trace</a>', 'text/html');
  }

  this.page = undefined as any;

  // Clear for safety before moving to next scenario.
  this.softAssertErrors = [];
  this.softAssertStepFailures = [];
  this.currentStepSoftFailures = [];
  this.currentStepHasSoftFailure = false;
  this.currentStepHasWarning = false;

  // If scenario was otherwise passing, fail at end when any soft assertions failed.
  if (result?.status === Status.PASSED && scenarioSoftFailures.length > 0) {
    throw new Error(
      'Soft assertion failures:\n' +
        scenarioSoftFailures.map((failure, idx) => `${idx + 1}. [${failure.step}] ${failure.message}`).join('\n'),
    );
  }
});

// ---------------- AFTER ALL ----------------
AfterAll(async function () {
  if (browser) {
    await browser.close();
    console.log('🧹 Browser closed after all scenarios.');
  }
});
