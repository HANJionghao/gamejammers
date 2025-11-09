
import React, { useState, useMemo } from 'react';
import { GameAsset, GameCode, CodeFile, GameDesignDocument } from '../types';
import { Icon } from './Icon';
import { GDDView } from './GDDView';

interface RightPanelProps {
  assets: GameAsset[];
  code: GameCode;
  gdd?: GameDesignDocument | null;
  isGddLoading?: boolean;
}

const TabButton: React.FC<{ active: boolean; onClick: () => void; icon: string; label: string }> = ({ active, onClick, icon, label }) => (
  <button
    onClick={onClick}
    className={`flex items-center space-x-2 px-4 py-2 text-sm font-medium rounded-t-lg transition-all border-b-2
      ${active ? 'border-vibe-primary text-vibe-primary bg-vibe-bg' : 'border-transparent text-vibe-text-muted hover:text-vibe-text'}`}
  >
    <Icon name={icon} className="w-5 h-5" />
    <span>{label}</span>
  </button>
);

type TabType = 'preview' | 'assets' | 'gdd';

const AssetGrid: React.FC<{ assets: GameAsset[] }> = ({ assets }) => (
    <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-4 overflow-y-auto">
        {assets.map(asset => (
            <div key={asset.id} className="group relative aspect-square rounded-lg overflow-hidden">
                <img src={asset.url} alt={asset.prompt} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black bg-opacity-50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center p-2">
                    <p className="text-white text-xs text-center">{asset.prompt}</p>
                </div>
            </div>
        ))}
    </div>
);


const GamePreview: React.FC<{ code: GameCode }> = ({ code }) => {
  const srcDoc = useMemo(() => {
    const files: CodeFile[] = code.files || [];
    
    let htmlContent = '';
    let cssContent = '';
    let jsContent = '';
    
    if (files.length > 0) {
      files.forEach(file => {
        const name = file.name.toLowerCase();
        if (name.endsWith('.html')) {
          htmlContent = file.content;
        } else if (name.endsWith('.css')) {
          cssContent = file.content;
        } else if (name.endsWith('.js')) {
          jsContent = file.content;
        }
      });
    } else {
      htmlContent = code.html || '';
      cssContent = code.css || '';
      jsContent = code.js || '';
    }
    
    let bodyContent = htmlContent;
    const bodyMatch = htmlContent.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    if (bodyMatch) {
      bodyContent = bodyMatch[1];
    }
    
    return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <style>${cssContent}</style>
      </head>
      <body>
        ${bodyContent}
        <script>${jsContent}</script>
      </body>
    </html>
  `;
  }, [code]);

  return (
    <div className="w-full h-full bg-white rounded-b-lg">
      <iframe
        srcDoc={srcDoc}
        title="Game Preview"
        className="w-full h-full border-0"
        sandbox="allow-scripts"
      />
    </div>
  );
};

export const RightPanel: React.FC<RightPanelProps> = ({ assets, code, gdd, isGddLoading = false }) => {
  const [activeTab, setActiveTab] = useState<TabType>('preview');

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="flex-shrink-0 flex items-center border-b border-vibe-bg-dark px-2">
        <TabButton active={activeTab === 'preview'} onClick={() => setActiveTab('preview')} icon="preview" label="Preview" />
        <TabButton active={activeTab === 'assets'} onClick={() => setActiveTab('assets')} icon="artist" label={`Assets (${assets.length})`} />
        <TabButton active={activeTab === 'gdd'} onClick={() => setActiveTab('gdd')} icon="gdd" label="GDD" />
      </div>
      <div className="flex-1 overflow-hidden min-h-0">
        {activeTab === 'preview' && <GamePreview code={code} />}
        {activeTab === 'assets' && <AssetGrid assets={assets} />}
        {activeTab === 'gdd' && <GDDView gdd={gdd || null} isLoading={isGddLoading} />}
      </div>
    </div>
  );
};
