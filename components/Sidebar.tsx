import React from 'react';
import { Icon } from './Icon';
import { Project, VersionSnapshot } from '../types';

interface SidebarProps {
  currentProject?: Project | null;
  projectPath?: string | null;
  onNewProject: () => void;
  onOpenProject: () => void;
  onShowProjectFolder: () => void;
  onExportProject?: () => void;
  versions?: VersionSnapshot[];
  onRestoreVersion?: (versionNumber: number) => void;
  onOpenSettings?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
    currentProject, 
    projectPath,
    onNewProject,
    onOpenProject,
    onShowProjectFolder,
    onExportProject, 
    versions = [], 
    onRestoreVersion, 
    onOpenSettings 
}) => {
    
    return (
        <aside className="w-64 bg-vibe-bg-light p-4 space-y-4 flex-shrink-0 hidden md:flex flex-col border-r border-vibe-bg-dark overflow-y-auto h-full">
            <div className="flex items-center space-x-2">
                <Icon name="orchestrator" className="w-10 h-10 text-vibe-primary" />
                <h1 className="text-2xl font-bold">Vibe Coder</h1>
            </div>

            {/* Project Management */}
            <div className="space-y-2">
                <button onClick={onNewProject} className="w-full flex items-center space-x-3 px-3 py-2 rounded-lg transition-colors bg-vibe-accent text-white hover:bg-opacity-80">
                    <Icon name="plus" className="w-5 h-5" />
                    <span className="font-semibold text-sm">New Project</span>
                </button>
                <button onClick={onOpenProject} className="w-full flex items-center space-x-3 px-3 py-2 rounded-lg transition-colors bg-vibe-bg-dark hover:bg-vibe-bg">
                    <Icon name="folder" className="w-5 h-5" />
                    <span className="font-semibold text-sm">Open Project</span>
                </button>
            </div>
            
            {/* Current Project Info */}
            {currentProject && (
                <div className="bg-vibe-bg-dark p-3 rounded-lg space-y-3">
                    <h2 className="text-sm font-bold text-vibe-text-muted uppercase tracking-wider">Current Project</h2>
                    <div className="flex items-start justify-between">
                         <div className="flex-1 min-w-0">
                            <p className="font-semibold text-vibe-text truncate" title={currentProject.name}>{currentProject.name}</p>
                            {projectPath && (
                                <p className="text-xs text-vibe-text-muted mt-1 break-words" title={projectPath}>
                                    {projectPath}
                                </p>
                            )}
                        </div>
                        {projectPath && (
                            <button onClick={onShowProjectFolder} className="ml-2 p-1 text-vibe-text-muted hover:text-vibe-primary transition-colors flex-shrink-0" title="Show in folder">
                                <Icon name="folder" className="w-5 h-5" />
                            </button>
                        )}
                    </div>
                    {onExportProject && (
                         <button 
                            onClick={onExportProject}
                            className="w-full flex items-center justify-center space-x-2 bg-vibe-bg hover:bg-vibe-bg-dark text-vibe-text-muted hover:text-vibe-text font-semibold py-2 px-3 rounded-lg transition-colors text-sm">
                            <Icon name="folder" className="w-4 h-4" /> 
                            <span>Export Project</span>
                        </button>
                    )}
                </div>
            )}
            
            {/* Version History */}
            {versions.length > 0 && (
                 <div className="flex-1 min-h-0 flex flex-col">
                    <h2 className="text-sm font-bold text-vibe-text-muted uppercase tracking-wider mb-2 flex-shrink-0">Version History</h2>
                    <div className="space-y-2 overflow-y-auto pr-1 flex-grow">
                        {[...versions].reverse().map(v => (
                            <div key={v.id} className="bg-vibe-bg-dark p-2 rounded-lg text-xs group">
                                <div className="flex justify-between items-center">
                                    <p className="font-semibold truncate" title={v.commitMessage}>{v.commitMessage}</p>
                                    <p className="text-vibe-text-muted flex-shrink-0 ml-2">v{v.version}</p>
                                </div>
                                <p className="text-vibe-text-muted mt-1">{new Date(v.timestamp).toLocaleString()}</p>
                                {v.commitId && <p className="font-mono text-vibe-accent mt-1 truncate">{v.commitId.substring(0, 7)}</p>}
                                {onRestoreVersion && (
                                     <button onClick={() => onRestoreVersion(v.version)} className="mt-2 w-full text-center text-vibe-primary opacity-0 group-hover:opacity-100 transition-opacity text-xs font-semibold">
                                        Restore
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Spacer */}
            <div className="flex-grow"></div>

            {/* Settings */}
            <div className="space-y-2">
                 <button
                    onClick={onOpenSettings}
                    className="w-full flex items-center space-x-3 px-3 py-2 rounded-lg transition-colors hover:bg-vibe-bg-dark"
                >
                    <Icon name="settings" className="w-5 h-5" />
                    <span className="font-semibold text-sm">Settings</span>
                </button>
            </div>
        </aside>
    );
};