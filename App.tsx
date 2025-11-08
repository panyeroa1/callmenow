import React, { useState, useEffect, Suspense, useCallback } from 'react';
import { LeftSidebar } from './components/LeftSidebar';
import { CenterPanel } from './components/CenterPanel';
import { RightSidebar } from './components/RightSidebar';
import { ActiveView, Template } from './types';
import { initializeDataLayer } from './services/dataService';
import { LoadingIndicator } from './components/LoadingIndicator';
import { CallProvider } from './contexts/CallContext';
import { GlobalCallIndicator } from './components/GlobalCallIndicator';
import FeedbackModal from './components/FeedbackModal';
import { useIsMobile } from './hooks/useIsMobile';
import { CrmProvider } from './contexts/CrmContext';
import { GoogleAuthProvider } from './contexts/GoogleAuthContext';
import { XIcon } from './components/icons';
import { DialerAgentProvider } from './contexts/DialerAgentContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Auth from './components/Auth';

const MobileApp = React.lazy(() => import('./components/MobileApp'));
const WebDemoView = React.lazy(() => import('./components/WebDemoView'));

type Theme = 'light' | 'dark';

function AppContent() {
  const { session, loading } = useAuth();
  const [activeView, setActiveView] = useState<ActiveView>(ActiveView.CallLogs);
  const [isLeftSidebarCollapsed, setIsLeftSidebarCollapsed] = useState(false);
  const [isRightSidebarCollapsed, setIsRightSidebarCollapsed] = useState(false);
  const [isDataLayerInitialized, setIsDataLayerInitialized] = useState(false);
  const [generatedAppHtml, setGeneratedAppHtml] = useState<string | null>(null);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false);
  
  const [isWebDemoOpen, setIsWebDemoOpen] = useState(false);
  const [webDemoTemplate, setWebDemoTemplate] = useState<Template | null>(null);
  const [isLoadingWebDemoTemplate, setIsLoadingWebDemoTemplate] = useState(false);
  
  const [theme, setTheme] = useState<Theme>('dark');

  const isMobile = useIsMobile();
  const isTablet = useIsMobile(1024); // Breakpoint for tablets

  useEffect(() => {
    const init = async () => {
      await initializeDataLayer();
      setIsDataLayerInitialized(true);
    };
    init();
  }, []);
  
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);
  
  useEffect(() => {
    // Automatically collapse sidebars on tablet screens for a better responsive layout
    if (isTablet) {
      setIsLeftSidebarCollapsed(true);
      setIsRightSidebarCollapsed(true);
    }
  }, [isTablet]);
  
  const handleTogglePreview = () => {
    setIsPreviewExpanded(prev => !prev);
  };

  const handleToggleWebDemo = useCallback(async () => {
    if (isWebDemoOpen) {
      setIsWebDemoOpen(false);
      return;
    }

    setIsWebDemoOpen(true);
    if (!webDemoTemplate) {
      setIsLoadingWebDemoTemplate(true);
      try {
        const response = await fetch('/web-demo-agent.json');
        if (!response.ok) throw new Error('Failed to load demo agent.');
        const templateData: Template = await response.json();
        setWebDemoTemplate(templateData);
      } catch (error) {
        console.error("Web Agent Demo template not found!", error);
        alert("Could not load Web Agent Demo.");
        setIsWebDemoOpen(false);
      } finally {
        setIsLoadingWebDemoTemplate(false);
      }
    }
  }, [isWebDemoOpen, webDemoTemplate]);

  if (loading) {
    return <LoadingIndicator text="Loading..." size="large" />;
  }

  if (!session) {
    return <Auth />;
  }

  if (!isDataLayerInitialized) {
    return (
      <LoadingIndicator text="Initializing Eburon Studio..." size="large" />
    );
  }

  if (isPreviewExpanded && generatedAppHtml) {
    return (
      <div className="fixed inset-0 bg-eburon-bg z-[100]">
        <iframe
          srcDoc={generatedAppHtml}
          className="w-full h-full border-none"
          title="Live App Preview"
          sandbox="allow-scripts allow-same-origin"
        />
        <button
          onClick={() => setIsPreviewExpanded(false)}
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-eburon-panel/50 backdrop-blur-sm border border-eburon-border hover:bg-red-500 text-eburon-fg transition-colors"
          aria-label="Close live preview"
        >
          <XIcon className="w-6 h-6" />
        </button>
      </div>
    );
  }

  const mainContent = (
      <Suspense fallback={<LoadingIndicator text="Loading Mobile Experience..." size="large" />}>
        <MobileApp />
      </Suspense>
  );

  if (isMobile) {
    return (
      <GoogleAuthProvider>
        <CrmProvider>
          <DialerAgentProvider>
            {mainContent}
          </DialerAgentProvider>
        </CrmProvider>
      </GoogleAuthProvider>
    );
  }

  return (
    <GoogleAuthProvider>
      <CrmProvider>
        <DialerAgentProvider>
          <CallProvider activeView={activeView}>
            {isWebDemoOpen && (
              <Suspense fallback={<LoadingIndicator text="Loading Web Demo..." size="large" />}>
                {isLoadingWebDemoTemplate ? (
                  <LoadingIndicator text="Loading Demo Environment..." size="large" />
                ) : webDemoTemplate ? (
                  <WebDemoView template={webDemoTemplate} onEndDemo={() => setIsWebDemoOpen(false)} />
                ) : null}
              </Suspense>
            )}
            <div className="min-h-screen w-full flex bg-transparent text-eburon-fg">
              <LeftSidebar 
                activeView={activeView}
                setActiveView={setActiveView}
                isCollapsed={isLeftSidebarCollapsed}
                setIsCollapsed={setIsLeftSidebarCollapsed}
                onOpenFeedback={() => setIsFeedbackModalOpen(true)}
                theme={theme}
                onToggleTheme={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
              />
              <CenterPanel 
                activeView={activeView} 
                setGeneratedAppHtml={setGeneratedAppHtml}
                onTogglePreview={handleTogglePreview}
              />
              <RightSidebar
                isCollapsed={isRightSidebarCollapsed}
                setIsCollapsed={setIsRightSidebarCollapsed}
                activeView={activeView}
                generatedAppHtml={generatedAppHtml}
                onToggleWebDemo={handleToggleWebDemo}
              />
              <GlobalCallIndicator 
                  isRightSidebarCollapsed={isRightSidebarCollapsed} 
                  setIsRightSidebarCollapsed={setIsRightSidebarCollapsed} 
              />
              {isFeedbackModalOpen && <FeedbackModal onClose={() => setIsFeedbackModalOpen(false)} />}
            </div>
          </CallProvider>
        </DialerAgentProvider>
      </CrmProvider>
    </GoogleAuthProvider>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
