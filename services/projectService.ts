import { Project, Message } from '../types';

const PROJECTS_DIR_NAME = 'VibeCoderProjects';

class ProjectService {
  private currentProject: Project | null = null;
  private projectsBasePath: string | null = null;

  private hasElectronAPI(): boolean {
    return !!window.electronAPI;
  }

  async getProjectsBasePath(): Promise<string> {
    if (this.projectsBasePath) {
      return this.projectsBasePath;
    }

    if (this.hasElectronAPI()) {
      const { success, path } = await window.electronAPI!.getDocumentsPath();
      if (success && path) {
        const basePath = `${path}/${PROJECTS_DIR_NAME}`;
        await window.electronAPI!.mkdir(basePath);
        this.projectsBasePath = basePath;
        return this.projectsBasePath;
      }
    }
    
    // Fallback for browser environment
    console.warn('Electron API not found, project functionality will be limited.');
    this.projectsBasePath = PROJECTS_DIR_NAME;
    return this.projectsBasePath;
  }

  async listProjects(): Promise<Project[]> {
    if (!this.hasElectronAPI()) {
      // localStorage fallback
      const projectsJson = localStorage.getItem('vibe_coder_projects');
      return projectsJson ? JSON.parse(projectsJson) : [];
    }

    const basePath = await this.getProjectsBasePath();
    const { success, entries, error } = await window.electronAPI!.readDir(basePath);
    if (!success) {
      console.error('Failed to list projects:', error);
      return [];
    }

    const projectPromises = (entries ?? [])
      .filter(entry => entry.isDirectory)
      .map(async (entry) => {
        const projectFilePath = `${entry.path}/project.json`;
        const { exists } = await window.electronAPI!.exists(projectFilePath);
        if (exists) {
            const { success, content } = await window.electronAPI!.readFile(projectFilePath);
            if (success && content) {
                try {
                    return JSON.parse(content) as Project;
                } catch (e) {
                    console.error(`Failed to parse project.json for ${entry.name}`, e);
                    return null;
                }
            }
        }
        return null;
      });

    const projects = (await Promise.all(projectPromises)).filter((p): p is Project => p !== null);
    return projects.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  async createProject(name: string, description: string): Promise<Project> {
    const basePath = await this.getProjectsBasePath();
    const safeName = name.replace(/[^a-zA-Z0-9]/g, '_');
    const projectId = `proj_${Date.now()}`;
    const projectPath = `${basePath}/${safeName}_${projectId.slice(-4)}`;

    const project: Project = {
      id: projectId,
      name,
      description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      path: projectPath,
    };
    
    if (this.hasElectronAPI()) {
        const { success, error } = await window.electronAPI!.mkdir(projectPath);
        if (!success) {
            throw new Error(`Failed to create project directory: ${error}`);
        }
        await this.saveProject(project);
    } else {
        const projects = await this.listProjects();
        projects.push(project);
        localStorage.setItem('vibe_coder_projects', JSON.stringify(projects));
    }

    this.setCurrentProject(project);
    return project;
  }

  async saveProject(project: Project): Promise<void> {
    project.updatedAt = new Date().toISOString();

    if (this.hasElectronAPI() && project.path) {
        const projectFilePath = `${project.path}/project.json`;
        const { success, error } = await window.electronAPI!.writeFile(projectFilePath, JSON.stringify(project, null, 2));
        if (!success) {
            throw new Error(`Failed to save project: ${error}`);
        }
    } else {
        const projects = await this.listProjects();
        const index = projects.findIndex(p => p.id === project.id);
        if (index > -1) {
            projects[index] = project;
        } else {
            projects.push(project);
        }
        localStorage.setItem('vibe_coder_projects', JSON.stringify(projects));
    }
  }

  async loadProject(projectId: string): Promise<Project | null> {
      const projects = await this.listProjects();
      const project = projects.find(p => p.id === projectId);
      if (project) {
          this.setCurrentProject(project);
          return project;
      }
      return null;
  }
  
  async readProjectFile(project: Project, filename: string): Promise<string | null> {
    if (this.hasElectronAPI() && project.path) {
      const filePath = `${project.path}/${filename}`;
      const { exists } = await window.electronAPI!.exists(filePath);
      if (exists) {
        const { success, content } = await window.electronAPI!.readFile(filePath);
        return success ? content : null;
      }
    }
    return null;
  }

  async writeProjectFile(project: Project, filename: string, content: string): Promise<void> {
    if (this.hasElectronAPI() && project.path) {
      const filePath = `${project.path}/${filename}`;
      await window.electronAPI!.writeFile(filePath, content);
    }
  }

  setCurrentProject(project: Project | null): void {
    this.currentProject = project;
  }

  getCurrentProject(): Project | null {
    return this.currentProject;
  }

  async saveConversationLog(project: Project, messages: Message[]): Promise<void> {
    if (!this.hasElectronAPI() || !project.path) {
        return;
    }

    const formatMessage = (msg: Message): string => {
        let header = `**[${msg.timestamp}] ${msg.role}`;
        if (msg.to) {
            const to = Array.isArray(msg.to) ? msg.to.join(', ') : msg.to;
            header += ` -> ${to}`;
        }
        header += '**';

        let body = msg.content;

        if (msg.thinking) {
            body += `\n\n*Thinking:*\n> ${msg.thinking.replace(/\n/g, '\n> ')}`;
        }

        if (msg.goals && msg.goals.length > 0) {
            body += `\n\n*Goals declared:*\n${msg.goals.map(g => `- ${g}`).join('\n')}`;
        }

        if (msg.reflection) {
            const { completedGoals, partialGoals, incompleteGoals, bugs, overallAssessment } = msg.reflection;
            let reflectionText = '\n\n*Reflection:*';
            if (completedGoals.length > 0) reflectionText += `\n- Completed: ${completedGoals.join(', ')}`;
            if (partialGoals.length > 0) reflectionText += `\n- Partial: ${partialGoals.join(', ')}`;
            if (incompleteGoals.length > 0) reflectionText += `\n- Incomplete: ${incompleteGoals.join(', ')}`;
            if (bugs && bugs.length > 0) reflectionText += `\n- Bugs: ${bugs.join(', ')}`;
            reflectionText += `\n- Assessment: ${overallAssessment}`;
            body += reflectionText;
        }
        
        if (msg.toolCalls && msg.toolCalls.length > 0) {
            const toolCallsText = msg.toolCalls.map(tc => `  - \`${tc.tool}\` with args: \`${JSON.stringify(tc.args)}\``).join('\n');
            body += `\n\n*Tool Calls:*\n${toolCallsText}`;
        }

        return `${header}\n\n${body}\n\n---\n\n`;
    };

    const markdownContent = `# Conversation Log for ${project.name}\n\n${messages.map(formatMessage).join('')}`;

    await this.writeProjectFile(project, 'conversation.md', markdownContent);
  }
}

export const projectService = new ProjectService();