import React, { useState } from 'react';
import { Icon } from './Icon';

interface NewProjectDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateProject: (name: string, description: string) => void;
}

export const NewProjectDialog: React.FC<NewProjectDialogProps> = ({ isOpen, onClose, onCreateProject }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      await onCreateProject(name.trim(), description.trim() || name.trim());
      setName('');
      setDescription('');
      // onClose will be called in handleNewProject after successful creation
    }
  };

  const handleCancel = () => {
    setName('');
    setDescription('');
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-vibe-bg-light rounded-lg p-6 w-full max-w-md border border-vibe-bg-dark">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold">New Project</h2>
          <button
            onClick={handleCancel}
            className="text-vibe-text-muted hover:text-vibe-text transition-colors"
          >
            <Icon name="close" className="w-6 h-6" />
          </button>
        </div>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="project-name" className="block text-sm font-medium mb-2">
              Project Name *
            </label>
            <input
              id="project-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter project name"
              className="w-full px-3 py-2 bg-vibe-bg-dark border border-vibe-bg rounded-lg focus:outline-none focus:border-vibe-primary text-vibe-text"
              required
              autoFocus
            />
          </div>
          
          <div>
            <label htmlFor="project-description" className="block text-sm font-medium mb-2">
              Description
            </label>
            <textarea
              id="project-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Enter project description (optional)"
              rows={3}
              className="w-full px-3 py-2 bg-vibe-bg-dark border border-vibe-bg rounded-lg focus:outline-none focus:border-vibe-primary text-vibe-text resize-none"
            />
          </div>
          
          <div className="flex space-x-3 pt-2">
            <button
              type="button"
              onClick={handleCancel}
              className="flex-1 px-4 py-2 bg-vibe-bg-dark hover:bg-vibe-bg rounded-lg transition-colors font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="flex-1 px-4 py-2 bg-vibe-primary hover:bg-opacity-80 disabled:bg-vibe-bg-dark disabled:text-vibe-text-muted disabled:cursor-not-allowed text-white rounded-lg transition-colors font-medium"
            >
              Create Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

