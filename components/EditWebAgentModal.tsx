import React, { useState, useEffect } from 'react';
import { WebAgent } from '../types';
import { SaveIcon, XIcon } from './icons';

interface EditWebAgentModalProps {
  agent: WebAgent;
  onSave: (updatedAgent: WebAgent) => Promise<void>;
  onClose: () => void;
}

export const EditWebAgentModal: React.FC<EditWebAgentModalProps> = ({ agent, onSave, onClose }) => {
    const [formData, setFormData] = useState<Partial<WebAgent>>(agent);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setFormData(agent);
    }, [agent]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        const isNumber = type === 'number';
        setFormData(prev => ({ ...prev, [name]: isNumber ? Number(value) : value }));
    };

    const handleJsonChange = (name: keyof WebAgent, value: string) => {
        try {
            const parsed = JSON.parse(value);
            setFormData(prev => ({ ...prev, [name]: parsed }));
            setError(null);
        } catch (e) {
            setError(`Invalid JSON for ${name}.`);
        }
    };

    const handleSave = async () => {
        setIsSaving(true);
        setError(null);
        try {
            await onSave({ ...agent, ...formData });
            onClose();
        } catch (err: any) {
            setError(err.message || 'Failed to save agent settings.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div 
            className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
            onClick={onClose}
        >
            <div 
                className="bg-eburon-panel/90 backdrop-blur-xl border border-eburon-border/50 rounded-xl w-full max-w-3xl shadow-2xl flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                <header className="p-4 border-b border-eburon-border/50 flex justify-between items-center flex-shrink-0">
                    <h2 className="text-xl font-bold text-eburon-fg">Edit Agent: <span className="font-mono text-lg">{agent.agent_id}</span></h2>
                    <button onClick={onClose} className="p-2 rounded-full hover:bg-white/10">
                        <XIcon className="w-5 h-5" />
                    </button>
                </header>

                <main className="p-6 space-y-4 overflow-y-auto flex-grow">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="prompt" className="block text-sm font-medium text-eburon-fg/80 mb-1">Prompt</label>
                            <textarea
                                id="prompt"
                                name="prompt"
                                value={formData.prompt || ''}
                                onChange={handleChange}
                                rows={5}
                                className="w-full bg-eburon-bg/70 border border-eburon-border/50 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                            />
                        </div>
                        <div>
                            <label htmlFor="first_sentence" className="block text-sm font-medium text-eburon-fg/80 mb-1">First Sentence</label>
                            <textarea
                                id="first_sentence"
                                name="first_sentence"
                                value={formData.first_sentence || ''}
                                onChange={handleChange}
                                rows={5}
                                className="w-full bg-eburon-bg/70 border border-eburon-border/50 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div>
                            <label htmlFor="voice" className="block text-sm font-medium text-eburon-fg/80 mb-1">Voice</label>
                            <input
                                type="text"
                                id="voice"
                                name="voice"
                                value={formData.voice || ''}
                                onChange={handleChange}
                                className="w-full bg-eburon-bg/70 border border-eburon-border/50 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                            />
                        </div>
                        <div>
                            <label htmlFor="model" className="block text-sm font-medium text-eburon-fg/80 mb-1">Model</label>
                            <select
                                id="model"
                                name="model"
                                value={formData.model || 'base'}
                                onChange={handleChange}
                                className="w-full bg-eburon-bg/70 border border-eburon-border/50 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                            >
                                <option value="base">Base</option>
                                <option value="turbo">Turbo</option>
                                <option value="enhanced">Enhanced</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="language" className="block text-sm font-medium text-eburon-fg/80 mb-1">Language</label>
                            <input
                                type="text"
                                id="language"
                                name="language"
                                value={formData.language || 'ENG'}
                                onChange={handleChange}
                                className="w-full bg-eburon-bg/70 border border-eburon-border/50 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                            />
                        </div>
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="interruption_threshold" className="block text-sm font-medium text-eburon-fg/80 mb-1">Interruption Threshold</label>
                            <input
                                type="number"
                                id="interruption_threshold"
                                name="interruption_threshold"
                                value={formData.interruption_threshold || 100}
                                onChange={handleChange}
                                className="w-full bg-eburon-bg/70 border border-eburon-border/50 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                            />
                        </div>
                        <div>
                            <label htmlFor="max_duration" className="block text-sm font-medium text-eburon-fg/80 mb-1">Max Duration (seconds)</label>
                            <input
                                type="number"
                                id="max_duration"
                                name="max_duration"
                                value={formData.max_duration || 30}
                                onChange={handleChange}
                                className="w-full bg-eburon-bg/70 border border-eburon-border/50 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                            />
                        </div>
                    </div>
                    <div>
                        <label htmlFor="webhook" className="block text-sm font-medium text-eburon-fg/80 mb-1">Webhook URL</label>
                        <input
                            type="text"
                            id="webhook"
                            name="webhook"
                            value={formData.webhook || ''}
                            onChange={handleChange}
                            className="w-full bg-eburon-bg/70 border border-eburon-border/50 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                        />
                    </div>
                    <div>
                        <label htmlFor="pathway_id" className="block text-sm font-medium text-eburon-fg/80 mb-1">Pathway ID</label>
                        <input
                            type="text"
                            id="pathway_id"
                            name="pathway_id"
                            value={formData.pathway_id || ''}
                            onChange={handleChange}
                            className="w-full bg-eburon-bg/70 border border-eburon-border/50 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                        />
                    </div>
                </main>
                
                {error && <p className="text-red-400 text-sm px-6 pb-4">{error}</p>}

                <footer className="p-4 border-t border-eburon-border/50 flex justify-end gap-3 flex-shrink-0">
                    <button 
                        type="button"
                        onClick={onClose}
                        className="font-bold py-2 px-4 rounded-lg bg-eburon-border hover:bg-white/10 text-white"
                    >
                        Cancel
                    </button>
                    <button 
                        type="button"
                        onClick={handleSave} 
                        disabled={isSaving}
                        className="font-bold py-2 px-4 rounded-lg flex items-center gap-2 transition-colors duration-200 bg-eburon-accent hover:bg-eburon-accent-dark text-white disabled:bg-gray-500"
                    >
                        {isSaving ? (
                            <div className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin"></div>
                        ) : (
                            <SaveIcon className="w-5 h-5" />
                        )}
                        <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                </footer>
            </div>
        </div>
    );
};
