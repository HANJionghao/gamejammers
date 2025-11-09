import { CodeFile, GameCode } from '../types';
import { callLLM } from './llmApiService';

export const generateCode = async (
    requirements: string,
    filenames: string[],
    context?: {
        existingCode?: GameCode;
        additionalContext?: string;
    }
): Promise<CodeFile[]> => {
    let codeGenPrompt = `You are an expert web developer. Generate complete, functional code files for a web game.

Requirements:
${requirements}
${context?.additionalContext ? `\nAdditional context:\n${context.additionalContext}` : ''}`;

    if (context?.existingCode) {
        const existingCode = context.existingCode;
        if (existingCode.files && existingCode.files.length > 0) {
            codeGenPrompt += '\n\nExisting code files:\n' + 
                existingCode.files.map((f: CodeFile) => `${f.name}:\n${f.content.substring(0, 500)}`).join('\n\n');
        } else if (existingCode.html || existingCode.css || existingCode.js) {
            codeGenPrompt += '\n\nExisting code:\n';
            if (existingCode.html) codeGenPrompt += `index.html:\n${existingCode.html.substring(0, 500)}\n\n`;
            if (existingCode.css) codeGenPrompt += `style.css:\n${existingCode.css.substring(0, 500)}\n\n`;
            if (existingCode.js) codeGenPrompt += `script.js:\n${existingCode.js.substring(0, 500)}\n\n`;
        }
    }

    codeGenPrompt += `\n\nFiles to generate: ${filenames.join(', ')}

Generate complete code for each file. The code should be:
- Functional and ready to run
- Well-structured and commented
- Use proper file references (e.g., <link href="style.css">, <script src="script.js">)
- Follow best practices

Respond in JSON format with an array of file objects:
{
  "files": [
    {
      "name": "index.html",
      "content": "<!DOCTYPE html>\\n<html>...</html>"
    },
    {
      "name": "style.css",
      "content": "body { ... }"
    },
    {
      "name": "script.js",
      "content": "// Game code..."
    }
  ]
}

IMPORTANT:
- Use \\n for newlines in the content strings
- Escape quotes properly (use \\\" for double quotes)
- Generate ALL requested files
- Make sure file references match the filenames exactly`;

    const response = await callLLM(codeGenPrompt);
    
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
        throw new Error('Failed to parse code generation response');
    }

    const parsed = JSON.parse(jsonMatch[0]);
    if (!parsed.files || !Array.isArray(parsed.files)) {
        throw new Error('Invalid response format: expected files array');
    }

    const generatedFiles: CodeFile[] = [];
    for (const filename of filenames) {
        const file = parsed.files.find((f: any) => f.name === filename || f.name.endsWith(filename));
        if (file && file.content) {
            generatedFiles.push({
                name: file.name,
                content: file.content,
            });
        }
    }

    if (generatedFiles.length === 0) {
        throw new Error('No valid files were generated');
    }

    return generatedFiles;
};

