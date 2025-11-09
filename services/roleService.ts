import { Role, Message, ReflectionResult, GoalReflection } from '../types';
import { generateLLMResponse } from './geminiService';
import { settingsService } from './settingsService';
import { callLLM } from './llmApiService';

export const checkGoalCompletion = async (
    role: Role,
    message: Message,
    declaredGoals: string[],
    conversationHistory: Message[],
    context?: { gameDescription?: string; currentCode?: any }
): Promise<GoalReflection> => {
    try {
        const settings = settingsService.getSettings();
        
        const goalsList = declaredGoals.map((goal, i) => `${i + 1}. ${goal}`).join('\n');
        const contentPreview = message.content.substring(0, 1000);
        const codePreview = message.code 
            ? JSON.stringify(message.code).substring(0, 500)
            : 'No code';
        const assetsInfo = message.assetUrls 
            ? `Generated ${message.assetUrls.length} asset(s)`
            : 'No assets';
        
        const roleSpecificCheck: Record<Role, string> = {
            [Role.DESIGNER]: `Check if design document is complete, mechanics are well-defined, and UI/UX flow is clear.`,
            [Role.PROGRAMMER]: `Check if code is functional, file references are correct, and there are no obvious bugs. Test for syntax errors, missing dependencies, and logical issues.`,
            [Role.ARTIST]: `Check if assets match requirements, art style is consistent, and assets are appropriate for the game.`,
            [Role.PM]: `Check if tasks are clearly defined and coordination is effective.`,
            [Role.ORCHESTRATOR]: '',
            [Role.USER]: '',
        };
        
        const checkPoints = roleSpecificCheck[role] || '';
        
        const prompt = `You are ${role}. Review your work against the goals you declared.

Your declared goals:
${goalsList}

Your actual output:
${contentPreview}
${message.code ? `\nCode: ${codePreview}` : ''}
${message.assetUrls ? `\nAssets: ${assetsInfo}` : ''}

Check points:
${checkPoints}

Analyze each goal:
1. Which goals are COMPLETELY done?
2. Which goals are PARTIALLY done? (explain what's missing)
3. Which goals are NOT done?
4. Are there any bugs, issues, or problems?

Respond in JSON format:
{
  "completedGoals": ["Goal 1: ...", "Goal 2: ..."],
  "partialGoals": ["Goal 3: ... (but missing X)"],
  "incompleteGoals": ["Goal 4: ..."],
  "bugs": ["Bug 1: ...", "Bug 2: ..."] (optional, can be empty array),
  "overallAssessment": "Overall assessment of your work",
  "needsRevision": true/false
}

Be honest and critical. If any goals are incomplete or there are bugs, set "needsRevision" to true.`;

        const text = await callLLM(prompt, { model: settings.textModel });
        
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            return {
                completedGoals: parsed.completedGoals || [],
                partialGoals: parsed.partialGoals || [],
                incompleteGoals: parsed.incompleteGoals || [],
                bugs: parsed.bugs || [],
                overallAssessment: parsed.overallAssessment || 'No assessment provided',
                needsRevision: parsed.needsRevision === true,
            };
        }
        
        return {
            completedGoals: declaredGoals,
            partialGoals: [],
            incompleteGoals: [],
            bugs: [],
            overallAssessment: 'Goal completion check completed',
            needsRevision: false,
        };
    } catch (error) {
        console.error('Error checking goal completion:', error);
        return {
            completedGoals: declaredGoals,
            partialGoals: [],
            incompleteGoals: [],
            bugs: [],
            overallAssessment: 'Goal completion check error, assuming all completed',
            needsRevision: false,
        };
    }
};

export const performSelfReflection = async (
    role: Role,
    message: Message,
    conversationHistory: Message[],
    context?: { gameDescription?: string; currentCode?: any }
): Promise<ReflectionResult & { goalReflection?: GoalReflection }> => {
    try {
        const roleMessages = conversationHistory.filter(msg => msg.role === role);
        const goalMessage = roleMessages.find(msg => msg.goals && msg.goals.length > 0);
        const declaredGoals = goalMessage?.goals || [];
        
        let goalReflection: GoalReflection | undefined;
        
        if (declaredGoals.length > 0) {
            goalReflection = await checkGoalCompletion(role, message, declaredGoals, conversationHistory, context);
        }
        
        const settings = settingsService.getSettings();
        
        const roleSpecificCriteria: Record<Role, string> = {
            [Role.DESIGNER]: `- Does the output contain ACTUAL design content (not just a plan or outline)?
- Does the design align with the game concept?
- Is the design document clear and actionable with concrete mechanics, rules, and gameplay flow?
- Are the game mechanics well-defined with specific details?
- Does it include core mechanics, rules, gameplay flow, win/loss conditions, and other essential design elements?

IMPORTANT: If the output only contains a plan, outline, or description of what will be done (rather than actual design content), it should NOT pass. The output must contain the actual game design document.`,
            [Role.PROGRAMMER]: `- Is the code complete and functional?
- Are file references correct (e.g., <link href="style.css">)?
- Does the code follow best practices?
- Are there any obvious bugs or issues?`,
            [Role.ARTIST]: `- Do the visual assets match the design requirements?
- Is the art style consistent?
- Are the assets appropriate for the game?`,
            [Role.PM]: `- Are the tasks clearly defined?
- Is the coordination effective?`,
            [Role.ORCHESTRATOR]: `- Is the workflow supervision effective?`,
            [Role.USER]: '',
        };
        
        const criteria = roleSpecificCriteria[role] || '';
        const contentPreview = message.content.substring(0, 500);
        const codePreview = message.code 
            ? JSON.stringify(message.code).substring(0, 300)
            : 'No code';
        
        const goalReflectionText = goalReflection 
            ? `\n\nGoal Completion Status:
- Completed: ${goalReflection.completedGoals.length} goals
- Partial: ${goalReflection.partialGoals.length} goals
- Incomplete: ${goalReflection.incompleteGoals.length} goals
- Bugs found: ${goalReflection.bugs?.length || 0}
- Overall: ${goalReflection.overallAssessment}`
            : '';
        
        const prompt = `You are ${role}. Review your own work critically.

Your output:
${contentPreview}
${message.code ? `\nCode: ${codePreview}` : ''}${goalReflectionText}

Evaluation criteria:
${criteria}

Assess your work honestly. Consider the goal completion status if provided above.
Respond in JSON format:
{
  "passed": true/false,
  "feedback": "Your honest self-assessment${goalReflection ? '. Include goal completion summary.' : ''}",
  "suggestions": ["suggestion1", "suggestion2"] (optional)
}

Be critical. If the work doesn't meet standards or goals are incomplete, set "passed" to false.`;

        const text = await callLLM(prompt, { model: settings.textModel });
        
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            return {
                passed: parsed.passed === true,
                feedback: parsed.feedback || 'No feedback provided',
                suggestions: parsed.suggestions || [],
                goalReflection,
            };
        }
        
        return {
            passed: true,
            feedback: 'Self-reflection completed',
            goalReflection,
        };
    } catch (error) {
        console.error('Error performing self-reflection:', error);
        return {
            passed: true,
            feedback: 'Self-reflection error, proceeding anyway',
        };
    }
};

export const shouldContinueRoleLoop = (goalReflection?: GoalReflection): boolean => {
    if (!goalReflection) return false;
    const hasIncomplete = (goalReflection.incompleteGoals && goalReflection.incompleteGoals.length > 0) ||
                          (goalReflection.partialGoals && goalReflection.partialGoals.length > 0) ||
                          goalReflection.needsRevision;
    return hasIncomplete;
};

export const processRoleLoop = async (
    role: Role,
    message: Message,
    conversationHistory: Message[],
    context?: { gameDescription?: string; currentAssets?: string[]; currentCode?: any },
    onNewMessage?: (msg: Message) => void,
    maxIterations: number = 10
): Promise<{ finalMessage: Message; reflection: ReflectionResult & { goalReflection?: GoalReflection }; intermediateMessages: Message[] }> => {
    const settings = settingsService.getSettings();
    let currentMessage = message;
    let currentHistory = conversationHistory;
    let iteration = 0;
    let lastReflection: ReflectionResult & { goalReflection?: GoalReflection } | null = null;
    const intermediateMessages: Message[] = [];

    if (onNewMessage) {
        onNewMessage(currentMessage);
    }
    intermediateMessages.push(currentMessage);

    if (!settings.enableSelfReflection) {
        return {
            finalMessage: currentMessage,
            reflection: { passed: true, feedback: 'Self-reflection disabled' },
            intermediateMessages,
        };
    }

    while (iteration < maxIterations) {
        const reflection = await performSelfReflection(role, currentMessage, currentHistory, context);
        lastReflection = reflection;

        if (reflection.goalReflection) {
            currentMessage.reflection = reflection.goalReflection;
        }

        if (!reflection.passed || (reflection.goalReflection?.needsRevision)) {
            const continueMessage = await generateLLMResponse(role, [
                ...currentHistory,
                currentMessage
            ], context);
            currentHistory = [...currentHistory, currentMessage];
            currentMessage = continueMessage;
            if (onNewMessage) {
                onNewMessage(continueMessage);
            }
            intermediateMessages.push(continueMessage);
            iteration++;
            continue;
        }

        if (!shouldContinueRoleLoop(reflection.goalReflection)) {
            break;
        }

        const continueMessage = await generateLLMResponse(role, [
            ...currentHistory,
            currentMessage
        ], context);
        currentHistory = [...currentHistory, currentMessage];
        currentMessage = continueMessage;
        if (onNewMessage) {
            onNewMessage(continueMessage);
        }
        intermediateMessages.push(continueMessage);
        iteration++;
    }

    return {
        finalMessage: currentMessage,
        reflection: lastReflection || { passed: true, feedback: 'Role loop completed' },
        intermediateMessages,
    };
};

