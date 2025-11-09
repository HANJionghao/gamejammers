
import React, { useState, useRef, useEffect } from 'react';
import { Message, Role } from '../types';
import { ROLE_CONFIGS } from '../constants';
import { Icon } from './Icon';

interface ChatMessageProps {
  message: Message;
}

const ChatMessage: React.FC<ChatMessageProps> = ({ message }) => {
  const { role, content, timestamp, assetUrls, to, thinking } = message;
  const config = ROLE_CONFIGS[role];
  const isUser = role === Role.USER;
  // thinking is always internal thought process, should be displayed as internal thinking, not affected by 'to' field
  const isInternalThinking = !!thinking;

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).catch(err => {
      console.error('Failed to copy:', err);
    });
  };

  const renderContent = () => {
    let displayContent = content;
    let mentions: string[] = [];
    
    if (to) {
      if (Array.isArray(to)) {
        mentions = to;
      } else {
        mentions = [to];
      }
    }
    
    if (mentions.length > 0) {
      const mentionsText = mentions.map(m => `@${m}`).join(' ');
      displayContent = `${mentionsText}, ${content}`;
    }
    
    // Handle separator (for Orchestrator's multi-message format)
    const sections = displayContent.split(/\n\n---\n\n/);
    
    const gitCommandPattern = /```(?:git|bash|sh)?\n([\s\S]*?)```/g;
    
    const renderSection = (sectionText: string, sectionIndex: number) => {
      const parts: (string | { type: 'git', command: string })[] = [];
      let lastIndex = 0;
      let match;
      
      while ((match = gitCommandPattern.exec(sectionText)) !== null) {
        if (match.index > lastIndex) {
          parts.push(sectionText.substring(lastIndex, match.index));
        }
        
        const command = match[1].trim();
        const isGitCommand = /git\s+/.test(command) || (/cd\s+/.test(command) && /git\s+/.test(command));
        
        if (isGitCommand) {
          parts.push({ type: 'git', command });
        } else {
          parts.push(match[0]);
        }
        
        lastIndex = match.index + match[0].length;
      }
      
      if (lastIndex < sectionText.length) {
        parts.push(sectionText.substring(lastIndex));
      }
      
      const renderText = (text: string, partIndex: number) => {
        // Match commit IDs (40-character hex strings in backticks) or shorter commit IDs
        const commitIdPattern = /`([a-f0-9]{7,40})`/g;
        const parts: (string | { type: 'commitId', id: string })[] = [];
        let lastIndex = 0;
        let match;
        
        while ((match = commitIdPattern.exec(text)) !== null) {
          if (match.index > lastIndex) {
            parts.push(text.substring(lastIndex, match.index));
          }
          parts.push({ type: 'commitId', id: match[1] });
          lastIndex = match.index + match[0].length;
        }
        
        if (lastIndex < text.length) {
          parts.push(text.substring(lastIndex));
        }
        
        if (parts.length === 1 && typeof parts[0] === 'string') {
          // No commit IDs found, use original rendering
          const textParts = parts[0].split(/(@\w+)/g);
          return textParts.map((textPart, textIndex) => {
            if (textPart.startsWith('@')) {
              return <span key={`${sectionIndex}-${partIndex}-${textIndex}`} className="text-vibe-primary font-semibold">{textPart}</span>;
            }
            
            const boldParts = textPart.split(/(\*\*.*?\*\*)/g);
            return boldParts.map((boldPart, boldIndex) => {
              if (boldPart.startsWith('**') && boldPart.endsWith('**')) {
                return <strong key={`${sectionIndex}-${partIndex}-${textIndex}-${boldIndex}`} className="text-vibe-primary">{boldPart.slice(2, -2)}</strong>;
              }
              return boldPart.split('\n').map((line, lineIndex, lines) => (
                <span key={`${sectionIndex}-${partIndex}-${textIndex}-${boldIndex}-${lineIndex}`}>
                  {line}
                  {lineIndex < lines.length - 1 && <br/>}
                </span>
              ));
            });
          });
        }
        
        // Render with commit ID support
        return parts.map((part, partIdx) => {
          if (typeof part === 'object' && part.type === 'commitId') {
            return (
              <span key={`${sectionIndex}-${partIndex}-${partIdx}`} className="inline-flex items-center gap-2 bg-gray-800 px-2 py-1 rounded font-mono text-sm">
                <code className="text-vibe-primary">{part.id}</code>
                <button
                  onClick={() => copyToClipboard(part.id)}
                  className="text-xs text-vibe-primary hover:text-vibe-accent transition-colors px-1 py-0.5 rounded bg-gray-700 hover:bg-gray-600"
                  title="Copy commit ID"
                >
                  Copy
                </button>
              </span>
            );
          }
          
          const text = typeof part === 'string' ? part : '';
          const textParts = text.split(/(@\w+)/g);
          return textParts.map((textPart, textIndex) => {
            if (textPart.startsWith('@')) {
              return <span key={`${sectionIndex}-${partIndex}-${partIdx}-${textIndex}`} className="text-vibe-primary font-semibold">{textPart}</span>;
            }
            
            const boldParts = textPart.split(/(\*\*.*?\*\*)/g);
            return boldParts.map((boldPart, boldIndex) => {
              if (boldPart.startsWith('**') && boldPart.endsWith('**')) {
                return <strong key={`${sectionIndex}-${partIndex}-${partIdx}-${textIndex}-${boldIndex}`} className="text-vibe-primary">{boldPart.slice(2, -2)}</strong>;
              }
              return boldPart.split('\n').map((line, lineIndex, lines) => (
                <span key={`${sectionIndex}-${partIndex}-${partIdx}-${textIndex}-${boldIndex}-${lineIndex}`}>
                  {line}
                  {lineIndex < lines.length - 1 && <br/>}
                </span>
              ));
            });
          });
        });
      };
      
      return parts.map((part, partIndex) => {
        if (typeof part === 'object' && part.type === 'git') {
          return (
            <div key={`${sectionIndex}-${partIndex}`} className="mt-2 mb-2">
              <div className="bg-gray-800 rounded-lg p-3 border border-gray-700">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-gray-400 font-semibold">📋 Git Command</span>
                  <button
                    onClick={() => copyToClipboard(part.command)}
                    className="text-xs text-vibe-primary hover:text-vibe-accent transition-colors px-2 py-1 rounded bg-gray-700 hover:bg-gray-600"
                  >
                    Copy
                  </button>
                </div>
                <code className="text-sm text-gray-200 font-mono block whitespace-pre-wrap break-all">
                  {part.command}
                </code>
              </div>
            </div>
          );
        }
        
        const text = typeof part === 'string' ? part : '';
        return <React.Fragment key={`${sectionIndex}-${partIndex}`}>{renderText(text, partIndex)}</React.Fragment>;
      });
    };
    
    if (sections.length > 1) {
      // Multiple sections, add separators
      return (
        <div className="space-y-4">
          {sections.map((section, index) => (
            <div key={index}>
              {index > 0 && (
                <div className="my-4 border-t border-gray-600"></div>
              )}
              <div>{renderSection(section, index)}</div>
            </div>
          ))}
        </div>
      );
    }
    
    // Single section, use original logic
    return <>{renderSection(displayContent, 0)}</>;
  };

  return (
    <div className={`flex items-start gap-3 my-4 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div className={`w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center ${config.color}`}>
        <Icon name={role} className="w-6 h-6 text-white" />
      </div>
      <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
        {thinking && isInternalThinking && (
          <div className="px-4 py-2 rounded-lg max-w-lg mb-2 bg-gray-700 border-l-4 border-gray-500">
            <div className="flex items-center mb-1">
              <span className="text-xs text-gray-400 font-semibold">💭 Thinking Process</span>
            </div>
            <p className="text-xs text-gray-300 whitespace-pre-wrap">{thinking}</p>
          </div>
        )}
        
        <div className={`px-4 py-3 rounded-lg max-w-lg ${isUser ? 'bg-vibe-accent text-white' : 'bg-vibe-bg-dark'}`}>
          <div className="flex items-center mb-1">
             <span className={`font-bold text-sm ${config.aicolor}`}>{role}</span>
          </div>
          <p className="text-sm">{renderContent()}</p>
          {assetUrls && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              {assetUrls.map((url, i) => (
                <img key={i} src={url} alt={`asset ${i}`} className="rounded-md object-cover w-full h-auto" />
              ))}
            </div>
          )}
        </div>
        <span className="text-xs text-vibe-text-muted mt-1">{timestamp}</span>
      </div>
    </div>
  );
};

interface ChatWindowProps {
  messages: Message[];
  onSendMessage: (text: string) => void;
  isLoading: boolean;
  onInterrupt?: () => void;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({ messages, onSendMessage, isLoading, onInterrupt }) => {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(scrollToBottom, [messages, isLoading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      onSendMessage(input.trim());
      setInput('');
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex-1 overflow-y-auto p-4 min-h-0">
        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}
        {isLoading && (
            <div className="flex items-start gap-3 my-4">
                 <div className={`w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center bg-gray-500`}>
                    <Icon name="orchestrator" className="w-6 h-6 text-white animate-spin" />
                </div>
                <div className="flex flex-col items-start">
                    <div className="px-4 py-3 rounded-lg bg-vibe-bg-dark">
                        <div className="flex items-center space-x-2">
                            <div className="w-2 h-2 bg-vibe-primary rounded-full animate-pulse-fast"></div>
                            <div className="w-2 h-2 bg-vibe-primary rounded-full animate-pulse-fast animation-delay-200"></div>
                            <div className="w-2 h-2 bg-vibe-primary rounded-full animate-pulse-fast animation-delay-400"></div>
                        </div>
                    </div>
                </div>
            </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      <div className="flex-shrink-0 p-4 border-t border-vibe-bg-dark">
        {isLoading && onInterrupt && (
          <div className="mb-2 flex justify-end">
            <button
              onClick={onInterrupt}
              className="px-3 py-1 text-sm bg-red-500 hover:bg-red-600 text-white rounded-md transition-colors"
            >
              <span className="flex items-center gap-1">
                <Icon name="stop" className="w-4 h-4" />
                Stop
              </span>
            </button>
          </div>
        )}
        <form onSubmit={handleSubmit} className="flex items-center bg-vibe-bg-dark rounded-lg p-1">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Describe your game idea..."
            className="flex-1 bg-transparent px-3 py-2 text-vibe-text placeholder-vibe-text-muted focus:outline-none"
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading}
            className="p-2 rounded-md bg-vibe-primary text-white disabled:bg-vibe-bg-dark disabled:text-vibe-text-muted hover:bg-opacity-80 transition-colors"
          >
            <Icon name="send" className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
};
