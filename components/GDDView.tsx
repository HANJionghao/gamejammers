import React from 'react';
import { GameDesignDocument } from '../types';
import { Icon } from './Icon';

interface GDDViewProps {
  gdd: GameDesignDocument | null;
  isLoading?: boolean;
}

export const GDDView: React.FC<GDDViewProps> = ({ gdd, isLoading = false }) => {
  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-vibe-primary mx-auto mb-4"></div>
          <p className="text-vibe-text-muted">Generating game design document...</p>
        </div>
      </div>
    );
  }

  if (!gdd) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center text-vibe-text-muted">
          <Icon name="gdd" className="w-16 h-16 mx-auto mb-4 opacity-50" />
          <p className="text-lg font-semibold mb-2">No game design document yet</p>
          <p className="text-sm">The system will automatically generate a game design document after you start a conversation</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-6 bg-vibe-bg text-vibe-text">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <Icon name="gdd" className="w-8 h-8 text-vibe-primary" />
            <h1 className="text-3xl font-bold">{gdd.title}</h1>
          </div>
          <div className="flex items-center space-x-4 text-sm text-vibe-text-muted">
            <span>Last updated: {new Date(gdd.lastUpdated).toLocaleString()}</span>
            <span>•</span>
            <span>Genre: {gdd.genre}</span>
          </div>
        </div>

        <section className="mb-8">
          <h2 className="text-2xl font-bold mb-4 flex items-center space-x-2">
            <span className="w-1 h-6 bg-vibe-primary rounded"></span>
            <span>Overview</span>
          </h2>
          <p className="text-vibe-text leading-relaxed whitespace-pre-wrap">{gdd.overview || 'No overview available'}</p>
        </section>

        {gdd.targetAudience && (
          <section className="mb-8">
            <h2 className="text-2xl font-bold mb-4 flex items-center space-x-2">
              <span className="w-1 h-6 bg-vibe-primary rounded"></span>
              <span>Target Audience</span>
            </h2>
            <p className="text-vibe-text leading-relaxed">{gdd.targetAudience}</p>
          </section>
        )}

        {gdd.coreMechanics && gdd.coreMechanics.length > 0 && (
          <section className="mb-8">
            <h2 className="text-2xl font-bold mb-4 flex items-center space-x-2">
              <span className="w-1 h-6 bg-vibe-primary rounded"></span>
              <span>Core Mechanics</span>
            </h2>
            <ul className="list-disc list-inside space-y-2">
              {gdd.coreMechanics.map((mechanic, index) => (
                <li key={index} className="text-vibe-text">{mechanic}</li>
              ))}
            </ul>
          </section>
        )}

        {gdd.gameplay && (
          <section className="mb-8">
            <h2 className="text-2xl font-bold mb-4 flex items-center space-x-2">
              <span className="w-1 h-6 bg-vibe-primary rounded"></span>
              <span>Gameplay</span>
            </h2>
            <p className="text-vibe-text leading-relaxed whitespace-pre-wrap">{gdd.gameplay}</p>
          </section>
        )}

        {gdd.artStyle && (
          <section className="mb-8">
            <h2 className="text-2xl font-bold mb-4 flex items-center space-x-2">
              <span className="w-1 h-6 bg-vibe-primary rounded"></span>
              <span>Art Style</span>
            </h2>
            <p className="text-vibe-text leading-relaxed">{gdd.artStyle}</p>
          </section>
        )}

        {gdd.features && gdd.features.length > 0 && (
          <section className="mb-8">
            <h2 className="text-2xl font-bold mb-4 flex items-center space-x-2">
              <span className="w-1 h-6 bg-vibe-primary rounded"></span>
              <span>Features</span>
            </h2>
            <ul className="list-disc list-inside space-y-2">
              {gdd.features.map((feature, index) => (
                <li key={index} className="text-vibe-text">{feature}</li>
              ))}
            </ul>
          </section>
        )}

        {gdd.technicalRequirements && (
          <section className="mb-8">
            <h2 className="text-2xl font-bold mb-4 flex items-center space-x-2">
              <span className="w-1 h-6 bg-vibe-primary rounded"></span>
              <span>Technical Requirements</span>
            </h2>
            <p className="text-vibe-text leading-relaxed whitespace-pre-wrap">{gdd.technicalRequirements}</p>
          </section>
        )}

        {gdd.timeline && (
          <section className="mb-8">
            <h2 className="text-2xl font-bold mb-4 flex items-center space-x-2">
              <span className="w-1 h-6 bg-vibe-primary rounded"></span>
              <span>Development Timeline</span>
            </h2>
            <p className="text-vibe-text leading-relaxed whitespace-pre-wrap">{gdd.timeline}</p>
          </section>
        )}

        {gdd.notes && (
          <section className="mb-8">
            <h2 className="text-2xl font-bold mb-4 flex items-center space-x-2">
              <span className="w-1 h-6 bg-vibe-primary rounded"></span>
              <span>Notes</span>
            </h2>
            <p className="text-vibe-text leading-relaxed whitespace-pre-wrap">{gdd.notes}</p>
          </section>
        )}
      </div>
    </div>
  );
};

