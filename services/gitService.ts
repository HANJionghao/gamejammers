import { VersionSnapshot } from '../types';
import { projectService } from './projectService';

export interface GitCommand {
  command: string;
  description: string;
  category: 'init' | 'commit' | 'log' | 'checkout' | 'branch' | 'status';
}

export class GitService {
  private commitInterval: number = 5 * 60 * 1000;
  private autoCommitEnabled: boolean = false;

  setCommitInterval(minutes: number): void {
    this.commitInterval = minutes * 60 * 1000;
  }

  getCommitInterval(): number {
    return this.commitInterval / (60 * 1000);
  }

  getCommitIntervalMs(): number {
    return this.commitInterval;
  }

  startAutoCommit(): void {
    if (this.autoCommitEnabled) {
      return;
    }
    this.autoCommitEnabled = true;
  }

  stopAutoCommit(): void {
    this.autoCommitEnabled = false;
  }

  isAutoCommitEnabled(): boolean {
    return this.autoCommitEnabled;
  }

  async executeCommit(commitMessage: string): Promise<{ success: boolean; commitId?: string; error?: string }> {
    const project = projectService.getCurrentProject();
    if (!project) {
      return { success: false, error: 'No current project' };
    }

    const projectPath = project.path || project.name;
    const escapedMessage = commitMessage.replace(/"/g, '\\"').replace(/\$/g, '\\$').replace(/`/g, '\\`');
    
    // Return command for manual execution (browser environment)
    return { success: false, error: 'Git execution not available in browser environment' };
  }

  generateGetCommitIdCommand(): GitCommand {
    const project = projectService.getCurrentProject();
    if (!project) {
      throw new Error('No current project');
    }
    
    const projectPath = project.path || project.name;
    return {
      command: `cd "${projectPath}" && git rev-parse HEAD`,
      description: 'Get latest commit ID',
      category: 'log',
    };
  }

  generateInitCommand(): GitCommand {
    const project = projectService.getCurrentProject();
    if (!project) {
      throw new Error('No current project');
    }
    
    const projectPath = project.path || project.name;
    return {
      command: `cd "${projectPath}" && git init`,
      description: 'Initialize Git repository',
      category: 'init',
    };
  }

  generateCommitCommand(commitMessage?: string): GitCommand {
    const project = projectService.getCurrentProject();
    if (!project) {
      throw new Error('No current project');
    }
    
    const message = commitMessage || `Update: ${new Date().toLocaleString()}`;
    const escapedMessage = message.replace(/"/g, '\\"').replace(/\$/g, '\\$').replace(/`/g, '\\`');
    const projectPath = project.path || project.name;
    
    return {
      command: `cd "${projectPath}" && git add . && git commit -m "${escapedMessage}"`,
      description: `Commit changes: ${message}`,
      category: 'commit',
    };
  }

  generateLogCommand(options: { oneline?: boolean; graph?: boolean; all?: boolean } = {}): GitCommand {
    const project = projectService.getCurrentProject();
    if (!project) {
      throw new Error('No current project');
    }
    
    const projectPath = project.path || project.name;
    let command = `cd "${projectPath}" && git log`;
    
    if (options.oneline) {
      command += ' --oneline';
    }
    if (options.graph) {
      command += ' --graph';
    }
    if (options.all) {
      command += ' --all';
    }
    
    return {
      command,
      description: 'View commit history',
      category: 'log',
    };
  }

  generateCheckoutCommand(commitId: string): GitCommand {
    const project = projectService.getCurrentProject();
    if (!project) {
      throw new Error('No current project');
    }
    
    const projectPath = project.path || project.name;
    return {
      command: `cd "${projectPath}" && git checkout ${commitId}`,
      description: `Checkout commit ${commitId.substring(0, 7)}`,
      category: 'checkout',
    };
  }

  generateStatusCommand(): GitCommand {
    const project = projectService.getCurrentProject();
    if (!project) {
      throw new Error('No current project');
    }
    
    const projectPath = project.path || project.name;
    return {
      command: `cd "${projectPath}" && git status`,
      description: 'View working directory status',
      category: 'status',
    };
  }

  generateBranchCommand(action: 'list' | 'create' | 'delete', branchName?: string): GitCommand {
    const project = projectService.getCurrentProject();
    if (!project) {
      throw new Error('No current project');
    }
    
    const projectPath = project.path || project.name;
    let command = `cd "${projectPath}" && git branch`;
    
    if (action === 'create' && branchName) {
      command = `cd "${projectPath}" && git branch ${branchName}`;
      return {
        command,
        description: `Create branch ${branchName}`,
        category: 'branch',
      };
    } else if (action === 'delete' && branchName) {
      command = `cd "${projectPath}" && git branch -d ${branchName}`;
      return {
        command,
        description: `Delete branch ${branchName}`,
        category: 'branch',
      };
    }
    
    return {
      command,
      description: 'List all branches',
      category: 'branch',
    };
  }

  generateCommandsForVersion(version: VersionSnapshot): GitCommand[] {
    const commands: GitCommand[] = [];
    const project = projectService.getCurrentProject();
    
    if (!project) {
      return commands;
    }

    if (version.commitId) {
      commands.push(this.generateCheckoutCommand(version.commitId));
    } else {
      commands.push(this.generateCommitCommand(version.commitMessage));
    }

    return commands;
  }

  generateIterationGraphCommands(): GitCommand[] {
    const commands: GitCommand[] = [];
    const project = projectService.getCurrentProject();
    
    if (!project) {
      return commands;
    }

    const projectPath = project.path || project.name;
    commands.push({
      command: `cd "${projectPath}" && git init`,
      description: 'Initialize Git repository (if not already initialized)',
      category: 'init',
    });

    commands.push(this.generateStatusCommand());
    commands.push(this.generateLogCommand({ oneline: true, graph: true, all: true }));
    commands.push(this.generateLogCommand({ graph: true }));

    return commands;
  }

  generateCommonCommands(): GitCommand[] {
    const commands: GitCommand[] = [];
    const project = projectService.getCurrentProject();
    
    if (!project) {
      return commands;
    }

    commands.push(this.generateInitCommand());
    commands.push(this.generateStatusCommand());
    commands.push(this.generateCommitCommand());
    commands.push(this.generateLogCommand({ oneline: true }));
    commands.push(this.generateBranchCommand('list'));

    return commands;
  }
}

export const gitService = new GitService();

