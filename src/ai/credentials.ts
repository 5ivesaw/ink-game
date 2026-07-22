export interface ProviderConfiguration {
  baseUrl: string;
  model: string;
  authorizationScheme: 'Bearer' | 'x-api-key';
}

let secret: string | undefined;
let configuration: ProviderConfiguration | undefined;

export function rememberProviderCredential(key: string, config: ProviderConfiguration): void {
  secret = key.trim();
  configuration = { ...config, baseUrl: config.baseUrl.trim().replace(/\/$/, '') };
}

export function forgetProviderCredential(): void { secret = undefined; configuration = undefined; }
export function hasProviderCredential(): boolean { return Boolean(secret && configuration); }
export function withProviderCredential<T>(callback: (key: string, config: ProviderConfiguration) => T): T | undefined {
  if (!secret || !configuration) return undefined;
  return callback(secret, configuration);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', forgetProviderCredential);
  window.addEventListener('beforeunload', forgetProviderCredential);
}
