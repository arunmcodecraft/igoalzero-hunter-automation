import { World, IWorldOptions } from '@cucumber/cucumber';
import { BrowserContext, Page } from '@playwright/test';
import { Logger } from 'winston';
import { HTMLSubStepLogger } from './htmlSubStepLogger';
import LoginPage from '../pages/LoginPage';
import { ApiClient } from '../helper/api/ApiClient';
import { ApiResponse } from '../helper/api/types';

/**
 * Shared interface for soft-assertion state consumed by Assert and HTMLSubStepLogger.
 * Implemented by ScenarioContext so that helpers receive a per-scenario reference
 * instead of a process-wide global.
 */
export interface ISoftAssertState {
  currentStep: string;
  softAssertErrors: string[];
  softAssertStepFailures: Array<{ step: string; message: string }>;
  currentStepSoftFailures: string[];
  currentStepHasSoftFailure: boolean;
  currentStepHasWarning: boolean;
}

export class ScenarioContext extends World implements ISoftAssertState {
  page!: Page;
  context?: BrowserContext;

  logger!: Logger;
  subStepLogger!: HTMLSubStepLogger;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  testData: Record<string, any> = {};
  env: string = '';

  apiResponse?: ApiResponse;

  currentStep: string = '';
  softAssertErrors: string[] = [];
  softAssertStepFailures: Array<{ step: string; message: string }> = [];
  currentStepSoftFailures: string[] = [];
  currentStepHasSoftFailure: boolean = false;
  currentStepHasWarning: boolean = false;

  private Loginpage?: LoginPage;
  private _apiClient?: ApiClient;

  get apiClient(): ApiClient {
    if (!this._apiClient) this._apiClient = new ApiClient(this.subStepLogger);
    return this._apiClient;
  }

  get LoginPage(): LoginPage {
    if (!this.Loginpage) this.Loginpage = new LoginPage(this.page, this.subStepLogger);
    return this.Loginpage;
  }

  constructor(options: IWorldOptions) {
    super(options);
  }
}
