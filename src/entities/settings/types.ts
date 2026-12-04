export interface AppSettings {
  autoStart: boolean;
  logging: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = { autoStart: false, logging: false };
