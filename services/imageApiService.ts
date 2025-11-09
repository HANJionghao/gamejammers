import { GoogleGenAI, Modality } from '@google/genai';
import { settingsService } from './settingsService';

const getGeminiApiKey = (): string => {
    const apiKey = (process.env as any).API_KEY || (process.env as any).GEMINI_API_KEY;
    if (!apiKey) {
        throw new Error('API_KEY environment variable not set');
    }
    return apiKey;
};

const getNanoBananaApiKey = (): string => {
    const apiKey = (process.env as any).NANO_BANANA_API_KEY;
    if (!apiKey) {
        throw new Error('NANO_BANANA_API_KEY environment variable not set');
    }
    return apiKey;
};

const callNanoBananaImageAPI = async (prompt: string): Promise<string[]> => {
    const nanoBananaApiKey = getNanoBananaApiKey();

    const response = await fetch('https://api.nanobanana.ai/v1/generate', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${nanoBananaApiKey}`,
        },
        body: JSON.stringify({
            prompt: prompt,
            num_images: 1,
        }),
    });

    if (!response.ok) {
        throw new Error(`Nano Banana API error: ${response.statusText}`);
    }

    const data = await response.json();
    if (data.images && data.images.length > 0) {
        return data.images.map((img: string) => {
            if (img.startsWith('http')) {
                return img;
            }
            return `data:image/png;base64,${img}`;
        });
    }

    throw new Error('No images returned from Nano Banana API');
};

const callGeminiImageAPI = async (prompt: string): Promise<string[]> => {
    const apiKey = getGeminiApiKey();
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
            parts: [{ text: prompt }],
        },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    });

    const images: string[] = [];
    if (response.candidates && response.candidates.length > 0) {
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                const mimeType = part.inlineData.mimeType || 'image/png';
                const imageData = part.inlineData.data;
                const dataUrl = `data:${mimeType};base64,${imageData}`;
                images.push(dataUrl);
            }
        }
    }

    if (images.length > 0) {
        return images;
    }

    throw new Error('No images returned from Gemini Image API');
};

export const generateImage = async (prompt: string): Promise<string[]> => {
    const settings = settingsService.getSettings();
    
    try {
        switch (settings.imageModel) {
            case 'nano-banana':
                try {
                    return await callNanoBananaImageAPI(prompt);
                } catch (nanoError) {
                    console.warn('Nano Banana API failed, falling back to Gemini:', nanoError);
                    return await callGeminiImageAPI(prompt);
                }
            case 'gemini-2.5-flash-image':
            default:
                return await callGeminiImageAPI(prompt);
        }
    } catch (error) {
        console.error('Error generating image:', error);
        console.warn('Image generation not available. Using placeholder.');
        return [`https://picsum.photos/seed/${encodeURIComponent(prompt)}/400/400`];
    }
};