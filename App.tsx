import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sidebar } from './components/Sidebar';
import { ChatWindow } from './components/ChatWindow';
import { RightPanel } from './components/RightPanel';
import { Settings } from './components/Settings';
import { NewProjectDialog } from './components/NewProjectDialog';
import { OpenProjectDialog } from './components/OpenProjectDialog';
import { CommitTag } from './components/CommitTag';
import { Message, Role, GameCode, GameAsset, Project, VersionSnapshot, GameDesignDocument, AppSettings } from './types';
import { initialMessage, generateLLMResponse } from './services/geminiService';
import { decideNextRole } from './services/coordinationService';
import { projectService } from './services/projectService';
import { versionService } from './services/versionService';
import { gddService } from './services/gddService';
import { settingsService } from './services/settingsService';
import { INITIAL_GAME_CODE } from './constants';

const App: React.FC = () => {
    const [messages, setMessages] = useState<Message[]>([initialMessage]);
    const [gameCode, setGameCode] = useState<GameCode>(INITIAL_GAME_CODE);
    const [gameAssets, setGameAssets] = useState<GameAsset[]>([]);
    const [gdd, setGdd] = useState<GameDesignDocument | null>(null);
    const [currentProject, setCurrentProject] = useState<Project | null>(null);
    const [projectPath, setProjectPath] = useState<string | null>(null);
    const [versions, setVersions] = useState<VersionSnapshot[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isGddLoading, setIsGddLoading] = useState(false);
    const [settings, setSettings] = useState<AppSettings>(settingsService.getSettings());

    // Dialog states
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isNewProjectDialogOpen, setIsNewProjectDialogOpen] = useState(false);
    const [isOpenProjectDialogOpen, setIsOpenProjectDialogOpen] = useState(false);

    const conversationHistoryRef = useRef<Message[]>([initialMessage]);
    const isInterruptedRef = useRef(false);
    const agentLoopCounter = useRef(0);

    const createMessage = (role: Role, content: string): Message => ({
        id: `msg-${Date.now()}-${Math.random()}`,
        role,
        content,
        timestamp: new Date().toLocaleTimeString(),
    });

    const addMessage = useCallback((msg: Message) => {
        setMessages(prev => [...prev, msg]);
        conversationHistoryRef.current.push(msg);
    }, []);

    const resetState = () => {
        setMessages([initialMessage]);
        conversationHistoryRef.current = [initialMessage];
        setGameCode(INITIAL_GAME_CODE);
        setGameAssets([]);
        setGdd(null);
        setVersions([]);
        versionService.clear();
    };

    const loadProjectState = async (project: Project) => {
        resetState();
        setCurrentProject(project);
        setProjectPath(project.path || null);
        projectService.setCurrentProject(project);

        const savedCode = await projectService.readProjectFile(project, 'game.json');
        if (savedCode) setGameCode(JSON.parse(savedCode));
        
        const savedAssets = await projectService.readProjectFile(project, 'assets.json');
        if (savedAssets) setGameAssets(JSON.parse(savedAssets));
        
        const savedGdd = await projectService.readProjectFile(project, 'gdd.md');
        if (savedGdd) {
            const parsedGdd = gddService.markdownToGDD(savedGdd, project.id, project.name);
            setGdd(parsedGdd);
            gddService.setCurrentGDD(parsedGdd);
        }

        const savedVersions = await projectService.readProjectFile(project, 'versions.json');
        if (savedVersions) {
            const versionsData = JSON.parse(savedVersions);
            setVersions(versionsData);
            // This is a simplified restore; a real implementation might need to manage version service state more carefully
            if (versionsData.length > 0) {
              versionService.clear();
              versionsData.forEach((v: VersionSnapshot) => versionService.createSnapshot(v.commitMessage, v.description, v.commitId));
            }
        }
        
        let savedHistory = await projectService.readProjectFile(project, 'conversation.json');
        // Fallback for older projects
        if (!savedHistory) {
            savedHistory = await projectService.readProjectFile(project, 'history.json');
        }

        if (savedHistory) {
            try {
                const history = JSON.parse(savedHistory);
                setMessages(history);
                conversationHistoryRef.current = history;
            } catch (e) {
                console.error("Failed to parse conversation history:", e);
                addMessage(createMessage(Role.ORCHESTRATOR, `Could not load conversation history for "${project.name}". Starting fresh.`));
            }
        } else {
            addMessage(createMessage(Role.ORCHESTRATOR, `Project "${project.name}" loaded. What should we work on?`));
        }
    };
    
    const handleNewProject = async (name: string, description: string) => {
        try {
            const newProject = await projectService.createProject(name, description);
            await loadProjectState(newProject);
            setIsNewProjectDialogOpen(false);
        } catch (error) {
            console.error('Failed to create project:', error);
            alert(`Failed to create project: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    };

    const handleOpenProject = async (project: Project) => {
        await loadProjectState(project);
        setIsOpenProjectDialogOpen(false);
    };

    const handleInterrupt = () => {
        isInterruptedRef.current = true;
        setIsLoading(false);
        addMessage(createMessage(Role.ORCHESTRATOR, "Process interrupted by user."));
    };

    const handleSettingsChange = (newSettings: AppSettings) => {
        setSettings(newSettings);
    };

    const runAiLoop = async (initialHistory: Message[]) => {
        setIsLoading(true);
        isInterruptedRef.current = false;
        agentLoopCounter.current = 0;
        let currentHistory = [...initialHistory];

        while (agentLoopCounter.current < settings.maxConversationDepth && !isInterruptedRef.current) {
            agentLoopCounter.current++;
            
            let nextRole = await decideNextRole(currentHistory);
            
            const gddContent = gdd ? gddService.gddToMarkdown(gdd) : undefined;
            const context: { 
                gameDescription?: string; 
                currentAssets?: string[]; 
                currentCode?: any; 
                gddContent?: string; 
                isSupervisionCheck?: boolean;
                isLoopIntervention?: boolean;
            } = {
                gameDescription: gdd?.overview || currentProject?.description,
                currentAssets: gameAssets.map(a => a.prompt),
                currentCode: gameCode,
                gddContent,
            };

            // Loop detection: Check if the last 4 messages are a repetitive 2-party conversation
            if (currentHistory.length >= 5) { // Need at least 5 messages for a 4-message history + initial
                const last4 = currentHistory.slice(-4);
                if (
                    last4[0].role === last4[2].role &&
                    last4[1].role === last4[3].role &&
                    last4[0].role !== last4[1].role
                ) {
                    // Potential loop detected. Force Orchestrator to intervene.
                    nextRole = Role.ORCHESTRATOR;
                    context.isLoopIntervention = true;
                }
            }

            if (nextRole === Role.USER && !context.isLoopIntervention) {
                // Conversation might be stalled. Let the Orchestrator check the status.
                context.isSupervisionCheck = true;
                const agentMessage = await generateLLMResponse(Role.ORCHESTRATOR, currentHistory, context);
                addMessage(agentMessage);
                currentHistory.push(agentMessage);
    
                const to = agentMessage.to;
                const isWaitingForUser = !to || 
                                         (typeof to === 'string' && to.toLowerCase() === 'user') ||
                                         (Array.isArray(to) && (to.length === 0 || to.some(r => r.toLowerCase() === 'user')));
    
                if (isWaitingForUser) {
                    break; // Break the loop, wait for user input
                }
                continue; // Orchestrator has re-assigned a task, so we continue the loop
            }

            const agentMessage = await generateLLMResponse(nextRole, currentHistory, context);
            
            if (agentMessage.code) {
                setGameCode(agentMessage.code);
            }
            if (agentMessage.assetUrls) {
                const newAssets: GameAsset[] = agentMessage.assetUrls.map((url, i) => ({
                    id: `asset-${Date.now()}-${i}`,
                    url,
                    prompt: agentMessage.toolCalls?.find(tc => tc.tool === 'image_gen')?.args.prompt || 'Generated asset'
                }));
                setGameAssets(prev => [...prev, ...newAssets]);
            }
            addMessage(agentMessage);
            currentHistory.push(agentMessage);
        }
        setIsLoading(false);
    };

    const handleSendMessage = (text: string) => {
        if (!currentProject) {
            addMessage(createMessage(Role.ORCHESTRATOR, "Please create or open a project first."));
            return;
        }
        const userMessage = createMessage(Role.USER, text);
        addMessage(userMessage);
        runAiLoop(conversationHistoryRef.current).catch(console.error);
    };

    useEffect(() => {
        const updateGdd = async () => {
            if (messages.length > 1 && currentProject) {
                setIsGddLoading(true);
                try {
                    const newGdd = await gddService.generateOrUpdateGDD(
                        conversationHistoryRef.current,
                        currentProject.id,
                        currentProject.name,
                        gameCode,
                        gameAssets
                    );
                    setGdd(newGdd);
                } catch (e) {
                    console.error("Failed to update GDD:", e);
                } finally {
                    setIsGddLoading(false);
                }
            }
        };
        updateGdd();
    }, [messages, gameCode, gameAssets, currentProject]);
    
    useEffect(() => {
        if (settings.autoSave && currentProject) {
            const saveState = async () => {
                await projectService.writeProjectFile(currentProject, 'game.json', JSON.stringify(gameCode, null, 2));
                await projectService.writeProjectFile(currentProject, 'assets.json', JSON.stringify(gameAssets, null, 2));
                await projectService.writeProjectFile(currentProject, 'conversation.json', JSON.stringify(messages, null, 2));
                await projectService.saveConversationLog(currentProject, messages);
                if (gdd) {
                    await projectService.writeProjectFile(currentProject, 'gdd.md', gddService.gddToMarkdown(gdd));
                }
            };
            saveState().catch(console.error);
        }
    }, [gameCode, gameAssets, messages, gdd, settings.autoSave, currentProject]);

    return (
        <div className="flex h-screen bg-vibe-bg text-vibe-text font-sans antialiased">
            <Sidebar 
                currentProject={currentProject}
                projectPath={projectPath}
                onNewProject={() => setIsNewProjectDialogOpen(true)}
                onOpenProject={() => setIsOpenProjectDialogOpen(true)}
                onShowProjectFolder={() => {
                    if (projectPath && window.electronAPI) {
                        window.electronAPI.openPath(projectPath);
                    }
                }}
                versions={versions}
                onOpenSettings={() => setIsSettingsOpen(true)}
            />
            <main className="flex-1 flex flex-col min-w-0">
                <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0">
                    <div className="min-h-0 border-r border-vibe-bg-dark">
                        <ChatWindow 
                            messages={messages}
                            onSendMessage={handleSendMessage}
                            isLoading={isLoading}
                            onInterrupt={handleInterrupt}
                        />
                    </div>
                    <div className="min-h-0 hidden lg:block">
                        <RightPanel 
                            assets={gameAssets}
                            code={gameCode}
                            gdd={gdd}
                            isGddLoading={isGddLoading}
                        />
                    </div>
                </div>
            </main>
            
            <Settings 
                isOpen={isSettingsOpen}
                onClose={() => setIsSettingsOpen(false)}
                onSettingsChange={handleSettingsChange}
            />
            <NewProjectDialog 
                isOpen={isNewProjectDialogOpen}
                onClose={() => setIsNewProjectDialogOpen(false)}
                onCreateProject={handleNewProject}
            />
            <OpenProjectDialog 
                isOpen={isOpenProjectDialogOpen}
                onClose={() => setIsOpenProjectDialogOpen(false)}
                onSelectProject={handleOpenProject}
            />
            {versions.length > 0 && versionService.getLatestVersion()?.commitId && (
                <CommitTag commitId={versionService.getLatestVersion()!.commitId!} />
            )}
        </div>
    );
};

export default App;