import * as dotenv from 'dotenv';

export const getEnv = () => {
  const env = process.env.ENV || 'STG';
  process.env.ENV = env; // normalize for downstream use
  console.log(`process.env.ENV is ${env}`);
  const envPath = `src/helper/env/.env.${env}`;
  const result = dotenv.config({
    override: true,
    path: envPath,
  });
  if (result.error) {
    throw new Error(`Failed to load env file: ${envPath}`);
  }
};
