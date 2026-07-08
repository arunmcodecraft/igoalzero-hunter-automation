import { Given, When, Then } from '@cucumber/cucumber';
import { ScenarioContext } from '../../support/ScenarioContext';

Given('Open the Login page', async function (this: ScenarioContext) {
  await this.LoginPage.navigateToLoginPage();
});

When(
  'Login with username {string} and password {string}',
  async function (this: ScenarioContext, username: string, password: string) {
    await this.LoginPage.loginWithUser(username, password);
  },
);

Then('Verify Home page is displayed', async function (this: ScenarioContext) {
  await this.LoginPage.verifyLoginSuccess();
});
