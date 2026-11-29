export interface AdminSettings {
  chefName: string;
  chefEnabled: boolean;
  notifyOnOrder: boolean;
  notifyOnFinish: boolean;
  notifyTarget: string;
  chefOpenId: string;
}

const SETTINGS_KEY = 'jiayan_admin_settings';

const defaultSettings: AdminSettings = {
  chefName: '',
  chefEnabled: true,
  notifyOnOrder: true,
  notifyOnFinish: true,
  notifyTarget: '',
  chefOpenId: '',
};

export function getSettings(): AdminSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...defaultSettings, ...JSON.parse(raw) } : defaultSettings;
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: AdminSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
