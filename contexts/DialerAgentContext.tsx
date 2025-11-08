import React, { createContext, useState, useContext, ReactNode, useEffect, useCallback } from 'react';
import { Agent } from '../types';
import * as dataService from '../services/dataService';

interface DialerAgentContextType {
  activeAgent: Agent | null;
  setActiveAgent: (agent: Agent) => void;
  isLoading: boolean;
}

const DialerAgentContext = createContext<DialerAgentContextType | undefined>(undefined);

export const useDialerAgent = () => {
  const context = useContext(DialerAgentContext);
  if (!context) {
    throw new Error('useDialerAgent must be used within a DialerAgentProvider');
  }
  return context;
};

export const DialerAgentProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [activeAgent, setActiveAgent] = useState<Agent | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadDefaultAgent = async () => {
      setIsLoading(true);
      try {
        const agents = await dataService.getAgents();
        if (agents && agents.length > 0) {
          // The 'Ayla - Web Agent' is a template, not a saved agent. Find another suitable default.
          const defaultAgent = agents.find(a => a.name.toLowerCase().includes('ayla')) || agents[0];
          setActiveAgent(defaultAgent);
        }
      } catch (error) {
        console.error("Failed to load agents for dialer context:", error);
      } finally {
        setIsLoading(false);
      }
    };
    loadDefaultAgent();
  }, []);
  
  const handleSetActiveAgent = useCallback((agent: Agent) => {
    setActiveAgent(agent);
  }, []);

  const value = {
    activeAgent,
    setActiveAgent: handleSetActiveAgent,
    isLoading,
  };

  return <DialerAgentContext.Provider value={value}>{children}</DialerAgentContext.Provider>;
};
