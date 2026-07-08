import { expect, Page } from '@playwright/test';
import Basepage from './Basepage';
import { HTMLSubStepLogger } from '../support/htmlSubStepLogger';
import {

  btnLogin,
  tbxPassword,
  tbxUsername,
  lblIGZTitle,
  lblLoginError,
  btnLoginToPortal,
} from './LocatorRepo';

export default class SauceDemoLoginPage extends Basepage {
  constructor(page: Page, logger: HTMLSubStepLogger) {
    super(page, logger);
  }

  async navigateToLoginPage(): Promise<void> {
    await this.goto('/');
    await this.waitAndClick(btnLoginToPortal, 'Login to Portal');
    await expect(this.page).toHaveTitle('Ranch Management Platform - Booking & Operations');
    await this.page.locator(tbxUsername).waitFor({ state: 'visible' });
  }

  async loginWithUser(username: string, password: string): Promise<void> {
    await this.typeText(tbxUsername, username, 'Username');
    await this.typePassword(tbxPassword, password, 'Password');
    await this.waitAndClick(btnLogin, 'Login');
  }

  async verifyLoginSuccess(): Promise<void> {
    await this.waitForURL(/dashboard/);
    await this.page.locator(lblIGZTitle).waitFor({ state: 'visible' });
    await expect(this.page.locator(lblIGZTitle)).toHaveText('RanchOps Pro');
  }

  async verifyInvalidLoginError(expectedMessage: string): Promise<void> {
    const errorMessage = this.page.locator(lblLoginError);
    await expect(errorMessage).toBeVisible();
    await expect(errorMessage).toContainText(expectedMessage);
  }
}
