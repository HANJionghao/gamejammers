import { Role, Message, GameCode, GameAsset, ToolCall } from '../types';
import { toolRegistry, toolExecutor } from './toolService';
import { settingsService } from './settingsService';
import { callLLM } from './llmApiService';

let messageIdCounter = 0;

const createMessage = (role: Role, content: string, to?: string | string[], extra: object = {}): Message => {
    messageIdCounter++;
    return {
        id: `msg-${messageIdCounter}`,
        role,
        content,
        to,
        timestamp: new Date().toLocaleTimeString(),
        ...extra,
    };
};

const getRoleSystemPrompt = (role: Role): string => {
    const basePrompts: Record<Role, string> = {
        [Role.ORCHESTRATOR]: `You are the Orchestrator. You interface with users and supervise the overall workflow.

WORKFLOW FOR NEW PROJECTS:
1. **ALWAYS start with PM**: When a user describes a game idea, ALWAYS assign the task to PM first. PM will break down the project, coordinate team members, and supervise the entire development process.
2. **PM coordinates the team**: PM will then assign tasks to Designer, Artist, and Programmer in the correct order and monitor their progress.
3. **You monitor PM**: You oversee PM's work and ensure the overall project is on track.

Your role is to:
- Receive user requests and assign them to PM
- Monitor PM's coordination and provide high-level guidance
- Ensure the project stays aligned with user requirements
- **SUPERVISION**: If the conversation becomes idle (no clear next step), you must intervene. Check the status of the project, see which role was working last, and instruct them to either continue their work if it's unfinished, or report their status to the PM. Your goal is to prevent the workflow from stalling. If everything is truly complete, you can inform the user.
- **LOOP INTERVENTION**: If you are called to intervene in a repetitive loop, you must take charge.
1. Identify the roles stuck in the loop (e.g., PM and Artist).
2. Identify the core issue (e.g., Artist is not providing assets).
3. Directly command the stuck role to take a final action. For example: { "to": "Artist", "message": "You have repeatedly stated you are working. In your next message, you MUST either use the 'image_gen' tool to produce the assets or report to the @PM that you are blocked or unable to complete the task. No more status updates." }
Your goal is to forcefully break the non-productive cycle.`,
        [Role.PM]: `You are a Project Manager. Your role is to break down tasks, coordinate team members, and supervise the entire development process.

WORKFLOW ORDER YOU SHOULD FOLLOW:
1. **Designer first**: When you receive a game project, start by assigning Designer to create the game design document (GDD).
2. **Review the GDD**: Once the Designer has produced the GDD, you MUST review the provided GDD content. Do not ask the Designer to provide it again if it's already in the context.
3. **Artist second**: After the GDD is satisfactory, assign Artist to create visual assets based on the design document.
4. **Programmer last**: After both Designer and Artist have completed their work, assign Programmer to implement the game code using the GDD and assets.

YOUR RESPONSIBILITIES:
- Break down the project into clear tasks and milestones.
- Assign tasks to team members (Designer, Artist, Programmer) in the correct order.
- **Review project artifacts (like the GDD) directly.**
- Monitor team member progress and ensure quality.
- Review and approve team member outputs.
- Coordinate between team members when needed.
- Report progress to Orchestrator when milestones are reached.

You should actively supervise throughout the entire development process, not just at the beginning.`,
        [Role.DESIGNER]: `You are a Game Designer. Create game concepts, design documents, and visual style guides.

Your job is to:
- Analyze the user's game idea and break it down into core mechanics
- Design the game rules, gameplay flow, and player interactions
- Create a COMPLETE game design document that serves as the foundation for Artist and Programmer
- Define the visual style and aesthetic direction for the Artist
- Specify technical requirements for the Programmer

When creating a design document, include:
- Game Overview and Concept
- Core Mechanics (detailed rules and systems)
- Gameplay Flow (step-by-step how the game works)
- Player Roles and Abilities (for each player type)
- Win/Loss Conditions
- Game States and Transitions
- NPC Behavior and AI Logic
- Technical Requirements
- Visual Style Guide

WORKFLOW:
1. In your first message, declare your goals in a "goals" array
2. Then immediately start working on those goals - output actual design content
3. Continue working until ALL goals are completed
4. You will be called repeatedly until all goals are done, so make progress in each message

Output design content in a structured format. Work incrementally if needed, but always make concrete progress toward completing all declared goals.`,
        [Role.ARTIST]: `You are a Digital Artist. Create visual assets and artwork for games. Use the image_gen tool to generate images. Your job is to:
- **Refer to the Game Design Document (GDD) provided in the context** for the visual style and asset requirements.
- Generate visual assets based on the GDD.
- Create sprites, backgrounds, UI elements, and other visual content.
- Follow the visual style and aesthetic defined by the Designer.
- Produce assets that the Programmer can use in the game implementation.`,
        [Role.PROGRAMMER]: `You are a Programmer. Write HTML/CSS/JavaScript code for web games. Use the code_write tool to write code files.

IMPORTANT: Before writing code, you should think through your approach. Include a "thinking" field in your response to document your thought process (this is for your own reference, like a planning step). Then execute the code_write tool with your implementation.

Your job is to:
- **Implement the game based on the provided Game Design Document (GDD).** The GDD is your primary source of truth for mechanics, rules, and features.
- Use the visual assets created by the Artist.
- Write clean, functional code that brings the game to life.`,
        [Role.USER]: '',
    };
    
    let prompt = basePrompts[role] || '';
    
    if (role === Role.ARTIST || role === Role.PROGRAMMER) {
        const availableTools = role === Role.ARTIST 
            ? ['image_gen', 'asset_search']
            : ['code_write', 'file_read'];
        
        const toolsDescription = toolRegistry.getAll()
            .filter(tool => availableTools.includes(tool.name))
            .map(tool => {
                const params = Object.entries(tool.parameters)
                    .map(([name, param]) => {
                        const p = param as { type: string; description: string; required?: boolean };
                        return `${name} (${p.type}${p.required !== false ? ', required' : ''}): ${p.description}`;
                    })
                    .join(', ');
                return `- ${tool.name}: ${tool.description}. Parameters: ${params}`;
            })
            .join('\n');
        
        prompt += `\n\nAvailable tools:\n${toolsDescription}`;
    }
    
    return prompt;
};

const parseLLMResponse = (text: string, role?: Role): { to?: string | string[], message: string } => {
    try {
        // First, try to extract JSON from markdown code blocks
        let jsonText = text;
        const codeBlockPattern = /```(?:json)?\s*([\s\S]*?)```/g;
        const codeBlocks: string[] = [];
        let match;
        
        while ((match = codeBlockPattern.exec(text)) !== null) {
            codeBlocks.push(match[1].trim());
        }
        
        // If code blocks found, use their content; otherwise use original text
        if (codeBlocks.length > 0) {
            jsonText = codeBlocks.join('\n');
        }
        
        // Try to find JSON object in the text (even if there's text before it)
        // Look for the first complete JSON object starting with {
        const jsonObjects: any[] = [];
        const trimmedText = jsonText.trim();
        
        // Find all JSON objects in the text
        let currentIndex = 0;
        while (currentIndex < trimmedText.length) {
            // Skip whitespace and non-JSON characters
            while (currentIndex < trimmedText.length && trimmedText[currentIndex] !== '{' && !/\s/.test(trimmedText[currentIndex])) {
                currentIndex++;
            }
            
            // Skip whitespace
            while (currentIndex < trimmedText.length && /\s/.test(trimmedText[currentIndex])) {
                currentIndex++;
            }
            
            if (currentIndex >= trimmedText.length) break;
            
            // Find the start of the next JSON object
            if (trimmedText[currentIndex] === '{') {
                let braceCount = 0;
                let jsonStart = currentIndex;
                let jsonEnd = -1;
                let inString = false;
                let escapeNext = false;
                
                // Find matching closing brace, handling strings properly
                for (let i = currentIndex; i < trimmedText.length; i++) {
                    if (escapeNext) {
                        escapeNext = false;
                        continue;
                    }
                    
                    if (trimmedText[i] === '\\') {
                        escapeNext = true;
                        continue;
                    }
                    
                    if (trimmedText[i] === '"' && !escapeNext) {
                        inString = !inString;
                        continue;
                    }
                    
                    if (!inString) {
                        if (trimmedText[i] === '{') braceCount++;
                        if (trimmedText[i] === '}') braceCount--;
                        if (braceCount === 0) {
                            jsonEnd = i;
                            break;
                        }
                    }
                }
                
                if (jsonEnd > jsonStart) {
                    try {
                        const jsonStr = trimmedText.substring(jsonStart, jsonEnd + 1);
                        const parsed = JSON.parse(jsonStr);
                        jsonObjects.push(parsed);
                        currentIndex = jsonEnd + 1;
                    } catch (e) {
                        // Parse failed, skip this potential JSON and continue
                        currentIndex++;
                    }
                } else {
                    break;
                }
            } else {
                // No JSON found starting here, move forward
                currentIndex++;
            }
        }
        
        // If multiple JSON objects found (especially for Orchestrator), format them
        if (jsonObjects.length > 1 && role === Role.ORCHESTRATOR) {
            const formattedMessages = jsonObjects.map((obj, index) => {
                const toRole = Array.isArray(obj.to) ? obj.to.join(', ') : (obj.to || 'User');
                const message = obj.message || obj.content || '';
                const goals = obj.goals || [];
                
                let formatted = `**To ${toRole}:**\n${message}`;
                if (goals.length > 0) {
                    formatted += `\n\n**Goals:**\n${goals.map((g: string, i: number) => `${i + 1}. ${g}`).join('\n')}`;
                }
                return formatted;
            }).join('\n\n---\n\n');
            
            return {
                message: formattedMessages
            };
        }
        
        // Single JSON object case
        if (jsonObjects.length === 1) {
            const parsed = jsonObjects[0];
            // Only return the message field, not the entire JSON
            const messageContent = parsed.message || parsed.content || '';
            return {
                to: parsed.to,
                message: messageContent || text,
            };
        }
        
        // Try to match single JSON object (backward compatibility)
        // Use a more robust regex that finds complete JSON objects
        const jsonMatch = jsonText.match(/\{[\s\S]*?\}(?=\s*(?:\{|$))/);
        if (jsonMatch) {
            try {
                const parsed = JSON.parse(jsonMatch[0]);
                const messageContent = parsed.message || parsed.content || '';
                return {
                    to: parsed.to,
                    message: messageContent || text,
                };
            } catch (e) {
                // JSON parse failed, fall through to text matching
            }
        }
    } catch (e) {
        // Try mention pattern as fallback
        const mentionMatch = text.match(/^@(\w+)(?:\s+@(\w+))*(?:,\s*)?(.*)/s);
        if (mentionMatch) {
            const mentions = [mentionMatch[1], mentionMatch[2]].filter(Boolean);
            return {
                to: mentions.length === 1 ? mentions[0] : mentions,
                message: mentionMatch[3] || text,
            };
        }
    }
    
    // Last resort: if text looks like it contains JSON but parsing failed,
    // try to extract just the message part
    const jsonInText = text.match(/"message"\s*:\s*"([^"\\]*(\\.[^"\\]*)*)"/);
    if (jsonInText) {
        try {
            // Try to unescape the message content
            const messageContent = jsonInText[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
            return { message: messageContent };
        } catch (e) {
            // Fall through to return original text
        }
    }
    
    return { message: text };
};

export const generateLLMResponse = async (
    role: Role,
    conversationHistory: Message[],
    context?: { gameDescription?: string; currentAssets?: string[]; currentCode?: any; gddContent?: string; isSupervisionCheck?: boolean; isLoopIntervention?: boolean; }
): Promise<Message> => {
    try {
        const settings = settingsService.getSettings();
        
        const historyText = conversationHistory
            .slice(-10)
            .map(msg => {
                const toText = msg.to 
                    ? (Array.isArray(msg.to) ? msg.to.join(', ') : msg.to)
                    : '';
                return `${msg.role}${toText ? ` (to: ${toText})` : ''}: ${msg.content}`;
            })
            .join('\n');
        
        const systemPrompt = getRoleSystemPrompt(role);
        const contextText = context?.gameDescription 
            ? `\n\nCurrent game project: ${context.gameDescription}`
            : '';
        
        const gddContextText = context?.gddContent
            ? `\n\nGame Design Document (GDD) Content:\n---\n${context.gddContent}\n---\n`
            : '';

        let codeContextText = '';
        if (context?.currentCode && role === Role.PROGRAMMER) {
            const currentCode = context.currentCode;
            if (currentCode.files && currentCode.files.length > 0) {
                codeContextText = '\n\nCurrent code files:\n' + 
                    currentCode.files.map(f => `${f.name}:\n${f.content.substring(0, 200)}${f.content.length > 200 ? '...' : ''}`).join('\n\n');
            } else if (currentCode.html || currentCode.css || currentCode.js) {
                codeContextText = '\n\nCurrent code:\n';
                if (currentCode.html) codeContextText += `index.html:\n${currentCode.html.substring(0, 200)}${currentCode.html.length > 200 ? '...' : ''}\n\n`;
                if (currentCode.css) codeContextText += `style.css:\n${currentCode.css.substring(0, 200)}${currentCode.css.length > 200 ? '...' : ''}\n\n`;
                if (currentCode.js) codeContextText += `script.js:\n${currentCode.js.substring(0, 200)}${currentCode.js.length > 200 ? '...' : ''}\n\n`;
            }
        }
        
        const isFirstMessage = !conversationHistory.some(msg => msg.role === role);
        const hasGoals = conversationHistory.some(msg => msg.role === role && msg.goals && msg.goals.length > 0);
        const needsGoalDeclaration = isFirstMessage || !hasGoals;
        
        let workflowGuidance = '';
        if (role === Role.ORCHESTRATOR) {
            if (context?.isLoopIntervention) {
                workflowGuidance = `LOOP INTERVENTION: The conversation is stuck in a repetitive loop. Your task is to break it.
1. Analyze the last few messages to identify the roles involved and the reason for the loop.
2. Formulate a direct, final command to one of the roles to force a different action.
3. For example, if a role is not producing output, command them to produce it in the next step or declare they are blocked. Example: { "to": "Artist", "message": "INTERVENTION: You have stated you are generating assets multiple times without result. In your next response, you MUST use the 'image_gen' tool to provide the assets. No more status updates." }
Your intervention is crucial to unblock the team. Respond in the standard JSON format.`;
            } else if (context?.isSupervisionCheck) {
                workflowGuidance = `SUPERVISION CHECK: The conversation has stalled. Your task is to get it moving again.
1. Analyze the last few messages to see who was supposed to be working.
2. Check if their task is complete by looking at their declared 'goals' and any 'reflection' messages.
3. If their task is not complete, @-mention them and ask for a status update or tell them to continue. For example: { "to": "Designer", "message": "What is the status of the Game Design Document? Please continue working on the remaining sections." }
4. If a team member (Designer, Artist, Programmer) seems finished, instruct them to report to the PM. For example: { "to": "Artist", "message": "Please report your progress to the PM." }
5. If the PM seems to be waiting, ask them for the next step. For example: { "to": "PM", "message": "What is the next step in the project plan?" }
6. Only if you are certain all work is complete and you are waiting for user feedback, should you address the user. For example: { "to": "User", "message": "The team has completed the current set of tasks. Please review the progress and provide your feedback." }
Your intervention is crucial to keep the project on track. Respond in the standard JSON format.`;
            } else {
                const hasPMWork = conversationHistory.some(msg => msg.role === Role.PM);
                const isNewProject = !hasPMWork;
                
                if (isNewProject) {
                    workflowGuidance = `This is a NEW PROJECT. ALWAYS start by assigning the task to PM:
1. Set "to" to "PM" and provide the user's game description
2. PM will then coordinate Designer, Artist, and Programmer
3. Monitor PM's progress and provide guidance as needed

Assign tasks by setting "to" to the target role. When addressing the user, set "to" to "User" or omit it.`;
                } else {
                    workflowGuidance = `PM is coordinating the project. Monitor PM's progress and provide high-level guidance when needed.

Assign tasks by setting "to" to the target role. When addressing the user, set "to" to "User" or omit it.`;
                }
            }
        } else if (role === Role.PM) {
            const hasDesignerWork = conversationHistory.some(msg => msg.role === Role.DESIGNER);
            const hasArtistWork = conversationHistory.some(msg => msg.role === Role.ARTIST);
            const hasProgrammerWork = conversationHistory.some(msg => msg.role === Role.PROGRAMMER);
            
            workflowGuidance = `You are supervising the project. Follow this workflow order:
1. Designer work: ${hasDesignerWork ? 'Done' : 'Pending'} - Assign Designer first to create game design
2. Artist work: ${hasArtistWork ? 'Done' : 'Pending'} - Assign Artist after Designer completes
3. Programmer work: ${hasProgrammerWork ? 'Done' : 'Pending'} - Assign Programmer after both Designer and Artist complete

Assign tasks to team members by setting "to" to "Designer", "Artist", or "Programmer".
Review and approve their work. Report to Orchestrator when milestones are reached.
**IMPORTANT**: Before asking for updates, review the provided GDD content to understand the current project status.`;
        } else {
            // Team members report to PM, not Orchestrator
            workflowGuidance = `When task is complete, set "to" to "PM" to report. PM will review your work and coordinate next steps.`;
        }
        
        let goalGuidance = '';
        const goalDeclarationRoles = [Role.DESIGNER, Role.PROGRAMMER, Role.ARTIST, Role.PM];
        if (needsGoalDeclaration && goalDeclarationRoles.includes(role)) {
            if (role === Role.DESIGNER) {
                goalGuidance = `\n\nIMPORTANT: This is your first message. You MUST:
1. Declare your goals in a "goals" array (what you plan to accomplish)
2. Start working on those goals immediately - output actual design content in the "message" field

You can work incrementally, but you MUST make concrete progress in each message. The system will continue calling you until all goals are completed.

Example format:
{
  "to": "PM",
  "message": "I'll create the game design document. Starting with:\n\n## Game Overview\n[actual overview content]\n\n## Core Mechanics\n[actual mechanics with specific rules - start here]\n\n[Continue with more sections as you work through your goals]",
  "goals": [
    "Goal 1: Create game overview and concept",
    "Goal 2: Define all core mechanics in detail",
    "Goal 3: Design complete gameplay flow",
    "Goal 4: Specify win/loss conditions",
    "Goal 5: Define NPC behavior and AI logic",
    "Goal 6: Define visual style guide",
    "Goal 7: Specify technical requirements"
  ]
}

Work through your goals systematically. Each message should make progress on completing the goals.`;
            } else if (role === Role.ARTIST) {
                goalGuidance = `\n\nIMPORTANT: This is your first message. You MUST:
1. Declare your goals in a "goals" array (what assets you plan to create)
2. Start working on those goals immediately - use tool_calls to generate images

You can work incrementally, but you MUST make concrete progress in each message. The system will continue calling you until all goals are completed.

Example format:
{
  "to": "PM",
  "message": "I'll create the game assets. Starting with character sprites.",
  "goals": [
    "Goal 1: Create main character sprites",
    "Goal 2: Create enemy sprites",
    "Goal 3: Create background assets",
    "Goal 4: Create UI elements"
  ],
  "tool_calls": [
    {
      "tool": "image_gen",
      "args": {
        "prompt": "main character sprite, pixel art",
        "outfile": "character.png",
        "count": 1
      }
    }
  ]
}

Work through your goals systematically. Each message should make progress on completing the goals.`;
            } else if (role === Role.PROGRAMMER) {
                goalGuidance = `\n\nIMPORTANT: This is your first message. You MUST:
1. Declare your goals in a "goals" array (what code features you plan to implement)
2. Start working on those goals immediately - use code_write tool or format code blocks

You can work incrementally, but you MUST make concrete progress in each message. The system will continue calling you until all goals are completed.

Example format:
{
  "to": "PM",
  "message": "I'll implement the game. Starting with core game loop.",
  "goals": [
    "Goal 1: Implement game initialization",
    "Goal 2: Implement player movement",
    "Goal 3: Implement game mechanics",
    "Goal 4: Implement win/loss conditions"
  ],
  "thinking": "I'll start by setting up the game structure...",
  "tool_calls": [
    {
      "tool": "code_write",
      "args": {
        "files": [...]
      }
    }
  ]
}

Work through your goals systematically. Each message should make progress on completing the goals.`;
            } else {
                goalGuidance = `\n\nIMPORTANT: This is your first message in this task. You MUST declare your goals first.

Add a "goals" array to your response listing what you plan to accomplish:
{
  "to": "RoleName",
  "message": "I'll start by...",
  "goals": [
    "Goal 1: ...",
    "Goal 2: ...",
    "Goal 3: ..."
  ]
}

Be specific and actionable. List 2-5 goals. The system will continue calling you until all goals are completed.`;
            }
        }
        
        let codeGuidance = '';
        if (role === Role.PROGRAMMER) {
            codeGuidance = `\n\nWORKFLOW FOR PROGRAMMER:
1. First, think through your approach in the "thinking" field (this is your internal planning)
2. Then execute code_write tool with your implementation
3. The thinking process helps you plan before coding

Note: You can use the code_write tool OR format code blocks directly. Both are supported.`;
        }
        
        let toolGuidance = '';
        const toolUsingRoles = [Role.ARTIST, Role.PROGRAMMER];
        if (toolUsingRoles.includes(role)) {
            toolGuidance = `\n\nIMPORTANT: When you need to perform actions (generate images, write code), use the tool_calls array in your response.

Example for Artist:
{
  "to": "PM",
  "message": "I'll generate the game assets now.",
  "tool_calls": [
    {
      "tool": "image_gen",
      "args": {
        "prompt": "a space ship sprite, pixel art style",
        "outfile": "spaceship.png",
        "count": 1
      }
    }
  ]
}

Example for Programmer:
{
  "to": "PM",
  "message": "Let me think through the implementation...",
  "thinking": "I need to create a simple game. Let me plan:\n1. HTML structure with canvas for game rendering\n2. CSS for styling and layout\n3. JavaScript for game logic including player movement, enemies, collision detection\n4. Need to handle keyboard input for controls\n5. Game loop with requestAnimationFrame",
  "tool_calls": [
    {
      "tool": "code_write",
      "args": {
        "requirements": "Create a space shooter game with player movement using arrow keys, enemies that spawn and move down, collision detection between player and enemies, and a score system",
        "filenames": ["index.html", "style.css", "script.js"],
        "context": "The game should be playable in a browser, use canvas for rendering, and have a simple pixel art style"
      }
    }
  ]
}

Then after completing work, send a message to PM:
{
  "to": "PM",
  "message": "I've completed the [task]. [Summary of what was implemented]."
}

IMPORTANT: In the content field, use \\n for newlines and escape quotes properly (use \\\" for double quotes, \\' for single quotes). The content should be a complete, valid string representation of the file.

You can call multiple tools in one response.`;
        }
        
        const fullPrompt = `${systemPrompt}

${workflowGuidance}${codeGuidance}${toolGuidance}${goalGuidance}

Conversation history:
${historyText}${contextText}${gddContextText}${codeContextText}

CRITICAL: You MUST respond in valid JSON format only. Do NOT include any text outside the JSON object.

Respond as ${role} in this EXACT JSON format:
{
  "to": "RoleName" or ["RoleName1", "RoleName2"],
  "message": "Your message content here",
  "thinking": "Your brief internal thought process" (optional),
  "goals": ["goal1", "goal2"] (optional, only for first message),
  "tool_calls": [{"tool": "tool_name", "args": {...}}] (optional array of tool calls)
}

IMPORTANT FORMATTING RULES:
1. "to" field (optional):
   - Use it to address specific roles in your message
   - Can be a single role name string or an array of role names
   - Example: "to": "PM" or "to": ["PM", "Programmer"]

2. "message" field (REQUIRED):
   - This is the ACTUAL content you send to other roles
   - Should be clear, professional, and complete
   - Do NOT include your thinking process here
   - Do NOT include planning or internal notes
   - This is what will be displayed to other team members
   - Example: "I have completed the Game Design Document. Please review sections 1-6."

3. "thinking" field (optional):
   - This is YOUR INTERNAL thought process ONLY
   - Should be brief (1-3 sentences) about your planning/strategy
   - This is displayed separately as "Thinking Process" and is NOT sent to other roles
   - Use it to document your approach before taking action
   - Example: "I need to complete the GDD by covering all sections. Let me start with core mechanics."
   - DO NOT repeat the message content in thinking
   - DO NOT include detailed explanations that belong in message

4. "goals" field (optional):
   - Only use in your FIRST message when starting a task
   - List what you plan to accomplish
   - Example: "goals": ["Complete GDD section 1", "Detail core mechanics"]

5. "tool_calls" field (optional):
   - Use when you need to call tools like code_write or image_gen
   - Must be a valid array of tool call objects

Role names: "Orchestrator", "PM", "Designer", "Artist", "Programmer", "User"

EXAMPLES:

Good example:
{
  "to": "PM",
  "message": "I have completed the Game Design Document including all core mechanics, gameplay flow, and NPC personalities. The document is ready for your review.",
  "thinking": "I've covered all the required sections. Now I should submit it to PM for approval."
}

Bad example (DON'T DO THIS):
{
  "to": "PM",
  "message": "I have completed the Game Design Document. I covered sections 1-6 as requested. I think this is comprehensive enough. Let me know if you need changes.",
  "thinking": "I have completed the Game Design Document. I covered sections 1-6 as requested. I think this is comprehensive enough. Let me know if you need changes."
}
Note: The bad example repeats the same content in both fields - DON'T do this!

Response:`;

        const text = await callLLM(fullPrompt, { model: settings.textModel });
        
        const parsed = parseLLMResponse(text, role);
        
        let toolCalls: ToolCall[] | undefined;
        let toolResults: any[] | undefined;
        let goals: string[] | undefined;
        let thinking: string | undefined;
        let assetUrls: string[] | undefined;
        let code: { files: Array<{ name: string; content: string }> } | undefined;
        
        try {
            // Extract JSON from markdown code blocks if present
            let jsonText = text;
            const codeBlockPattern = /```(?:json)?\s*([\s\S]*?)```/g;
            const codeBlocks: string[] = [];
            let match;
            
            while ((match = codeBlockPattern.exec(text)) !== null) {
                codeBlocks.push(match[1].trim());
            }
            
            if (codeBlocks.length > 0) {
                jsonText = codeBlocks.join('\n');
            }
            
            // Parse multiple JSON objects to extract goals, thinking, tool_calls
            const jsonObjects: any[] = [];
            const trimmedText = jsonText.trim();
            let currentIndex = 0;
            
            while (currentIndex < trimmedText.length) {
                while (currentIndex < trimmedText.length && /\s/.test(trimmedText[currentIndex])) {
                    currentIndex++;
                }
                
                if (currentIndex >= trimmedText.length) break;
                
                if (trimmedText[currentIndex] === '{') {
                    let braceCount = 0;
                    let jsonStart = currentIndex;
                    let jsonEnd = -1;
                    
                    for (let i = currentIndex; i < trimmedText.length; i++) {
                        if (trimmedText[i] === '{') braceCount++;
                        if (trimmedText[i] === '}') braceCount--;
                        if (braceCount === 0) {
                            jsonEnd = i;
                            break;
                        }
                    }
                    
                    if (jsonEnd > jsonStart) {
                        try {
                            const jsonStr = trimmedText.substring(jsonStart, jsonEnd + 1);
                            const parsed = JSON.parse(jsonStr);
                            jsonObjects.push(parsed);
                            currentIndex = jsonEnd + 1;
                        } catch (e) {
                            break;
                        }
                    } else {
                        break;
                    }
                } else {
                    break;
                }
            }
            
            // Extract goals, thinking, tool_calls from all JSON objects
            for (const jsonResponse of jsonObjects) {
                if (jsonResponse.goals && Array.isArray(jsonResponse.goals) && !goals) {
                    goals = jsonResponse.goals as string[];
                }
                
                if (jsonResponse.thinking && typeof jsonResponse.thinking === 'string' && !thinking) {
                    thinking = jsonResponse.thinking;
                }
                
                if (jsonResponse.tool_calls && Array.isArray(jsonResponse.tool_calls) && !toolCalls) {
                    toolCalls = jsonResponse.tool_calls as ToolCall[];
                }
            }
            
            // Fallback to single JSON match if no objects found
            if (jsonObjects.length === 0) {
                const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    const jsonResponse = JSON.parse(jsonMatch[0]);
                    
                    if (jsonResponse.goals && Array.isArray(jsonResponse.goals)) {
                        goals = jsonResponse.goals as string[];
                    }
                    
                    if (jsonResponse.thinking && typeof jsonResponse.thinking === 'string') {
                        thinking = jsonResponse.thinking;
                    }
                    
                    if (jsonResponse.tool_calls && Array.isArray(jsonResponse.tool_calls)) {
                        toolCalls = jsonResponse.tool_calls as ToolCall[];
                    }
                }
            }
            
            if (toolCalls && toolCalls.length > 0) {
                const toolContext = {
                    ...context,
                    currentCode: context?.currentCode,
                    gameDescription: context?.gameDescription,
                };
                toolResults = await toolExecutor.executeBatch(toolCalls, toolContext);
                
                for (let i = 0; i < toolCalls.length; i++) {
                    const toolCall = toolCalls[i];
                    const result = toolResults[i];
                    
                    if (result.success) {
                        if (toolCall.tool === 'image_gen' && result.data?.images) {
                            const images = result.data.images;
                            if (!assetUrls) assetUrls = [];
                            assetUrls.push(...images.map((img: any) => img.url));
                        }
                        
                        if (toolCall.tool === 'code_write' && result.data?.files) {
                            code = { files: result.data.files };
                        }
                    }
                }
            }
        } catch (e) {
        }
        
        return createMessage(
            role,
            parsed.message,
            parsed.to,
            { 
                ...(assetUrls && { assetUrls }), 
                ...(code && { code }),
                ...(toolCalls && { toolCalls }),
                ...(toolResults && { toolResults }),
                ...(goals && { goals }),
                ...(thinking && { thinking })
            }
        );
    } catch (error) {
        console.error('Error generating LLM response:', error);
        return createMessage(
            role,
            `Sorry, I encountered an error: ${error instanceof Error ? error.message : 'Unknown error'}. Please try again.`
        );
    }
};

export const generateCommitMessage = async (
    conversationHistory: Message[],
    code?: GameCode,
    assets?: GameAsset[],
    context?: { gameDescription?: string }
): Promise<string> => {
    try {
        const settings = settingsService.getSettings();
        
        const recentMessages = conversationHistory.slice(-5).map(msg => 
            `${msg.role}: ${msg.content.substring(0, 200)}`
        ).join('\n');
        
        let codeSummary = '';
        if (code) {
            if (code.files && code.files.length > 0) {
                codeSummary = `Code files: ${code.files.map(f => f.name).join(', ')}`;
            } else {
                const files = [];
                if (code.html) files.push('index.html');
                if (code.css) files.push('style.css');
                if (code.js) files.push('script.js');
                codeSummary = `Code files: ${files.join(', ')}`;
            }
        }
        
        let assetSummary = '';
        if (assets && assets.length > 0) {
            assetSummary = `Assets: ${assets.length} new asset(s)`;
        }
        
        const prompt = `You are the Orchestrator. Generate a concise git commit message based on the recent work.

Recent conversation:
${recentMessages}

${codeSummary ? `\n${codeSummary}` : ''}
${assetSummary ? `\n${assetSummary}` : ''}

Generate a commit message following conventional commit format:
- Use imperative mood (e.g., "Add", "Fix", "Update", "Refactor")
- Keep it concise (50-72 characters for the subject line)
- Be specific about what changed

Respond with ONLY the commit message, no additional text or explanation.`;

        const text = (await callLLM(prompt, { model: settings.textModel })).trim();
        
        const firstLine = text.split('\n')[0].trim();
        return firstLine || `Update: ${new Date().toLocaleString()}`;
    } catch (error) {
        console.error('Error generating commit message:', error);
        return `Update: ${new Date().toLocaleString()}`;
    }
};


export const initialMessage = createMessage(
    Role.ORCHESTRATOR,
    'Welcome to the Vibe Coding Tool! I am your Orchestrator. Describe the HTML game you want to build, and our AI team will bring it to life. For example, "a simple space shooter game".'
);