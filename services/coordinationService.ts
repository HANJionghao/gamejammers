import { Role, Message, PMConfirmation } from '../types';
import { settingsService } from './settingsService';
import { callLLM } from './llmApiService';

export const decideNextRole = async (conversationHistory: Message[]): Promise<Role> => {
    try {
        const lastMessage = conversationHistory[conversationHistory.length - 1];
        
        if (lastMessage?.role === Role.USER) {
            return Role.ORCHESTRATOR;
        }
        
        if (lastMessage?.to) {
            const toRoles = Array.isArray(lastMessage.to) ? lastMessage.to : [lastMessage.to];
            const roleMap: Record<string, Role> = {
                'orchestrator': Role.ORCHESTRATOR,
                'pm': Role.PM,
                'designer': Role.DESIGNER,
                'artist': Role.ARTIST,
                'programmer': Role.PROGRAMMER,
                'user': Role.USER,
            };
            
            for (const toRole of toRoles) {
                const role = roleMap[toRole.toLowerCase()];
                if (role && role !== Role.USER) {
                    return role;
                }
            }
        }
        
        const teamMemberRoles = [Role.DESIGNER, Role.ARTIST, Role.PROGRAMMER];
        if (lastMessage && teamMemberRoles.includes(lastMessage.role) && !lastMessage.to) {
            const hasPM = conversationHistory.some(msg => msg.role === Role.PM);
            return hasPM ? Role.PM : Role.ORCHESTRATOR;
        }
        
        if (lastMessage && lastMessage.role === Role.PM && !lastMessage.to) {
            return Role.ORCHESTRATOR;
        }
        
        const settings = settingsService.getSettings();
        
        const historyText = conversationHistory
            .slice(-5)
            .map(msg => {
                const toText = msg.to 
                    ? (Array.isArray(msg.to) ? msg.to.join(', ') : msg.to)
                    : '';
                return `${msg.role}${toText ? ` (to: ${toText})` : ''}: ${msg.content}`;
            })
            .join('\n');
        
        const prompt = `Decide which role should respond next.

Roles:
- Orchestrator: Interfaces with users, supervises overall workflow, assigns tasks to PM
- PM: Coordinates tasks, supervises team members (Designer, Artist, Programmer), reports to Orchestrator
- Designer: Creates game concepts, reports to PM
- Artist: Generates visual assets, reports to PM
- Programmer: Writes code, reports to PM
- User: The process should wait for user input if all tasks are complete, a question is asked to the user, or there's no clear next action for the AI team.

Rules:
- If the last message is a question to the "User" or all work seems complete, respond with "User".
- For new projects: Orchestrator → PM → Designer/Artist/Programmer
- Team members (Designer, Artist, Programmer) report to PM when tasks complete
- PM reports to Orchestrator when milestones are reached
- Orchestrator monitors PM's coordination

Conversation:
${historyText}

Which role responds next? Respond with role name only:`;

        const roleName = (await callLLM(prompt, { model: settings.textModel })).trim();
        
        const roleMap: Record<string, Role> = {
            'orchestrator': Role.ORCHESTRATOR,
            'pm': Role.PM,
            'designer': Role.DESIGNER,
            'artist': Role.ARTIST,
            'programmer': Role.PROGRAMMER,
            'user': Role.USER,
        };
        
        const nextRole = roleMap[roleName.toLowerCase()];
        return nextRole || Role.ORCHESTRATOR;
    } catch (error) {
        console.error('Error deciding next role:', error);
        return Role.ORCHESTRATOR;
    }
};

export const performPMConfirmation = async (
    role: Role,
    message: Message,
    conversationHistory: Message[],
    context?: { gameDescription?: string; currentCode?: any }
): Promise<PMConfirmation> => {
    try {
        const settings = settingsService.getSettings();
        
        const pmMessages = conversationHistory.filter(msg => msg.role === Role.PM);
        const stageGoals = pmMessages.length > 0 
            ? pmMessages[pmMessages.length - 1].content.substring(0, 500)
            : 'No specific stage goals defined';
        
        const contentPreview = message.content.substring(0, 500);
        const codePreview = message.code 
            ? JSON.stringify(message.code).substring(0, 300)
            : 'No code';
        
        const roleSpecificCheck: Record<Role, string> = {
            [Role.DESIGNER]: `- Does the design meet the stage goals?
- Is it ready for Programmer and Artist to implement?`,
            [Role.PROGRAMMER]: `- Does the code implement the design correctly?
- Is it functional and complete?`,
            [Role.ARTIST]: `- Do the assets match the design requirements?
- Are they ready to be used in the game?`,
            [Role.PM]: '',
            [Role.ORCHESTRATOR]: '',
            [Role.USER]: '',
        };
        
        const checkPoints = roleSpecificCheck[role] || '';
        
        const prompt = `You are the PM. Review ${role}'s work and confirm if it meets the stage goals.

Stage goals:
${stageGoals}

${role}'s output:
${contentPreview}
${message.code ? `\nCode: ${codePreview}` : ''}

Check points:
${checkPoints}

Respond in JSON format:
{
  "approved": true/false,
  "feedback": "Your assessment",
  "requiresRevision": true/false
}

If the work doesn't meet the goals, set "approved" to false and "requiresRevision" to true.`;

        const text = await callLLM(prompt, { model: settings.textModel });
        
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            return {
                approved: parsed.approved === true,
                feedback: parsed.feedback || 'No feedback provided',
                requiresRevision: parsed.requiresRevision === true,
            };
        }
        
        return {
            approved: true,
            feedback: 'PM confirmation completed',
            requiresRevision: false,
        };
    } catch (error) {
        console.error('Error performing PM confirmation:', error);
        return {
            approved: true,
            feedback: 'PM confirmation error, proceeding anyway',
            requiresRevision: false,
        };
    }
};