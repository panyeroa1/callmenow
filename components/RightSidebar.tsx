import React, { Suspense } from 'react';
import { IphoneSimulator } from './IphoneSimulator';
import { ChevronRightIcon } from './icons';
import { ActiveView } from '../types';
import { LoadingIndicator } from './LoadingIndicator';

const SimulatorView = React.lazy(() => import('./SimulatorView'));

interface RightSidebarProps {
  isCollapsed: boolean;
  setIsCollapsed: (isCollapsed: boolean) => void;
  activeView: ActiveView;
  generatedAppHtml: string | null;
  onToggleWebDemo: () => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({ isCollapsed, setIsCollapsed, activeView, generatedAppHtml, onToggleWebDemo }) => {
  
  const isChatbotPreview = activeView === ActiveView.Chatbot && generatedAppHtml;

  return (
    <div className={`relative bg-eburon-panel/60 backdrop-blur-xl border-l border-eburon-border/30 flex flex-col items-center justify-center transition-all duration-300 ease-in-out ${isCollapsed ? 'w-20' : 'w-[420px]'}`}>
       <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className={`absolute top-5 p-2 rounded-full bg-eburon-bg/80 border border-eburon-border/50 hover:bg-eburon-accent text-eburon-fg z-10 transition-all duration-300 ${isCollapsed ? 'left-1/2 -translate-x-1/2' : 'left-0 translate-x-1/2'}`}
        aria-label={isCollapsed ? "Expand dialer" : "Collapse dialer"}
      >
        <ChevronRightIcon className={`w-6 h-6 transition-transform duration-300 ${isCollapsed ? 'rotate-180' : 'rotate-0'}`} />
      </button>
      
      {!isCollapsed && (
        <IphoneSimulator 
          previewHtml={isChatbotPreview ? generatedAppHtml : null}
        >
          {isChatbotPreview ? null : (
            <Suspense fallback={<LoadingIndicator text="Loading Simulator..." />}>
              <SimulatorView onToggleWebDemo={onToggleWebDemo} />
            </Suspense>
          )}
        </IphoneSimulator>
      )}
      
      {isCollapsed && (
          <div className="transform -rotate-90 whitespace-nowrap text-eburon-fg/50 font-semibold tracking-widest">
              SIMULATOR
          </div>
      )}
    </div>
  );
};
