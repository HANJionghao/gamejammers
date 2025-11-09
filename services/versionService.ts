import { VersionSnapshot } from '../types';

export class VersionService {
  private versions: VersionSnapshot[] = [];
  private currentVersion: number = 0;

  createSnapshot(
    commitMessage: string,
    description?: string,
    commitId?: string
  ): VersionSnapshot {
    this.currentVersion++;
    const snapshot: VersionSnapshot = {
      id: `version-${Date.now()}`,
      version: this.currentVersion,
      timestamp: new Date().toISOString(),
      commitId: commitId,
      commitMessage: commitMessage,
      description: description || `Version ${this.currentVersion} - ${new Date().toLocaleString()}`,
    };
    
    this.versions.push(snapshot);
    return snapshot;
  }

  updateCommitId(versionNumber: number, commitId: string): boolean {
    const version = this.versions.find(v => v.version === versionNumber);
    if (version) {
      version.commitId = commitId;
      return true;
    }
    return false;
  }

  getAllVersions(): VersionSnapshot[] {
    return [...this.versions];
  }

  getVersion(versionNumber: number): VersionSnapshot | null {
    return this.versions.find(v => v.version === versionNumber) || null;
  }

  getLatestVersion(): VersionSnapshot | null {
    return this.versions.length > 0 
      ? this.versions[this.versions.length - 1]
      : null;
  }

  getCurrentVersionNumber(): number {
    return this.currentVersion;
  }

  restoreVersion(versionNumber: number): VersionSnapshot | null {
    const version = this.getVersion(versionNumber);
    if (version) {
      return version;
    }
    return null;
  }

  clear(): void {
    this.versions = [];
    this.currentVersion = 0;
  }
}

export const versionService = new VersionService();

