/**
 * Types and interfaces for the API client layer.
 */

export interface ApiResponse<T = Record<string, unknown>> {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: T;
  ok: boolean;
  /** Raw response text (useful for non-JSON responses) */
  rawText: string;
}

export interface ApiRequestOptions {
  /** Query parameters appended to the URL */
  params?: Record<string, string | number | boolean>;
  /** Additional headers (merged with defaults) */
  headers?: Record<string, string>;
  /** Request timeout in ms (default: 30000) */
  timeout?: number;
  /** Whether to fail on non-2xx status (default: false — returns response regardless) */
  failOnError?: boolean;
}

export interface ServiceConfig {
  /** Base URL for the service */
  baseUrl: string;
  /** Service name identifier */
  name: string;
}
