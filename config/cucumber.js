module.exports = {
    default: {
        tags: process.env.npm_config_TAGS || "",
        formatOptions: {
            snippetInterface: "async-await"
        },
        paths: [
            "src/test/features/**/*.feature"
        ],
        publish: false,
        dryRun: false,
        require: [
            "src/support/ScenarioContext.ts",
            "src/support/customTypes.ts",
            "src/support/hooks.ts",
            "src/test/steps/*.ts"
        ],
        requireModule: [
            "ts-node/register"
        ],
        format: [
            "progress-bar",
            "html:test-results/cucumber-report.html",
            "json:test-results/cucumber-report.json",
            "rerun:@rerun.txt"
        ],
        parallel: parseInt(process.env.PARALLEL || "1")
    },
    rerun: {
        formatOptions: {
            snippetInterface: "async-await"
        },
        paths: [
            "@rerun.txt"
        ],
        publish: false,
        dryRun: false,
        require: [
            "src/support/ScenarioContext.ts",
            "src/support/customTypes.ts",
            "src/support/hooks.ts",
            "src/test/steps/*.ts"
        ],
        requireModule: [
            "ts-node/register"
        ],
        format: [
            "progress-bar",
            "html:test-results/cucumber-report.html",
            "json:test-results/cucumber-report.json",
            "rerun:@rerun.txt"
        ],
        parallel: parseInt(process.env.PARALLEL || "1")
    }
}
