import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Voice, TtsGeneration } from '../types';
import { useGoogleAuth } from '../contexts/GoogleAuthContext';
import * as dataService from '../services/dataService';
import { uploadTtsAudio } from '../services/supabaseService';
import { LoadingIndicator } from './LoadingIndicator';
import { SoundWaveIcon, PlayIcon, PauseIcon, DownloadIcon, SpeakerIcon, ClipboardEditIcon, CopyIcon } from './icons';

type Tab = 'studio' | 'history';

const TTSStudioView: React.FC = () => {
    // General State
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<Tab>('studio');
    
    // Generator State
    const [text, setText] = useState('Hello, welcome to the Eburon AI Text-to-Speech studio.');
    const [voices, setVoices] = useState<Voice[]>([]);
    const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);

    // History State
    const [generations, setGenerations] = useState<TtsGeneration[]>([]);
    const [isLoadingData, setIsLoadingData] = useState(true);

    // Audio Playback State
    const [playingId, setPlayingId] = useState<string | null>(null);
    const audioRef = useRef<HTMLAudioElement>(new Audio());
    const { user } = useGoogleAuth();
    
    const [copyStatus, setCopyStatus] = useState<Record<string, boolean>>({});

    const loadInitialData = useCallback(async () => {
        setIsLoadingData(true);
        setError(null);
        try {
            const [fetchedVoices, fetchedGenerations] = await Promise.all([
                dataService.getVoices(),
                dataService.getTtsGenerations()
            ]);
            
            setVoices(fetchedVoices);

            if (fetchedVoices.length > 0) {
                const aylaVoice = fetchedVoices.find(v => v.name === 'Eburon Ayla');
                setSelectedVoiceId(aylaVoice?.id || fetchedVoices[0].id);
            }
            setGenerations(fetchedGenerations);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoadingData(false);
        }
    }, []);

    useEffect(() => {
        loadInitialData();
    }, [loadInitialData]);
    
    useEffect(() => {
        const audio = audioRef.current;
        const handleEnded = () => setPlayingId(null);
        audio.addEventListener('ended', handleEnded);
        return () => audio.removeEventListener('ended', handleEnded);
    }, []);

    const handlePlayPause = (id: string, url: string) => {
        const audio = audioRef.current;
        if (playingId === id) {
            audio.pause();
            setPlayingId(null);
        } else {
            audio.src = url;
            audio.play().catch(e => {
                setError("Audio playback failed. The audio URL might be expired if it's from an old session.");
                console.error(e);
            });
            setPlayingId(id);
        }
    };

    const handleGenerate = async () => {
        if (!text.trim() || !selectedVoiceId) {
            setError("Please enter some text and select a voice.");
            return;
        }

        // Automatically wrap plain text in SSML for better synthesis quality from the API.
        const textToGenerate = text.trim().startsWith('<speak>') ? text : `<speak>${text}</speak>`;

        if (textToGenerate.length > 200) {
            setError("Input text is too long for sample generation (max 200 characters).");
            return;
        }
        setIsGenerating(true);
        setError(null);
        setGeneratedAudioUrl(null);
        if (playingId) {
            audioRef.current.pause();
            setPlayingId(null);
        }

        try {
            const audioBlob = await dataService.generateTts(textToGenerate, selectedVoiceId);
            const permanentUrl = await uploadTtsAudio(audioBlob);
            setGeneratedAudioUrl(permanentUrl);
            
            const newGeneration = await dataService.saveTtsGeneration({
                input_text: text, // Save original user input
                audio_url: permanentUrl,
                voice_id: selectedVoiceId,
                user_id: user?.id,
            });
            setGenerations(prev => [newGeneration, ...prev]);

        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsGenerating(false);
        }
    };
    
    const handleUseAndEdit = (textToUse: string) => {
        setText(textToUse);
        setActiveTab('studio');
    };
    
    const handleCopyText = (id: string, textToCopy: string) => {
        navigator.clipboard.writeText(textToCopy);
        setCopyStatus(prev => ({ ...prev, [id]: true }));
        setTimeout(() => {
            setCopyStatus(prev => ({ ...prev, [id]: false }));
        }, 2000);
    };
    
    const TabButton: React.FC<{ tabId: Tab; label: string }> = ({ tabId, label }) => (
        <button
            onClick={() => setActiveTab(tabId)}
            className={`px-4 py-3 text-sm font-semibold transition-colors duration-200 focus:outline-none ${
                activeTab === tabId
                ? 'text-eburon-accent border-b-2 border-eburon-accent'
                : 'text-eburon-fg/60 hover:text-eburon-fg border-b-2 border-transparent'
            }`}
        >
            {label}
        </button>
    );

    return (
        <div className="p-8 h-full flex flex-col">
            <div className="mb-4">
                <h1 className="text-3xl font-bold text-eburon-fg">TTS Studio</h1>
                <p className="text-eburon-fg/70">Generate speech from text using SSML for advanced control.</p>
            </div>
            
            {error && <div className="p-4 mb-4 text-center text-red-400 bg-red-900/50 border border-red-500 rounded-lg">{error}</div>}

            <div className="border-b border-eburon-border mb-6">
                <nav className="flex gap-4">
                    <TabButton tabId="studio" label="Studio" />
                    <TabButton tabId="history" label="History" />
                </nav>
            </div>
            
            <div className="flex-grow overflow-y-auto">
                 {activeTab === 'studio' && (
                    <div className="w-full max-w-4xl mx-auto space-y-6">
                        <div className="bg-eburon-panel border border-eburon-border rounded-xl flex flex-col p-6 gap-4 min-h-[500px]">
                            <h2 className="text-xl font-semibold text-eburon-fg">Create Speech</h2>
                            <div className="flex-grow flex flex-col min-h-[300px]">
                                <textarea
                                    value={text}
                                    onChange={(e) => setText(e.target.value)}
                                    disabled={isGenerating}
                                    placeholder="Enter text to generate speech..."
                                    className="w-full flex-grow bg-eburon-bg border border-eburon-border rounded-xl p-4 focus:outline-none focus:ring-2 focus:ring-eburon-accent text-lg font-mono resize-none text-eburon-fg"
                                />
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end pt-4 border-t border-eburon-border">
                                <div>
                                    <label htmlFor="voice-select" className="block text-sm font-medium text-eburon-fg/80 mb-1">Voice</label>
                                    <select
                                        id="voice-select"
                                        value={selectedVoiceId}
                                        onChange={(e) => setSelectedVoiceId(e.target.value)}
                                        disabled={isGenerating || voices.length === 0}
                                        className="w-full bg-eburon-bg border border-eburon-border rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                                    >
                                        {voices.map(voice => (
                                            <option key={voice.id} value={voice.id}>{voice.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <button
                                    onClick={handleGenerate}
                                    disabled={isGenerating || !text.trim() || !selectedVoiceId}
                                    className="w-full bg-eburon-accent hover:bg-eburon-accent-dark text-white font-bold py-3 px-6 rounded-lg transition-colors duration-150 flex items-center justify-center gap-2 disabled:bg-gray-600 disabled:cursor-not-allowed"
                                >
                                    {isGenerating ? (
                                        <>
                                            <div className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin"></div>
                                            <span>Generating...</span>
                                        </>
                                    ) : (
                                        <>
                                            <SoundWaveIcon className="w-5 h-5" />
                                            <span>Generate Audio</span>
                                        </>
                                    )}
                                </button>
                            </div>
                            
                            {generatedAudioUrl && (
                                <div className="mt-2 bg-eburon-bg p-3 rounded-lg flex items-center gap-3 border border-eburon-border animate-fade-in">
                                    <button onClick={() => handlePlayPause('latest_generation', generatedAudioUrl)} className="p-3 text-eburon-accent hover:bg-eburon-panel rounded-full">
                                        {playingId === 'latest_generation' ? <PauseIcon className="w-6 h-6"/> : <PlayIcon className="w-6 h-6"/>}
                                    </button>
                                    <div className="flex-grow text-sm text-eburon-fg/80">
                                        Latest Generation
                                    </div>
                                    <a href={generatedAudioUrl} download={`eburon-tts-${Date.now()}.wav`} className="p-3 text-eburon-fg/70 hover:text-eburon-fg hover:bg-eburon-panel rounded-full">
                                        <DownloadIcon className="w-6 h-6"/>
                                    </a>
                                </div>
                            )}
                        </div>
                    </div>
                 )}
                 {activeTab === 'history' && (
                     <div className="bg-eburon-panel border border-eburon-border rounded-xl flex flex-col max-w-4xl mx-auto">
                        <div className="flex-grow p-6">
                            {isLoadingData ? (
                                <LoadingIndicator text="Loading history..." />
                            ) : generations.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-center text-eburon-fg/60 py-16">
                                    <SpeakerIcon className="w-12 h-12 mb-2" />
                                    <p>No generations yet.</p>
                                    <p className="text-sm">Your generated audio will appear here.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {generations.map(gen => (
                                        <div key={gen.id} className="bg-eburon-bg border border-eburon-border rounded-xl p-4 flex flex-col gap-3">
                                            <pre className="w-full bg-eburon-panel border border-eburon-border rounded-md p-2 font-mono text-sm max-h-24 overflow-auto"><code className="whitespace-pre-wrap">{gen.input_text}</code></pre>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1">
                                                    <button onClick={() => handlePlayPause(gen.id, gen.audio_url)} className="p-2 text-eburon-accent hover:bg-eburon-panel rounded-full" title="Play/Pause">
                                                        {playingId === gen.id ? <PauseIcon className="w-5 h-5"/> : <PlayIcon className="w-5 h-5"/>}
                                                    </button>
                                                    <a href={gen.audio_url} download={`eburon-tts-${gen.id}.wav`} className="p-2 text-eburon-fg/70 hover:text-eburon-fg hover:bg-eburon-panel rounded-full" title="Download">
                                                        <DownloadIcon className="w-5 h-5"/>
                                                    </a>
                                                </div>
                                                <p className="text-xs text-eburon-fg/60">{new Date(gen.created_at).toLocaleString()}</p>
                                                <div className="flex items-center gap-2">
                                                    <button onClick={() => handleCopyText(gen.id, gen.input_text)} className="flex items-center gap-2 text-sm py-1.5 px-3 rounded-md bg-eburon-border/50 hover:bg-eburon-border transition-colors text-eburon-fg/80">
                                                        <CopyIcon className="w-4 h-4" />
                                                        {copyStatus[gen.id] ? 'Copied!' : 'Copy'}
                                                    </button>
                                                    <button onClick={() => handleUseAndEdit(gen.input_text)} className="flex items-center gap-2 text-sm py-1.5 px-3 rounded-md bg-eburon-accent/20 hover:bg-eburon-accent/40 transition-colors text-eburon-accent font-semibold">
                                                        <ClipboardEditIcon className="w-4 h-4" />
                                                        Use & Edit
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                 )}
            </div>
        </div>
    );
};

export default TTSStudioView;
