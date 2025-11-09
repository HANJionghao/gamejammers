import { Message, GameDesignDocument, GameCode, GameAsset, Role } from '../types';
import { callLLM } from './llmApiService';
import { settingsService } from './settingsService';

class GDDService {
  private currentGDD: GameDesignDocument | null = null;

  async generateOrUpdateGDD(
    messages: Message[],
    projectId: string,
    projectName: string,
    code?: GameCode,
    assets?: GameAsset[]
  ): Promise<GameDesignDocument> {
    const settings = settingsService.getSettings();

    const userMessages = messages.filter(msg => msg.role === Role.USER);
    const designerMessages = messages.filter(msg => msg.role === Role.DESIGNER);
    const pmMessages = messages.filter(msg => msg.role === Role.PM);
    const orchestratorMessages = messages.filter(msg => msg.role === Role.ORCHESTRATOR);

    const conversationSummary = messages
      .slice(-20)
      .map(msg => {
        const role = msg.role;
        const content = msg.content.substring(0, 300);
        const goals = msg.goals ? `\nGoals: ${msg.goals.join(', ')}` : '';
        const reflection = msg.reflection 
          ? `\nReflection: ${msg.reflection.overallAssessment}` 
          : '';
        return `${role}: ${content}${goals}${reflection}`;
      })
      .join('\n\n');

    const designContent = designerMessages
      .map(msg => msg.content)
      .join('\n\n')
      .substring(0, 2000);

    const pmGoals = pmMessages
      .map(msg => msg.content)
      .join('\n\n')
      .substring(0, 1000);

    let codeInfo = '';
    if (code) {
      if (code.files && code.files.length > 0) {
        codeInfo = `Code files: ${code.files.map(f => f.name).join(', ')}\n`;
        codeInfo += `Total files: ${code.files.length}`;
      } else {
        const files = [];
        if (code.html) files.push('HTML');
        if (code.css) files.push('CSS');
        if (code.js) files.push('JavaScript');
        codeInfo = `Code files: ${files.join(', ')}`;
      }
    }

    let assetInfo = '';
    if (assets && assets.length > 0) {
      assetInfo = `Total assets: ${assets.length}\n`;
      assetInfo += `Asset types: Images, Sprites, etc.`;
    }

    const prompt = `You are a Game Design Document (GDD) generator. Based on the conversation history and project information, generate a comprehensive GDD in JSON format.

Project Name: ${projectName}

Conversation Summary:
${conversationSummary}

Design Information:
${designContent || 'No specific design information yet.'}

PM Goals:
${pmGoals || 'No PM goals set yet.'}

Current Implementation:
${codeInfo || 'No code implemented yet.'}
${assetInfo ? `\n${assetInfo}` : ''}

Generate a Game Design Document in the following JSON format:
{
  "title": "Game Title",
  "overview": "Brief overview of the game (2-3 sentences)",
  "genre": "Game genre (e.g., Platformer, Puzzle, Action, etc.)",
  "targetAudience": "Target audience description",
  "coreMechanics": ["mechanic1", "mechanic2", "mechanic3"],
  "gameplay": "Detailed gameplay description (3-5 sentences)",
  "artStyle": "Art style description",
  "technicalRequirements": "Technical requirements and constraints",
  "features": ["feature1", "feature2", "feature3"],
  "timeline": "Development timeline or milestones (if mentioned)",
  "notes": "Additional notes or considerations"
}

Important:
- Extract information from the conversation, especially from Designer and PM messages
- If information is missing, use reasonable defaults based on the game description
- Keep descriptions concise but informative
- Update existing information if new details are provided
- Return ONLY valid JSON, no additional text

Response:`;

    try {
      const response = await callLLM(prompt, { model: settings.textModel });
      
      let gddData: any;
      try {
        let jsonText = response.trim();
        const codeBlockMatch = jsonText.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (codeBlockMatch) {
          jsonText = codeBlockMatch[1];
        }

        const firstBrace = jsonText.indexOf('{');
        const lastBrace = jsonText.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          jsonText = jsonText.substring(firstBrace, lastBrace + 1);
          gddData = JSON.parse(jsonText);
        } else {
          throw new Error('No valid JSON object found in response');
        }
      } catch (e) {
        console.error('Failed to parse GDD JSON response:', e, 'Response was:', response);
        const userFirstMessage = userMessages[0]?.content || 'New Game';
        gddData = {
          title: projectName || 'Untitled Game',
          overview: userFirstMessage.substring(0, 200),
          genre: 'Action',
          targetAudience: 'General',
          coreMechanics: [],
          gameplay: userFirstMessage.substring(0, 500),
          artStyle: 'To be determined',
          technicalRequirements: 'HTML5, CSS3, JavaScript',
          features: [],
          notes: 'GDD generation in progress...',
        };
      }

      const gdd: GameDesignDocument = {
        id: this.currentGDD?.id || `gdd-${Date.now()}`,
        projectId,
        title: gddData.title || projectName || 'Untitled Game',
        overview: gddData.overview || '',
        genre: gddData.genre || 'Action',
        targetAudience: gddData.targetAudience || 'General',
        coreMechanics: Array.isArray(gddData.coreMechanics) 
          ? gddData.coreMechanics 
          : [],
        gameplay: gddData.gameplay || '',
        artStyle: gddData.artStyle || 'To be determined',
        technicalRequirements: gddData.technicalRequirements || 'HTML5, CSS3, JavaScript',
        features: Array.isArray(gddData.features) 
          ? gddData.features 
          : [],
        timeline: gddData.timeline,
        notes: gddData.notes || '',
        lastUpdated: new Date().toISOString(),
      };

      this.currentGDD = gdd;
      return gdd;
    } catch (error) {
      console.error('Error generating GDD:', error);
      
      const userFirstMessage = userMessages[0]?.content || 'New Game';
      const defaultGDD: GameDesignDocument = {
        id: `gdd-${Date.now()}`,
        projectId,
        title: projectName || 'Untitled Game',
        overview: userFirstMessage.substring(0, 200),
        genre: 'Action',
        targetAudience: 'General',
        coreMechanics: [],
        gameplay: userFirstMessage.substring(0, 500),
        artStyle: 'To be determined',
        technicalRequirements: 'HTML5, CSS3, JavaScript',
        features: [],
        notes: 'GDD generation failed. Please try again.',
        lastUpdated: new Date().toISOString(),
      };
      
      this.currentGDD = defaultGDD;
      return defaultGDD;
    }
  }

  getCurrentGDD(): GameDesignDocument | null {
    return this.currentGDD;
  }

  setCurrentGDD(gdd: GameDesignDocument): void {
    this.currentGDD = gdd;
  }

  clear(): void {
    this.currentGDD = null;
  }

  // Convert GDD to Markdown format
  gddToMarkdown(gdd: GameDesignDocument): string {
    let markdown = `# ${gdd.title}\n\n`;
    markdown += `**Last Updated:** ${new Date(gdd.lastUpdated).toLocaleString()}\n\n`;
    
    if (gdd.overview) {
      markdown += `## Overview\n\n${gdd.overview}\n\n`;
    }
    
    if (gdd.genre) {
      markdown += `## Genre\n\n${gdd.genre}\n\n`;
    }
    
    if (gdd.targetAudience) {
      markdown += `## Target Audience\n\n${gdd.targetAudience}\n\n`;
    }
    
    if (gdd.coreMechanics && gdd.coreMechanics.length > 0) {
      markdown += `## Core Mechanics\n\n`;
      gdd.coreMechanics.forEach((mechanic, index) => {
        markdown += `${index + 1}. ${mechanic}\n`;
      });
      markdown += `\n`;
    }
    
    if (gdd.gameplay) {
      markdown += `## Gameplay\n\n${gdd.gameplay}\n\n`;
    }
    
    if (gdd.artStyle) {
      markdown += `## Art Style\n\n${gdd.artStyle}\n\n`;
    }
    
    if (gdd.features && gdd.features.length > 0) {
      markdown += `## Features\n\n`;
      gdd.features.forEach((feature, index) => {
        markdown += `${index + 1}. ${feature}\n`;
      });
      markdown += `\n`;
    }
    
    if (gdd.technicalRequirements) {
      markdown += `## Technical Requirements\n\n${gdd.technicalRequirements}\n\n`;
    }
    
    if (gdd.timeline) {
      markdown += `## Timeline\n\n${gdd.timeline}\n\n`;
    }
    
    if (gdd.notes) {
      markdown += `## Notes\n\n${gdd.notes}\n\n`;
    }
    
    return markdown;
  }

  // Parse GDD from Markdown (simple parsing, JSON as fallback)
  markdownToGDD(markdown: string, projectId: string, projectName: string): GameDesignDocument {
    const gdd: GameDesignDocument = {
      id: `gdd-${Date.now()}`,
      projectId,
      title: projectName || 'Untitled Game',
      overview: '',
      genre: '',
      targetAudience: '',
      coreMechanics: [],
      gameplay: '',
      artStyle: '',
      technicalRequirements: '',
      features: [],
      notes: '',
      lastUpdated: new Date().toISOString(),
    };

    // Extract title
    const titleMatch = markdown.match(/^#\s+(.+)/m);
    if (titleMatch) {
      gdd.title = titleMatch[1].trim();
    }

    // Extract sections
    const sections: Record<string, string> = {};
    const sectionPattern = /^##\s+(.+?)\n\n([\s\S]*?)(?=\n##|$)/gm;
    let match;
    
    while ((match = sectionPattern.exec(markdown)) !== null) {
      const sectionName = match[1].trim();
      const content = match[2].trim();
      sections[sectionName.toLowerCase()] = content;
    }

    // Map to GDD fields
    if (sections['overview']) {
      gdd.overview = sections['overview'];
    }
    if (sections['genre']) {
      gdd.genre = sections['genre'];
    }
    if (sections['target audience']) {
      gdd.targetAudience = sections['target audience'];
    }
    if (sections['core mechanics']) {
      const mechanics = sections['core mechanics']
        .split('\n')
        .map(line => line.replace(/^\d+\.\s*/, '').trim())
        .filter(line => line.length > 0);
      gdd.coreMechanics = mechanics;
    }
    if (sections['gameplay']) {
      gdd.gameplay = sections['gameplay'];
    }
    if (sections['art style']) {
      gdd.artStyle = sections['art style'];
    }
    if (sections['features']) {
      const features = sections['features']
        .split('\n')
        .map(line => line.replace(/^\d+\.\s*/, '').trim())
        .filter(line => line.length > 0);
      gdd.features = features;
    }
    if (sections['technical requirements']) {
      gdd.technicalRequirements = sections['technical requirements'];
    }
    if (sections['timeline']) {
      gdd.timeline = sections['timeline'];
    }
    if (sections['notes']) {
      gdd.notes = sections['notes'];
    }

    return gdd;
  }
}

export const gddService = new GDDService();