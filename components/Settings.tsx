import React, { useState, useEffect } from 'react';
import { Icon } from './Icon';
import { AppSettings } from '../types';
import { settingsService } from '../services/settingsService';

interface SettingsProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsChange?: (settings: AppSettings) => void;
}

export const Settings: React.FC<SettingsProps> = ({ isOpen, onClose, onSettingsChange }) => {
  const [settings, setSettings] = useState<AppSettings>(settingsService.getSettings());
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSettings(settingsService.getSettings());
      setHasChanges(false);
    }
  }, [isOpen]);

  const handleChange = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSave = () => {
    settingsService.saveSettings(settings);
    setHasChanges(false);
    onSettingsChange?.(settings);
    onClose();
  };

  const handleReset = () => {
    settingsService.resetToDefaults();
    const defaults = settingsService.getSettings();
    setSettings(defaults);
    setHasChanges(true);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-vibe-bg-light rounded-lg border border-vibe-bg-dark w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-vibe-bg-light border-b border-vibe-bg-dark p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Icon name="settings" className="w-6 h-6 text-vibe-primary" />
            <h2 className="text-2xl font-bold">Settings</h2>
          </div>
          <button
            onClick={onClose}
            className="text-vibe-text-muted hover:text-vibe-text transition-colors"
          >
            <Icon name="stop" className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-vibe-text">
              Max Rejections Per Round
            </label>
            <p className="text-xs text-vibe-text-muted mb-2">
              Maximum number of times a team member can be rejected by PM/Orchestrator in one round. After reaching this limit, the work will be automatically approved or given final feedback.
            </p>
            <div className="flex items-center space-x-4">
              <input
                type="range"
                min="1"
                max="10"
                value={settings.maxRejectionsPerRound}
                onChange={(e) => handleChange('maxRejectionsPerRound', parseInt(e.target.value))}
                className="flex-1"
              />
              <span className="text-vibe-primary font-bold min-w-[3rem] text-center">
                {settings.maxRejectionsPerRound}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-semibold text-vibe-text">
              Max Conversation Depth
            </label>
            <p className="text-xs text-vibe-text-muted mb-2">
              Maximum number of consecutive conversation rounds to prevent infinite loops.
            </p>
            <div className="flex items-center space-x-4">
              <input
                type="range"
                min="3"
                max="10"
                value={settings.maxConversationDepth}
                onChange={(e) => handleChange('maxConversationDepth', parseInt(e.target.value))}
                className="flex-1"
              />
              <span className="text-vibe-primary font-bold min-w-[3rem] text-center">
                {settings.maxConversationDepth}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <label className="block text-sm font-semibold text-vibe-text">
                Auto Save
              </label>
              <p className="text-xs text-vibe-text-muted">
                Automatically save code and assets to project folder
              </p>
            </div>
            <button
              onClick={() => handleChange('autoSave', !settings.autoSave)}
              className={`relative w-14 h-8 rounded-full transition-colors ${
                settings.autoSave ? 'bg-vibe-primary' : 'bg-vibe-bg-dark'
              }`}
            >
              <span
                className={`absolute top-1 left-1 w-6 h-6 bg-white rounded-full transition-transform ${
                  settings.autoSave ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <label className="block text-sm font-semibold text-vibe-text">
                Enable Self-Reflection
              </label>
              <p className="text-xs text-vibe-text-muted">
                Team members perform self-assessment before submitting work
              </p>
            </div>
            <button
              onClick={() => handleChange('enableSelfReflection', !settings.enableSelfReflection)}
              className={`relative w-14 h-8 rounded-full transition-colors ${
                settings.enableSelfReflection ? 'bg-vibe-primary' : 'bg-vibe-bg-dark'
              }`}
            >
              <span
                className={`absolute top-1 left-1 w-6 h-6 bg-white rounded-full transition-transform ${
                  settings.enableSelfReflection ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <label className="block text-sm font-semibold text-vibe-text">
                Enable PM Confirmation
              </label>
              <p className="text-xs text-vibe-text-muted">
                PM evaluates and confirms team member outputs
              </p>
            </div>
            <button
              onClick={() => handleChange('enablePMConfirmation', !settings.enablePMConfirmation)}
              className={`relative w-14 h-8 rounded-full transition-colors ${
                settings.enablePMConfirmation ? 'bg-vibe-primary' : 'bg-vibe-bg-dark'
              }`}
            >
              <span
                className={`absolute top-1 left-1 w-6 h-6 bg-white rounded-full transition-transform ${
                  settings.enablePMConfirmation ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="border-t border-vibe-bg-dark pt-6 space-y-4">
            <h3 className="text-sm font-semibold text-vibe-text mb-4">Model Settings</h3>
            
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-vibe-text">
                Text Generation Model
              </label>
              <p className="text-xs text-vibe-text-muted mb-2">
                LLM model for conversations, code generation, and decision making
              </p>
              <select
                value={settings.textModel}
                onChange={(e) => handleChange('textModel', e.target.value as 'gemini-2.5-flash' | 'gemini-2.5-pro')}
                className="w-full bg-vibe-bg-dark border border-vibe-bg rounded-lg px-4 py-2 text-vibe-text focus:outline-none focus:ring-2 focus:ring-vibe-primary"
              >
                <option value="gemini-2.5-flash">Gemini 2.5 Flash (Fast, Default)</option>
                <option value="gemini-2.5-pro">Gemini 2.5 Pro (High Quality)</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-semibold text-vibe-text">
                Image Generation Model
              </label>
              <p className="text-xs text-vibe-text-muted mb-2">
                Image generation model for creating game visual assets
              </p>
              <select
                value={settings.imageModel}
                onChange={(e) => handleChange('imageModel', e.target.value as 'nano-banana' | 'gemini-2.5-flash-image')}
                className="w-full bg-vibe-bg-dark border border-vibe-bg rounded-lg px-4 py-2 text-vibe-text focus:outline-none focus:ring-2 focus:ring-vibe-primary"
              >
                <option value="nano-banana">Nano Banana (Default)</option>
                <option value="gemini-2.5-flash-image">Gemini 2.5 Flash Image</option>
              </select>
            </div>
          </div>
        </div>

        <div className="sticky bottom-0 bg-vibe-bg-light border-t border-vibe-bg-dark p-4 flex items-center justify-between">
          <button
            onClick={handleReset}
            className="px-4 py-2 text-sm text-vibe-text-muted hover:text-vibe-text transition-colors"
          >
            Reset to Default
          </button>
          <div className="flex items-center space-x-3">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-vibe-bg-dark hover:bg-opacity-80 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!hasChanges}
              className="px-4 py-2 bg-vibe-primary hover:bg-opacity-80 disabled:bg-vibe-bg-dark disabled:text-vibe-text-muted disabled:cursor-not-allowed rounded-lg transition-colors font-semibold"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

