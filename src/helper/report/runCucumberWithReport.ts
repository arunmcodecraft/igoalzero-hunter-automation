#!/usr/bin/env ts-node
import { spawnSync } from 'child_process';
import * as path from 'path';

const ENV = process.env.ENV || 'STG';
const TAGS = process.env.TAGS || '';
const nodeExecutable = process.execPath;
const tsNodeBin = path.resolve('node_modules', 'ts-node', 'dist', 'bin.js');
const cucumberBin = path.resolve('node_modules', '@cucumber', 'cucumber', 'bin', 'cucumber.js');

function runNodeScript(scriptPath: string, args: string[] = [], extraEnv: NodeJS.ProcessEnv = {}): void {
  const result = spawnSync(nodeExecutable, [scriptPath, ...args], {
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`Command failed with exit code ${result.status ?? 'unknown'}: ${scriptPath}`);
  }
}

// 1️⃣ Initialize report
console.log(`🔧 Initializing execution for ENV=${ENV}...`);
runNodeScript(tsNodeBin, ['src/helper/report/init.ts'], { ENV });

// 2️⃣ Run cucumber (catch errors to continue to report generation)
let testsPassed = true;
try {
  console.log(`🧪 Execution started Cucumber tests with tags: ${TAGS}...`);
  const tagArgs = TAGS.trim() ? TAGS.trim().split(/\s+/) : [];
  runNodeScript(cucumberBin, ['--config=config/cucumber.js', ...tagArgs], { ENV, PARALLEL: '0' });
} catch (e) {
  testsPassed = false;
  console.warn('⚠️ Some tests failed, but continuing to generate report...');
}

// 3️⃣ Generate report
console.log('📊 Generating HTML report...');
runNodeScript(tsNodeBin, ['src/helper/report/report.ts'], { ENV });

console.log('✅ All done: Cucumber ran and report generated.');
if (!testsPassed) {
  console.log('⚠️ Note: Some tests failed. Check the report for details.');
  process.exit(1); // Exit with error code if tests failed
}
