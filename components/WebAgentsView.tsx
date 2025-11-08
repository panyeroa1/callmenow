import React, { useMemo, useState } from 'react';
import { WEB_AGENTS } from '../data/webAgents';
import { WebAgent } from '../types';
import { authorizeWebAgentCall, updateWebAgent } from '../services/blandAiService';
import { SearchIcon, PhoneIcon, GlobeIcon, EditIcon } from './icons';
import { EditWebAgentModal } from './EditWebAgentModal';

type CallState = 'idle' | 'connecting' | 'connected' | 'error';

const getVoiceLabel = (agent: WebAgent) => agent.voice || 'Default Voice';

const WebAgentsView: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null);
  const [status, setStatus] = useState<CallState>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editingAgent, setEditingAgent] = useState<WebAgent | null>(null);
  const [agents, setAgents] = useState<WebAgent[]>(WEB_AGENTS);

  const handleUpdateAgent = async (updatedAgent: WebAgent) => {
    try {
      await updateWebAgent(updatedAgent.agent_id, updatedAgent);
      setAgents(prevAgents => 
        prevAgents.map(agent => 
          agent.agent_id === updatedAgent.agent_id ? updatedAgent : agent
        )
      );
      setEditingAgent(null);
    } catch (error: any) {
      // The modal will display its own error, but we can also log it here.
      console.error("Failed to update agent:", error);
      // Optionally, you could show a toast notification here.
    }
  };

  const filteredAgents = useMemo(() => {
    const term = searchTerm.toLowerCase();
    if (!term) return agents;
    return agents.filter(agent =>
      agent.agent_id.toLowerCase().includes(term) ||
      (agent.voice || '').toLowerCase().includes(term) ||
      agent.prompt.toLowerCase().includes(term) ||
      agent.model.toLowerCase().includes(term)
    );
  }, [searchTerm]);

  const handleCall = async (agent: WebAgent) => {
    setActiveAgentId(agent.agent_id);
    setStatus('connecting');
    setStatusMessage('Connecting to web agent...');
    try {
      const result = await authorizeWebAgentCall(agent.agent_id);
      const sessionUrl = result.url || result.socket_url || (result.token ? `https://web.bland.ai/?token=${result.token}` : null);
      if (sessionUrl) {
        window.open(sessionUrl, '_blank', 'noopener,noreferrer');
        setStatus('connected');
        setStatusMessage('Web session opened in a new tab.');
      } else if (result.token) {
        setStatus('connected');
        setStatusMessage('Session authorized. Use the returned token to connect.');
      } else {
        throw new Error('Authorization succeeded but no session info was returned.');
      }
    } catch (error: any) {
      setStatus('error');
      setStatusMessage(error.message || 'The web agent could not be reached.');
    } finally {
      setTimeout(() => {
        setStatus('idle');
        setActiveAgentId(null);
      }, 4000);
    }
  };

  return (
    <>
    <div className="h-full flex flex-col bg-eburon-bg text-eburon-fg">
      <header className="p-6 border-b border-eburon-border flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <GlobeIcon className="w-8 h-8 text-eburon-accent" />
          <div>
            <h1 className="text-2xl font-bold">Web Agents Dialer</h1>
            <p className="text-eburon-fg/70 text-sm">Web-call any published agent instantly—no pstn required.</p>
          </div>
        </div>
        <div className="relative max-w-xl">
          <SearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-eburon-fg/50" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by agent ID, model, voice, or description..."
            className="w-full bg-eburon-panel border border-eburon-border rounded-lg pl-11 pr-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
          />
        </div>
        {statusMessage && (
          <div
            className={`text-sm px-3 py-2 rounded-lg w-fit ${
              status === 'error'
                ? 'bg-red-500/10 text-red-300 border border-red-400/40'
                : 'bg-eburon-accent/10 text-eburon-accent border border-eburon-accent/40'
            }`}
          >
            {statusMessage}
          </div>
        )}
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        {filteredAgents.length === 0 ? (
          <div className="h-full w-full flex items-center justify-center text-eburon-fg/60">
            No agents match “{searchTerm}”.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredAgents.map(agent => {
              const isActive = activeAgentId === agent.agent_id;
              return (
                <div
                  key={agent.agent_id}
                  className="bg-eburon-panel border border-eburon-border rounded-2xl p-6 flex flex-col gap-4 hover:border-eburon-accent/60 transition-colors"
                >
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <p className="text-xs text-eburon-fg/60">Agent ID</p>
                      <p className="font-mono text-sm break-all">{agent.agent_id}</p>
                    </div>
                    <span className="text-xs px-2 py-1 rounded-full bg-eburon-bg text-eburon-fg/70">
                      {new Date(agent.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm text-eburon-fg/60">Voice</p>
                    <p className="font-semibold">{getVoiceLabel(agent)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-eburon-fg/60">Model</p>
                    <p className="font-semibold uppercase">{agent.model}</p>
                  </div>
                  <p className="text-sm text-eburon-fg/70 line-clamp-3">{agent.prompt}</p>
                  <div className="mt-auto flex items-center gap-2">
                    <button
                      onClick={() => handleCall(agent)}
                      disabled={status === 'connecting' && isActive}
                      className={`flex-grow flex items-center justify-center gap-2 rounded-xl py-3 font-semibold transition-colors ${
                        isActive
                          ? 'bg-eburon-bg text-eburon-fg/60 border border-eburon-border'
                          : 'bg-eburon-accent hover:bg-eburon-accent-dark text-white'
                      }`}
                      aria-label={`Start web call with agent ${agent.agent_id}`}
                    >
                      <PhoneIcon className="w-5 h-5" />
                      {isActive && status === 'connecting' ? 'Connecting...' : 'Start Web Call'}
                    </button>
                    <button
                      onClick={() => setEditingAgent(agent)}
                      className="p-3 rounded-xl bg-eburon-bg hover:bg-eburon-border border border-eburon-border transition-colors"
                      aria-label={`Edit agent ${agent.agent_id}`}
                    >
                      <EditIcon className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
    {editingAgent && (
      <EditWebAgentModal 
        agent={editingAgent}
        onSave={handleUpdateAgent}
        onClose={() => setEditingAgent(null)}
      />
    )}
    </>
  );
};

export default WebAgentsView;
