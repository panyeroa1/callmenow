import React from 'react';
import { NAV_ITEMS } from '../constants';
import { ActiveView } from '../types';
import { ChevronLeftIcon, MessageCircleIcon, MoonIcon, SunIcon } from './icons';

interface LeftSidebarProps {
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  isCollapsed: boolean;
  setIsCollapsed: (isCollapsed: boolean) => void;
  onOpenFeedback: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({ 
    activeView, 
    setActiveView, 
    isCollapsed, 
    setIsCollapsed, 
    onOpenFeedback,
    theme,
    onToggleTheme 
}) => {
  return (
    <aside className={`relative bg-eburon-panel/60 backdrop-blur-xl border-r border-eburon-border/30 flex flex-col transition-all duration-300 ease-in-out ${isCollapsed ? 'w-20' : 'w-64'}`}>
      <div className={`flex items-center p-4 h-[73px] border-b border-eburon-border/50 ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
        {!isCollapsed && (
            <div className="flex items-center gap-2">
                <img src="https://eburon.ai/assets/icon-eburon.png" alt="Eburon Logo" className="h-8 w-8" />
                <h1 className="text-xl font-bold text-eburon-fg">Eburon<span className="text-eburon-accent">.ai</span></h1>
            </div>
        )}
      </div>
      
       <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`absolute top-5 p-2 rounded-full bg-eburon-bg/80 border border-eburon-border/50 hover:bg-eburon-accent text-eburon-fg z-10 transition-all duration-300 ${isCollapsed ? 'right-1/2 translate-x-1/2' : 'right-0 -translate-x-1/2'}`}
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <ChevronLeftIcon className={`w-5 h-5 transition-transform duration-300 ${isCollapsed ? 'rotate-180' : 'rotate-0'}`} />
        </button>

      <nav className="flex-grow p-4 space-y-2">
        {NAV_ITEMS.map(item => (
          <button
            key={item.id}
            onClick={() => setActiveView(item.id)}
            className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors duration-200 ${
              activeView === item.id 
                ? 'bg-eburon-accent text-white shadow-lg shadow-eburon-accent/30' 
                : 'text-eburon-fg/80 hover:bg-white/10 dark:hover:bg-black/10'
            } ${isCollapsed ? 'justify-center' : ''}`}
            title={isCollapsed ? item.label : ''}
          >
            <item.icon className="w-6 h-6 flex-shrink-0" />
            {!isCollapsed && <span className="font-semibold">{item.label}</span>}
          </button>
        ))}
      </nav>

      <div className="p-4 space-y-2 border-t border-eburon-border/50">
         <button
            onClick={onOpenFeedback}
            className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors duration-200 text-eburon-fg/80 hover:bg-white/10 dark:hover:bg-black/10 ${isCollapsed ? 'justify-center' : ''}`}
            title={isCollapsed ? 'Submit Feedback' : ''}
          >
            <MessageCircleIcon className="w-6 h-6 flex-shrink-0" />
            {!isCollapsed && <span className="font-semibold">Feedback</span>}
          </button>
          
          <div className={`w-full flex items-center gap-3 p-3 rounded-lg text-left ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
                <button
                    onClick={onToggleTheme}
                    className="p-2 rounded-lg text-eburon-fg/80 hover:bg-white/10 dark:hover:bg-black/10"
                    title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                >
                    {theme === 'dark' ? <SunIcon className="w-6 h-6" /> : <MoonIcon className="w-6 h-6" />}
                </button>
                {!isCollapsed && (
                    <div className="text-right">
                        <p className="font-semibold text-sm">Eburon Studio</p>
                        <p className="text-xs text-eburon-fg/60">v1.0.0</p>
                    </div>
                )}
            </div>
      </div>
    </aside>
  );
};