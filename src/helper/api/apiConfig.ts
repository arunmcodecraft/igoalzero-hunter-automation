/**
 * API configuration — resolves per-service base URLs from environment.
 *
 * Service URLs are read from `API_URL_<SERVICE>` env vars (uppercased service name).
 * Example: API_URL_MATERIAL_MANAGEMENT → service "material_management"
 *
 * Auth: POST to API_URL_AUTH/login with username/password → accessToken
 */

import { ServiceConfig } from './types';

/**
 * Get the base URL for a named API service.
 * Looks up `API_URL_<SERVICE_UPPERCASE>` in process.env.
 *
 * @throws Error if the service URL is not configured.
 */
export function getServiceUrl(serviceName: string): string {
  const envKey = `API_URL_${serviceName.toUpperCase()}`;
  const url = process.env[envKey];
  if (!url) {
    throw new Error(
      `API service URL not configured: ${envKey}. ` + `Add it to your .env.${process.env.ENV || 'STG'} file.`,
    );
  }
  return url.replace(/\/+$/, ''); // strip trailing slash
}

/**
 * Get ServiceConfig for a named service.
 */
export function getServiceConfig(serviceName: string): ServiceConfig {
  return {
    name: serviceName,
    baseUrl: getServiceUrl(serviceName),
  };
}

/**
 * List all configured API services (discovered from API_URL_* env vars).
 */
export function listConfiguredServices(): ServiceConfig[] {
  const services: ServiceConfig[] = [];
  for (const [key, value] of Object.entries(process.env)) {
    const match = key.match(/^API_URL_(.+)$/);
    if (match && value) {
      services.push({
        name: match[1].toLowerCase(),
        baseUrl: value.replace(/\/+$/, ''),
      });
    }
  }
  return services;
}
