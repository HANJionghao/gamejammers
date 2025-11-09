import { GoogleGenAI } from '@google/genai';
import { settingsService } from './settingsService';

const getGeminiApiKey = (): string => {
    const apiKey = (process.env as any).API_KEY || (process.env as any).GEMINI_API_KEY;
    if (!apiKey) {
        throw new Error('API_KEY environment variable not set');
    }
    return apiKey;
};

const callGeminiLLM = async (
    prompt: string,
    options?: {
        model?: string;
        temperature?: number;
        maxTokens?: number;
    }
): Promise<string> => {
    const apiKey = getGeminiApiKey();
    const ai = new GoogleGenAI({ apiKey });

    const settings = settingsService.getSettings();
    const model = options?.model || settings.textModel;
    
    const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
            ...(options?.temperature && { temperature: options.temperature }),
            ...(options?.maxTokens && { maxOutputTokens: options.maxTokens }),
        },
    });

    return response.text;
};

export const callLLM = async (
    prompt: string,
    options?: {
        model?: string;
        temperature?: number;
        maxTokens?: number;
    }
): Promise<string> => {
    return callGeminiLLM(prompt, options);
};