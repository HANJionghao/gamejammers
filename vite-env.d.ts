/// <reference types="vite/client" />

interface Window {
  GEMINI_API_KEY?: string;
  NANO_BANANA_API_KEY?: string;
  electronAPI?: {
    exists: (path: string) => Promise<{ exists: boolean }>;
    readFile: (path: string) => Promise<{ success: boolean; content?: string; error?: string }>;
    readDir: (path: string) => Promise<{ success: boolean; entries?: { name: string; path: string; isDirectory: boolean }[]; error?: string; }>;
    mkdir: (path: string) => Promise<{ success: boolean; error?: string; }>;
    writeFile: (path: string, content: string, encoding?: string) => Promise<{ success: boolean; error?: string; }>;
    getDocumentsPath: () => Promise<{ success: boolean; path?: string; error?: string }>;
    openPath: (path: string) => Promise<void>;
  };
}