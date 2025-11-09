import React, { useState, useEffect } from 'react';
import { Icon } from './Icon';
import { Project } from '../types';
import { projectService } from '../services/projectService';

interface OpenProjectDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectProject: (project: Project) => void;
}

export const OpenProjectDialog: React.FC<OpenProjectDialogProps> = ({ isOpen, onClose, onSelectProject }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadProjects();
    }
  }, [isOpen]);

  const loadProjects = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const projectList = await projectService.listProjects();
      setProjects(projectList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects');
      console.error('Failed to load projects:', err);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleSelect = (project: Project) => {
    onSelectProject(project);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-vibe-bg-light rounded-lg p-6 w-full max-w-2xl border border-vibe-bg-dark max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold">Open Project</h2>
          <button
            onClick={onClose}
            className="text-vibe-text-muted hover:text-vibe-text transition-colors"
          >
            <Icon name="close" className="w-6 h-6" />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-vibe-primary"></div>
              <span className="ml-3 text-vibe-text-muted">Loading projects...</span>
            </div>
          ) : error ? (
            <div className="text-center py-8">
              <p className="text-red-500 mb-2">{error}</p>
              <button
                onClick={loadProjects}
                className="px-4 py-2 bg-vibe-primary hover:bg-opacity-80 text-white rounded-lg transition-colors"
              >
                Retry
              </button>
            </div>
          ) : projects.length === 0 ? (
            <div className="text-center py-8 text-vibe-text-muted">
              <p>No projects found.</p>
              <p className="text-sm mt-2">Create a new project to get started.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {projects.map((project) => (
                <button
                  key={project.id}
                  onClick={() => handleSelect(project)}
                  className="w-full text-left p-4 bg-vibe-bg-dark hover:bg-vibe-bg rounded-lg transition-colors"
                >
                  <div className="font-semibold text-lg mb-1">{project.name}</div>
                  {project.description && (
                    <div className="text-sm text-vibe-text-muted mb-2 line-clamp-2">
                      {project.description}
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs text-vibe-text-muted">
                    <span>Created: {new Date(project.createdAt).toLocaleDateString()}</span>
                    <span>Updated: {new Date(project.updatedAt).toLocaleDateString()}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
        
        <div className="mt-4 pt-4 border-t border-vibe-bg-dark">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 bg-vibe-bg-dark hover:bg-vibe-bg rounded-lg transition-colors font-medium"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

