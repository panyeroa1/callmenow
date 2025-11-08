import React, { Suspense } from 'react';
import { ActiveView, Template } from '../types';
import { LoadingIndicator } from './LoadingIndicator';

// Lazy load the main view components
const ChatbotView = React.lazy(() => import('./ChatbotView'));
const AgentsView = React.lazy(() => import('./AgentsView'));
const VoicesView = React.lazy(() => import('./VoicesView'));
const CallLogsView = React.lazy(() => import('./CallLogsView'));
const TTSStudioView = React.lazy(() => import('./TTSStudioView'));
const CrmView = React.lazy(() => import('./CrmView'));
const WebAgentsView = React.lazy(() => import('./WebAgentsView'));


interface CenterPanelProps {
  activeView: ActiveView;
  setGeneratedAppHtml: (html: string | null) => void;
  onTogglePreview: () => void;
}

export const CenterPanel: React.FC<CenterPanelProps> = ({ 
  activeView, 
  setGeneratedAppHtml,
  onTogglePreview
}) => {
  const renderContent = () => {
    switch (activeView) {
      case ActiveView.Chatbot:
        return <ChatbotView setGeneratedAppHtml={setGeneratedAppHtml} onTogglePreview={onTogglePreview} />;
      case ActiveView.Agents:
        return <AgentsView />;
      case ActiveView.Crm:
        return <CrmView />;
      case ActiveView.Voices:
        return <VoicesView />;
      case ActiveView.CallLogs:
        return <CallLogsView />;
      case ActiveView.TTSStudio:
        return <TTSStudioView />;
      case ActiveView.WebAgents:
        return <WebAgentsView />;
      default:
        return <CallLogsView />;
    }
  };

  return (
    <main className="flex-1 bg-transparent md:py-6 md:pr-6 h-screen">
      <div className="h-full w-full bg-eburon-panel/50 backdrop-blur-xl border border-eburon-border/30 rounded-2xl overflow-hidden flex flex-col shadow-2xl shadow-black/30">
        <Suspense fallback={<LoadingIndicator text={`Loading ${activeView}...`} />}>
          {renderContent()}
        </Suspense>
      </div>
    </main>
  );
};
