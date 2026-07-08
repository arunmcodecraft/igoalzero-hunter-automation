/**
 * ApiClient — Core HTTP wrapper for API calls using Playwright's built-in request API.
 *
 * Features:
 * - Multi-service base URL support (material, auth, user, etc.)
 * - Login-based Bearer token auth (POST to API_URL_AUTH/login)
 * - Request/response logging via HTMLSubStepLogger
 * - JSON path resolution for extracting nested fields
 * - Per-scenario isolation (parallel-safe)
 */

import { APIRequestContext, request } from '@playwright/test';
import { HTMLSubStepLogger } from '../../support/htmlSubStepLogger';
import { getServiceUrl } from './apiConfig';
import { ApiRequestOptions, ApiResponse } from './types';

export class ApiClient {
  private requestContext?: APIRequestContext;
  private token?: string;
  private tokenExpiresAt?: number;

  constructor(private logger?: HTMLSubStepLogger) {}

  /**
   * Initialize the Playwright API request context.
   * Called lazily on first request if not already initialized.
   */
  private async ensureContext(): Promise<APIRequestContext> {
    if (!this.requestContext) {
      this.requestContext = await request.newContext({
        ignoreHTTPSErrors: true,
      });
    }
    return this.requestContext;
  }

  /**
   * Get a valid Bearer token. Uses cached token if still valid.
   */
  private async getToken(): Promise<string | undefined> {
    // If we have a token that hasn't expired, use it
    if (this.token && (!this.tokenExpiresAt || Date.now() < this.tokenExpiresAt)) {
      return this.token;
    }

    return this.token;
  }

  /**
   * Authenticate by calling POST {API_URL_AUTH}/login with username and password.
   * Stores the accessToken from the response for all subsequent requests.
   */
  async login(username: string, password: string): Promise<void> {
    const authBaseUrl = process.env.API_URL_AUTH;
    if (!authBaseUrl) {
      throw new Error('API_URL_AUTH is not configured. Add it to your .env file.');
    }

    const loginUrl = `${authBaseUrl.replace(/\/+$/, '')}/login`;
    await this.logger?.info(`🔑 Authenticating via ${loginUrl}...`);

    const ctx = await this.ensureContext();
    const response = await ctx.post(loginUrl, {
      data: { username, password },
      headers: { 'Content-Type': 'application/json' },
    });

    if (response.ok()) {
      const body = await response.json();
      const accessToken = body.accessToken || body.access_token || body.token;
      if (!accessToken) {
        const text = await response.text();
        throw new Error(`Login succeeded but no accessToken found in response: ${text}`);
      }
      this.token = accessToken;
      // If response includes expiry info, use it
      if (body.expiresIn || body.expires_in) {
        const expiresIn = body.expiresIn || body.expires_in;
        this.tokenExpiresAt = Date.now() + (expiresIn - 60) * 1000;
      }
      await this.logger?.success('🔑 API login successful — token stored');
    } else {
      const text = await response.text();
      await this.logger?.failure?.(`🔑 API login failed: ${response.status()} ${text}`);
      throw new Error(`API login failed: ${response.status()} ${text}`);
    }
  }

  /**
   * Set a Bearer token manually (e.g., from external source).
   */
  setToken(token: string, expiresInSeconds?: number): void {
    this.token = token;
    this.tokenExpiresAt = expiresInSeconds ? Date.now() + expiresInSeconds * 1000 : undefined;
  }

  /**
   * Build the full URL for a service + path.
   */
  private buildUrl(service: string, path: string): string {
    const baseUrl = getServiceUrl(service);
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${baseUrl}${normalizedPath}`;
  }

  /**
   * Build headers including auth.
   */
  private async buildHeaders(customHeaders?: Record<string, string>): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...customHeaders,
    };

    const token = await this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return headers;
  }

  /**
   * Build query string from params.
   */
  private buildQueryParams(params?: Record<string, string | number | boolean>): string {
    if (!params || Object.keys(params).length === 0) return '';
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      query.append(key, String(value));
    }
    return `?${query.toString()}`;
  }

  /**
   * Parse a Playwright API response into our typed ApiResponse.
   */
  private async parseResponse<T = Record<string, unknown>>(
    response: Awaited<ReturnType<APIRequestContext['get']>>,
  ): Promise<ApiResponse<T>> {
    const rawText = await response.text();
    let body: T;
    try {
      body = JSON.parse(rawText) as T;
    } catch {
      body = rawText as unknown as T;
    }

    const headers: Record<string, string> = {};
    const allHeaders = response.headers();
    for (const [key, value] of Object.entries(allHeaders)) {
      headers[key] = value;
    }

    return {
      status: response.status(),
      statusText: response.statusText(),
      headers,
      body,
      ok: response.ok(),
      rawText,
    };
  }

  /**
   * Send a GET request.
   */
  async get<T = Record<string, unknown>>(
    service: string,
    path: string,
    options: ApiRequestOptions = {},
  ): Promise<ApiResponse<T>> {
    const url = this.buildUrl(service, path) + this.buildQueryParams(options.params);
    const headers = await this.buildHeaders(options.headers);
    const ctx = await this.ensureContext();

    await this.logger?.info(`📡 GET ${url}`);

    const response = await ctx.get(url, {
      headers,
      timeout: options.timeout ?? 30000,
    });

    const result = await this.parseResponse<T>(response);
    await this.logResponse('GET', url, result);

    if (options.failOnError && !result.ok) {
      throw new Error(`API GET failed: ${result.status} ${result.statusText} - ${result.rawText}`);
    }

    return result;
  }

  /**
   * Send a POST request.
   */
  async post<T = Record<string, unknown>>(
    service: string,
    path: string,
    body?: Record<string, unknown> | unknown[],
    options: ApiRequestOptions = {},
  ): Promise<ApiResponse<T>> {
    const url = this.buildUrl(service, path) + this.buildQueryParams(options.params);
    const headers = await this.buildHeaders(options.headers);
    const ctx = await this.ensureContext();

    await this.logger?.info(`📡 POST ${url}`);

    const response = await ctx.post(url, {
      headers,
      data: body,
      timeout: options.timeout ?? 30000,
    });

    const result = await this.parseResponse<T>(response);
    await this.logResponse('POST', url, result);

    if (options.failOnError && !result.ok) {
      throw new Error(`API POST failed: ${result.status} ${result.statusText} - ${result.rawText}`);
    }

    return result;
  }

  /**
   * Send a PUT request.
   */
  async put<T = Record<string, unknown>>(
    service: string,
    path: string,
    body?: Record<string, unknown> | unknown[],
    options: ApiRequestOptions = {},
  ): Promise<ApiResponse<T>> {
    const url = this.buildUrl(service, path) + this.buildQueryParams(options.params);
    const headers = await this.buildHeaders(options.headers);
    const ctx = await this.ensureContext();

    await this.logger?.info(`📡 PUT ${url}`);

    const response = await ctx.put(url, {
      headers,
      data: body,
      timeout: options.timeout ?? 30000,
    });

    const result = await this.parseResponse<T>(response);
    await this.logResponse('PUT', url, result);

    if (options.failOnError && !result.ok) {
      throw new Error(`API PUT failed: ${result.status} ${result.statusText} - ${result.rawText}`);
    }

    return result;
  }

  /**
   * Send a DELETE request.
   */
  async delete<T = Record<string, unknown>>(
    service: string,
    path: string,
    options: ApiRequestOptions = {},
  ): Promise<ApiResponse<T>> {
    const url = this.buildUrl(service, path) + this.buildQueryParams(options.params);
    const headers = await this.buildHeaders(options.headers);
    const ctx = await this.ensureContext();

    await this.logger?.info(`📡 DELETE ${url}`);

    const response = await ctx.delete(url, {
      headers,
      timeout: options.timeout ?? 30000,
    });

    const result = await this.parseResponse<T>(response);
    await this.logResponse('DELETE', url, result);

    if (options.failOnError && !result.ok) {
      throw new Error(`API DELETE failed: ${result.status} ${result.statusText} - ${result.rawText}`);
    }

    return result;
  }

  /**
   * Send a PATCH request.
   */
  async patch<T = Record<string, unknown>>(
    service: string,
    path: string,
    body?: Record<string, unknown> | unknown[],
    options: ApiRequestOptions = {},
  ): Promise<ApiResponse<T>> {
    const url = this.buildUrl(service, path) + this.buildQueryParams(options.params);
    const headers = await this.buildHeaders(options.headers);
    const ctx = await this.ensureContext();

    await this.logger?.info(`📡 PATCH ${url}`);

    const response = await ctx.patch(url, {
      headers,
      data: body,
      timeout: options.timeout ?? 30000,
    });

    const result = await this.parseResponse<T>(response);
    await this.logResponse('PATCH', url, result);

    if (options.failOnError && !result.ok) {
      throw new Error(`API PATCH failed: ${result.status} ${result.statusText} - ${result.rawText}`);
    }

    return result;
  }

  /**
   * Log the API response summary.
   */
  private async logResponse(method: string, url: string, result: ApiResponse<unknown>): Promise<void> {
    if (result.ok) {
      await this.logger?.success(`✅ ${method} ${url} → ${result.status} ${result.statusText}`);
    } else {
      // Log only — do not throw. Throwing here would fail the request step before
      // the scenario can assert on the status (e.g. negative tests expecting 4xx).
      // Use the `failOnError` request option to opt into throwing on non-2xx.
      await this.logger?.logFailure?.(`❌ ${method} ${url} → ${result.status} ${result.statusText}`);
    }
  }

  /**
   * Dispose the request context. Called in After hook.
   */
  async dispose(): Promise<void> {
    if (this.requestContext) {
      await this.requestContext.dispose();
      this.requestContext = undefined;
    }
  }
}

/**
 * Resolve a dot-notation path (with array index support) from a JSON object.
 *
 * Examples:
 * - "id" → obj.id
 * - "data.name" → obj.data.name
 * - "data.items[0].id" → obj.data.items[0].id
 * - "data.items[0].nested.value" → obj.data.items[0].nested.value
 */
export function resolveJsonPath(path: string, obj: unknown): unknown {
  if (obj === null || obj === undefined) return undefined;

  // Split on dots, but handle array indices within segments
  const segments = path.split('.').reduce<string[]>((acc, segment) => {
    // Handle array indices: "items[0]" → ["items", "0"]
    const arrayMatch = segment.match(/^(.+?)\[(\d+)\]$/);
    if (arrayMatch) {
      acc.push(arrayMatch[1], arrayMatch[2]);
    } else {
      acc.push(segment);
    }
    return acc;
  }, []);

  let current: unknown = obj;
  for (const segment of segments) {
    if (current === null || current === undefined) return undefined;

    if (Array.isArray(current)) {
      const index = parseInt(segment, 10);
      if (isNaN(index)) return undefined;
      current = current[index];
    } else if (typeof current === 'object') {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return undefined;
    }
  }

  return current;
}
