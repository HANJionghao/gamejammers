import { Tool, ToolCall, ToolResult } from '../types';
import { generateImage } from './imageApiService';
import { generateCode } from './codeGenerationService';
import { CodeFile } from '../types';

class ToolRegistry {
  private tools: Map<string, Tool> = new Map();

  register(tool: Tool): void {
    this.tools.set(tool.name, tool);
  }

  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  getAll(): Tool[] {
    return Array.from(this.tools.values());
  }

  getToolsDescription(): string {
    return this.getAll().map(tool => {
      const params = Object.entries(tool.parameters)
        .map(([name, param]) => {
          const required = param.required !== false ? 'required' : 'optional';
          return `  - ${name} (${param.type}, ${required}): ${param.description}`;
        })
        .join('\n');
      
      return `${tool.name}:
  Description: ${tool.description}
  Parameters:
${params}`;
    }).join('\n\n');
  }
}

class ToolExecutor {
  constructor(private registry: ToolRegistry) {}

  async execute(toolCall: ToolCall, context?: any): Promise<ToolResult> {
    const tool = this.registry.get(toolCall.tool);
    
    if (!tool) {
      return {
        success: false,
        error: `Tool "${toolCall.tool}" not found`,
      };
    }

    const missingParams: string[] = [];
    for (const [name, param] of Object.entries(tool.parameters)) {
      if (param.required !== false && !(name in toolCall.args)) {
        missingParams.push(name);
      }
    }

    if (missingParams.length > 0) {
      return {
        success: false,
        error: `Missing required parameters: ${missingParams.join(', ')}`,
      };
    }

    try {
      return await tool.execute(toolCall.args, context);
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async executeBatch(toolCalls: ToolCall[], context?: any): Promise<ToolResult[]> {
    const results: ToolResult[] = [];
    for (const toolCall of toolCalls) {
      const result = await this.execute(toolCall, context);
      results.push(result);
    }
    return results;
  }
}

const toolRegistry = new ToolRegistry();
const toolExecutor = new ToolExecutor(toolRegistry);

toolRegistry.register({
  name: 'image_gen',
  description: 'Generate images using AI. Can generate multiple images at once.',
  parameters: {
    prompt: {
      type: 'string',
      description: 'The image generation prompt describing what to generate',
      required: true,
    },
    outfile: {
      type: 'string',
      description: 'Output filename (optional, will be auto-generated if not provided)',
      required: false,
    },
    count: {
      type: 'number',
      description: 'Number of images to generate (default: 1)',
      required: false,
    },
  },
  execute: async (args) => {
    const prompt = args.prompt as string;
    const count = (args.count as number) || 1;
    
    try {
      const images = await generateImage(prompt);
      const resultImages = images.slice(0, count);
      
      return {
        success: true,
        data: {
          images: resultImages.map((url, index) => ({
            url,
            filename: args.outfile 
              ? (count > 1 ? `${args.outfile}_${index + 1}.png` : `${args.outfile}.png`)
              : `generated_${Date.now()}_${index + 1}.png`,
            prompt,
          })),
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Image generation failed',
      };
    }
  },
});

toolRegistry.register({
  name: 'code_write',
  description: 'Generate and write code files using AI. Provide requirements/description and file names, and the tool will generate the code using Gemini.',
  parameters: {
    requirements: {
      type: 'string',
      description: 'Description of what code needs to be written (e.g., "Create a space shooter game with player movement, enemies, and collision detection")',
      required: true,
    },
    filenames: {
      type: 'array',
      description: 'Array of filenames to generate (e.g., ["index.html", "style.css", "script.js"])',
      required: true,
    },
    context: {
      type: 'string',
      description: 'Additional context about existing code, design requirements, or constraints (optional)',
      required: false,
    },
  },
  execute: async (args, toolContext) => {
    const requirements = args.requirements as string;
    const filenames = args.filenames as string[];
    const context = args.context as string | undefined;
    
    if (!requirements || !filenames || !Array.isArray(filenames) || filenames.length === 0) {
      return {
        success: false,
        error: 'requirements and filenames (array) are required',
      };
    }

    try {
      const generatedFiles = await generateCode(requirements, filenames, {
        existingCode: toolContext?.currentCode,
        additionalContext: context,
      });

      return {
        success: true,
        data: {
          files: generatedFiles,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Code generation failed',
      };
    }
  },
});

toolRegistry.register({
  name: 'file_read',
  description: 'Read existing code files to understand current implementation',
  parameters: {
    filenames: {
      type: 'array',
      description: 'Array of filenames to read (e.g., ["index.html", "style.css"])',
      required: true,
    },
  },
  execute: async (args, context) => {
    const filenames = args.filenames as string[];
    const currentCode = context?.currentCode;

    if (!currentCode) {
      return {
        success: false,
        error: 'No code context available',
      };
    }

    const files: CodeFile[] = currentCode.files || [];
    if (files.length === 0 && (currentCode.html || currentCode.css || currentCode.js)) {
      if (currentCode.html) files.push({ name: 'index.html', content: currentCode.html });
      if (currentCode.css) files.push({ name: 'style.css', content: currentCode.css });
      if (currentCode.js) files.push({ name: 'script.js', content: currentCode.js });
    }

    const requestedFiles = filenames.map(filename => {
      const file = files.find(f => f.name === filename || f.name.endsWith(filename));
      return file ? { name: file.name, content: file.content } : null;
    }).filter(Boolean) as CodeFile[];

    return {
      success: true,
      data: {
        files: requestedFiles,
      },
    };
  },
});

toolRegistry.register({
  name: 'asset_search',
  description: 'Search for game assets from external sources (OpenGameArt, Kenney.nl, etc.)',
  parameters: {
    query: {
      type: 'string',
      description: 'Search query (e.g., "space ship", "background", "character sprite")',
      required: true,
    },
    category: {
      type: 'string',
      description: 'Asset category (optional: "sprite", "background", "sound", etc.)',
      required: false,
    },
    limit: {
      type: 'number',
      description: 'Maximum number of results (default: 10)',
      required: false,
    },
  },
  execute: async (args) => {
    const query = args.query as string;
    const limit = (args.limit as number) || 10;
    
    return {
      success: true,
      data: {
        message: `Asset search for "${query}" would return ${limit} results. This feature is not yet implemented.`,
        assets: [],
      },
    };
  },
});

export { toolRegistry, toolExecutor };

