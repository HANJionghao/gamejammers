import { AppSettings } from '../types';

const SETTINGS_STORAGE_KEY = 'vibe-coding-tool-settings';

const DEFAULT_SETTINGS: AppSettings = {
  maxRejectionsPerRound: 3,
  autoSave: true,
  enableSelfReflection: true,
  enablePMConfirmation: true,
  maxConversationDepth: 5,
  textModel: 'gemini-2.5-flash',
  imageModel: 'nano-banana',
};

export class SettingsService {
  getSettings(): AppSettings {
    try {
      const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        return { ...DEFAULT_SETTINGS, ...parsed };
      }
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
    return { ...DEFAULT_SETTINGS };
  }

  saveSettings(settings: Partial<AppSettings>): void {
    try {
      const current = this.getSettings();
      const updated = { ...current, ...settings };
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  }

  updateSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void {
    const current = this.getSettings();
    this.saveSettings({ [key]: value });
  }

  resetToDefaults(): void {
    try {
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
    } catch (error) {
      console.error('Failed to reset settings:', error);
    }
  }

  getSetting<K extends keyof AppSettings>(key: K): AppSettings[K] {
    const settings = this.getSettings();
    return settings[key];
  }
}

export const settingsService = new SettingsService();

