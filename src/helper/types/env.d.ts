export {};

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      BROWSER: 'chrome' | 'firefox' | 'webkit';
      ENV: 'STG' | 'PRD' | 'DEV';
      BASEURL: string;
      HEAD: 'true' | 'false';

      // API Service URLs (keyed by service name: API_URL_<SERVICE>)
      API_URL_AUTH?: string;
      API_URL_MATERIAL_MANAGEMENT?: string;
      API_URL_MATERIAL_SPECIFICATION_MANAGEMENT?: string;
      API_URL_MASTER_SPECIFICATION_MANAGEMENT?: string;
      API_URL_MASTERDATA_MANAGEMENT?: string;
      API_URL_ROLES_MANAGEMENT?: string;
      API_URL_USER?: string;
      [key: `API_URL_${string}`]: string | undefined;
    }
  }
}
