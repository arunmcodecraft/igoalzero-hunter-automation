Feature: Sauce Demo Login

  @DataFile:src/resources/data/testData.csv @Key:SauceLogin_01 @inprogress
  Scenario: Log in with valid Sauce Demo credentials
    Given Open the Login page
    When Login with username "td.username" and password "td.password.sauce"
    Then Verify Home page is displayed
  