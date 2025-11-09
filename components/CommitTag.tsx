
import React, { useState } from 'react';
import { Icon } from './Icon';

interface CommitTagProps {
  commitId: string;
}

export const CommitTag: React.FC<CommitTagProps> = ({ commitId }) => {
  const [copied, setCopied] = useState(false);
  const shortId = commitId.substring(0, 7);

  const copyToClipboard = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(commitId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(err => {
      console.error('Failed to copy:', err);
    });
  };

  return (
    <div
      className="fixed bottom-4 right-4 flex items-center gap-1.5 px-2.5 py-1.5 bg-vibe-bg-dark hover:bg-vibe-bg border border-vibe-bg rounded-md transition-colors shadow-lg z-50 cursor-pointer group"
      onClick={copyToClipboard}
      title={`Click to copy full commit ID: ${commitId}`}
    >
      <code className="text-xs font-mono text-vibe-primary">{shortId}</code>
      {copied ? (
        <span className="text-xs text-vibe-accent font-medium">Copied!</span>
      ) : (
        <Icon name="check" className="w-3.5 h-3.5 text-vibe-text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
      )}
    </div>
  );
};

