import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { CallLog, TranscriptSegment } from '../types';
import { SearchIcon, PhoneIcon, UserIcon, AgentIcon, RefreshIcon, PlayIcon, PauseIcon, HistoryIcon, CalendarIcon, CopyIcon, ChevronLeftIcon, BrainCircuitIcon, DownloadIcon } from './icons';
import { LoadingIndicator } from './LoadingIndicator';
import * as dataService from '../services/dataService';
import { fetchRecording } from '../services/blandAiService';

const formatDuration = (seconds: number) => {
    if (isNaN(seconds) || seconds < 0) return '00:00';
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
};

const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    });
};

const CallDetailView: React.FC<{ call: CallLog, onBack: () => void }> = ({ call, onBack }) => {
    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [activeSegmentIndex, setActiveSegmentIndex] = useState<number>(-1);
    
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    
    const audioRef = useRef<HTMLAudioElement>(null);
    const transcriptContainerRef = useRef<HTMLDivElement>(null);
    
    const [copyStatus, setCopyStatus] = useState('Copy');
    const [copyUrlStatus, setCopyUrlStatus] = useState('Copy URL');
    const objectUrlRef = useRef<string | null>(null);
    const audioBlobRef = useRef<Blob | null>(null);

    const [diarizedTranscript, setDiarizedTranscript] = useState<TranscriptSegment[] | null>(null);
    const [analysis, setAnalysis] = useState<string | null>(null);
    const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
    const [analysisError, setAnalysisError] = useState<string | null>(null);

    const loadRecording = useCallback(async () => {
        setIsLoadingAudio(true);
        setError(null);

        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
        }
        setAudioUrl(null);
        audioBlobRef.current = null;

        if (call.duration < 1) {
            setError("No recording is available for this call (it was too short).");
            setIsLoadingAudio(false);
            return;
        }

        if (!call.recording_url) {
            setError("Recording URL is missing for this call.");
            setIsLoadingAudio(false);
            return;
        }
        
        try {
            const blob = await fetchRecording(call.recording_url);
            audioBlobRef.current = blob;
            const newUrl = URL.createObjectURL(blob);
            objectUrlRef.current = newUrl;
            setAudioUrl(newUrl);
        } catch (err: any) {
            setError(err.message || 'Failed to load audio recording.');
            console.error("Recording fetch error:", err);
        } finally {
            setIsLoadingAudio(false);
        }
    }, [call.recording_url, call.duration]);

    useEffect(() => {
        loadRecording();
        return () => {
            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
            }
        };
    }, [loadRecording]);
    
    const handleGenerateAnalysis = async () => {
        if (!audioBlobRef.current) {
            setAnalysisError("Audio data is not available to analyze.");
            return;
        }
        setIsAnalyzing(true);
        setAnalysisError(null);
        setDiarizedTranscript(null);
        setAnalysis(null);

        try {
            const audioFile = new File([audioBlobRef.current], `call_${call.call_id}.wav`, { type: audioBlobRef.current.type });
            const { transcript, analysis: generatedAnalysis } = await dataService.generateDiarizedTranscriptAndAnalysis(call.call_id, audioFile);
            setDiarizedTranscript(transcript);
            setAnalysis(generatedAnalysis);
        } catch (err: any) {
            setAnalysisError(err.message || "An unexpected error occurred during analysis.");
        } finally {
            setIsAnalyzing(false);
        }
    };

    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;
        
        const setAudioData = () => {
            if (isFinite(audio.duration)) setDuration(audio.duration);
            setCurrentTime(audio.currentTime);
        };
        
        const transcriptSource = diarizedTranscript || call.transcript;

        const handleTimeUpdate = () => {
            setCurrentTime(audio.currentTime);
            if (!transcriptSource) return;
            let newActiveIndex = -1;
            for (let i = transcriptSource.length - 1; i >= 0; i--) {
                if (audio.currentTime >= transcriptSource[i].start_time) {
                    newActiveIndex = i;
                    break;
                }
            }
            if (newActiveIndex !== activeSegmentIndex) {
                setActiveSegmentIndex(newActiveIndex);
            }
        };

        const handlePlay = () => setIsPlaying(true);
        const handlePause = () => setIsPlaying(false);

        audio.addEventListener('loadedmetadata', setAudioData);
        audio.addEventListener('canplay', setAudioData);
        audio.addEventListener('timeupdate', handleTimeUpdate);
        audio.addEventListener('play', handlePlay);
        audio.addEventListener('pause', handlePause);

        return () => {
            audio.removeEventListener('loadedmetadata', setAudioData);
            audio.removeEventListener('canplay', setAudioData);
            audio.removeEventListener('timeupdate', handleTimeUpdate);
            audio.removeEventListener('play', handlePlay);
            audio.removeEventListener('pause', handlePause);
        };
    }, [audioUrl, call.transcript, diarizedTranscript, activeSegmentIndex]);

    useEffect(() => {
        const activeElement = transcriptContainerRef.current?.children[activeSegmentIndex] as HTMLElement;
        if (activeElement) {
            activeElement.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
    }, [activeSegmentIndex]);

    const togglePlayPause = () => {
        if (!audioRef.current) return;
        if (isPlaying) {
            audioRef.current.pause();
        } else {
            audioRef.current.play().catch(e => setError("Playback failed."));
        }
    };

    const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
        const audio = audioRef.current;
        if (!audio || !isFinite(duration) || duration === 0) return;

        const progressBar = e.currentTarget;
        const rect = progressBar.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const width = rect.width;
        const seekTime = (clickX / width) * duration;
        audio.currentTime = seekTime;
    };

    const handleCopyTranscript = () => {
        const textToCopy = diarizedTranscript ? diarizedTranscript.map(s => `${s.user}: ${s.text}`).join('\n') : call.concatenated_transcript;
        if (textToCopy) {
            navigator.clipboard.writeText(textToCopy);
            setCopyStatus('Copied!');
            setTimeout(() => setCopyStatus('Copy'), 2000);
        }
    };

    const handleCopyUrl = () => {
        const endpointUrl = `https://api.bland.ai/v1/recordings/${call.call_id}`;
        navigator.clipboard.writeText(endpointUrl);
        setCopyUrlStatus('Copied!');
        setTimeout(() => setCopyUrlStatus('Copy URL'), 2000);
    };

    const handleDownload = () => {
        if (!audioUrl) return;
        const a = document.createElement('a');
        a.href = audioUrl;
        a.download = `recording_${call.call_id}.wav`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    const progressPercentage = (currentTime / duration) * 100 || 0;
    const transcriptToDisplay = diarizedTranscript || call.transcript;

    return (
        <div className="p-8 flex flex-col h-full bg-eburon-bg">
            {audioUrl && <audio ref={audioRef} src={audioUrl} className="hidden" />}
             <div className="flex items-start justify-between mb-6">
                 <button type="button" aria-label="Back to Logs" onClick={onBack} className="flex items-center gap-2 py-2 px-3 rounded-lg hover:bg-eburon-panel transition-colors -ml-3">
                    <ChevronLeftIcon className="w-5 h-5" />
                    <span className="font-semibold">Back to Logs</span>
                 </button>
            </div>
           
           <div className="max-w-4xl mx-auto w-full flex-grow flex flex-col">
                <div className="flex items-start justify-between mb-6">
                     <div>
                        <h2 className="text-3xl font-bold text-eburon-fg">{call.to}</h2>
                        <p className="text-sm text-eburon-fg/60">Call from {call.from}</p>
                     </div>
                </div>
                <div className="grid grid-cols-2 gap-4 mb-6 text-sm">
                    <div className="bg-eburon-panel p-3 rounded-lg flex items-center gap-3">
                        <CalendarIcon className="w-5 h-5 text-eburon-accent"/>
                        <div>
                            <p className="font-semibold text-eburon-fg/90">{formatDate(call.created_at).split(',')[0]}</p>
                            <p className="text-eburon-fg/60">{formatDate(call.created_at).split(',')[1]}</p>
                        </div>
                    </div>
                    <div className="bg-eburon-panel p-3 rounded-lg flex items-center gap-3">
                        <HistoryIcon className="w-5 h-5 text-eburon-accent"/>
                        <div>
                            <p className="font-semibold text-eburon-fg/90">{formatDuration(call.duration)}</p>
                            <p className="text-eburon-fg/60">Duration</p>
                        </div>
                    </div>
                </div>

                <div className="bg-eburon-panel p-4 rounded-xl mb-6">
                     {isLoadingAudio && <div className="h-14 flex items-center justify-center text-sm text-eburon-fg/60"><LoadingIndicator text="Loading Audio..." size="small" /></div>}
                     {error && (
                        <div className="h-14 bg-red-900/50 border border-red-500 text-red-300 rounded-lg flex items-center justify-between text-sm px-4">
                            <span>{error}</span>
                            <button type="button" aria-label="Retry loading audio" onClick={loadRecording} className="p-2 rounded-lg hover:bg-white/10" title="Retry loading audio">
                                <RefreshIcon className="w-5 h-5" />
                            </button>
                        </div>
                     )}
                     {!isLoadingAudio && !error && audioUrl && (
                        <div className="flex items-center gap-2">
                            <button type="button" aria-label={isPlaying ? 'Pause audio' : 'Play audio'} onClick={togglePlayPause} className="p-3 bg-eburon-accent text-white rounded-full hover:bg-eburon-accent-dark transition-colors">
                                {isPlaying ? <PauseIcon className="w-5 h-5"/> : <PlayIcon className="w-5 h-5"/>}
                            </button>
                            <div className="flex-grow flex items-center gap-3">
                                 <span className="text-xs font-mono text-eburon-fg/70">{formatDuration(currentTime)}</span>
                                 <div onClick={handleSeek} className="w-full h-2 bg-eburon-bg rounded-full cursor-pointer group">
                                    <div style={{width: `${progressPercentage}%`}} className="h-full bg-eburon-accent rounded-full relative">
                                        <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    </div>
                                 </div>
                                 <span className="text-xs font-mono text-eburon-fg/70">{formatDuration(duration)}</span>
                            </div>
                            <button
                                type="button"
                                aria-label="Download WAV"
                                onClick={handleDownload}
                                className="p-2.5 text-eburon-fg/70 hover:text-eburon-fg hover:bg-eburon-bg rounded-lg transition-colors"
                                title="Download WAV"
                            >
                                <DownloadIcon className="w-5 h-5" />
                            </button>
                            <button
                                type="button"
                                aria-label="Copy URL"
                                onClick={handleCopyUrl}
                                className="p-2.5 text-eburon-fg/70 hover:text-eburon-fg hover:bg-eburon-bg rounded-lg transition-colors"
                                title={copyUrlStatus}
                            >
                                <CopyIcon className="w-5 h-5" />
                            </button>
                        </div>
                     )}
                </div>

                <div className="flex justify-between items-center mb-3">
                    <h3 className="text-xl font-semibold text-eburon-fg">Transcript</h3>
                     <div className="flex items-center gap-2">
                        <button type="button" aria-label="Generate Analysis" onClick={handleGenerateAnalysis} disabled={isAnalyzing || !audioUrl} className="flex items-center gap-2 text-sm py-1.5 px-3 rounded-md bg-eburon-accent hover:bg-eburon-accent-dark disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors text-white font-semibold">
                           {isAnalyzing ? (
                               <>
                                <div className="w-4 h-4 border-2 border-white/50 border-t-white rounded-full animate-spin"></div>
                                <span>Analyzing...</span>
                               </>
                           ) : (
                               <>
                                <BrainCircuitIcon className="w-4 h-4" />
                                Generate Analysis
                               </>
                           )}
                        </button>
                        <button type="button" aria-label="Copy Transcript" onClick={handleCopyTranscript} className="flex items-center gap-2 text-sm py-1.5 px-3 rounded-md bg-eburon-panel hover:bg-eburon-border transition-colors text-eburon-fg/80">
                           <CopyIcon className="w-4 h-4" />
                           {copyStatus}
                        </button>
                    </div>
                </div>
                
                {isAnalyzing && <LoadingIndicator text="Generating transcript and analysis... This may take a moment." />}
                {analysisError && <div className="p-4 text-center text-red-400 bg-red-900/50 border border-red-500 rounded-lg">{analysisError}</div>}
                
                <div ref={transcriptContainerRef} className="flex-grow bg-eburon-panel p-4 rounded-lg space-y-3">
                    {transcriptToDisplay && transcriptToDisplay.length > 0 ? transcriptToDisplay.map((segment, index) => (
                        <div key={index} className={`flex gap-3 items-start p-3 rounded-lg transition-all duration-300 ${activeSegmentIndex === index ? 'bg-eburon-accent/10' : ''} ${segment.user === 'user' ? 'justify-end' : ''}`}>
                             {segment.user === 'agent' && (
                                 <div className="w-8 h-8 rounded-full flex-shrink-0 grid place-items-center bg-eburon-accent">
                                     <AgentIcon className="w-5 h-5 text-white" />
                                 </div>
                             )}
                             <div className={`max-w-md p-3 rounded-xl ${segment.user === 'agent' ? 'bg-eburon-bg rounded-bl-none' : 'bg-eburon-accent text-white rounded-br-none'}`}>
                                <p className="text-sm">{segment.text}</p>
                             </div>
                             {segment.user === 'user' && (
                                 <div className="w-8 h-8 rounded-full flex-shrink-0 grid place-items-center bg-gray-500">
                                    <UserIcon className="w-5 h-5 text-white" />
                                 </div>
                             )}
                        </div>
                    )) : !isAnalyzing && <p className="text-center text-sm text-eburon-fg/60 pt-4">No interactive transcript available. You can try generating one.</p>}
                </div>
                {analysis && (
                    <div className="mt-4">
                        <h3 className="text-xl font-semibold text-eburon-fg mb-3">Analysis</h3>
                        <div className="bg-eburon-panel p-4 rounded-lg">
                            <p className="text-sm text-eburon-fg/90 whitespace-pre-wrap">{analysis}</p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

const CallLogsView: React.FC = () => {
    const [callLogs, setCallLogs] = useState<CallLog[]>([]);
    const [selectedCall, setSelectedCall] = useState<CallLog | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');

    const loadLogs = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            // FIX: This call no longer uses blandAiService, but the data source depends on dbMode.
            // Using the existing supabase/idb implementation from dataService.
            const freshLogs = await dataService.getCallLogs();
            setCallLogs(freshLogs);
        } catch (err: any) {
            console.error("Failed to load call logs:", err);
            setError(`Could not retrieve call logs: ${err.message}. Trying cache...`);
            try {
                const cachedLogs = await dataService.getCallLogs();
                setCallLogs(cachedLogs);
                if (cachedLogs.length > 0) {
                    setError(null);
                } else {
                    setError(`Could not retrieve call logs and cache is empty.`);
                }
            } catch (cacheErr: any) {
                 setError(`Failed to retrieve call logs and failed to load from cache: ${cacheErr.message}`);
            }
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadLogs();
    }, [loadLogs]);

    const filteredLogs = useMemo(() => {
        if (!searchTerm) return callLogs;
        const lowercasedFilter = searchTerm.toLowerCase();
        return callLogs.filter(log => 
            log.from.includes(lowercasedFilter) || 
            log.to.includes(lowercasedFilter) ||
            log.concatenated_transcript.toLowerCase().includes(lowercasedFilter)
        );
    }, [callLogs, searchTerm]);

    if (isLoading) {
        return <LoadingIndicator text="Loading Call Logs..." />;
    }

    if (error) {
        return <div className="p-8 text-center text-red-400">{error}</div>;
    }
    
    if (selectedCall) {
        return <CallDetailView call={selectedCall} onBack={() => setSelectedCall(null)} />;
    }

    return (
        <div className="flex flex-col h-full bg-eburon-bg">
            <div className="p-4 border-b border-eburon-border">
                <h1 className="text-2xl font-bold mb-4">Call History</h1>
                 <div className="relative">
                    <SearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-eburon-fg/50" />
                    <input type="text" placeholder="Search by number or transcript..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full bg-eburon-panel border border-eburon-border rounded-lg pl-11 pr-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-eburon-accent" />
                </div>
            </div>
            <div className="flex-grow">
                {filteredLogs.length === 0 ? (
                    <div className="p-8 text-center text-eburon-fg/60">
                        <p>No call logs found{searchTerm ? ` for "${searchTerm}"` : ''}.</p>
                    </div>
                ) : filteredLogs.map(log => (
                    <button 
                        type="button"
                        key={log.call_id} 
                        onClick={() => setSelectedCall(log)}
                        className={`w-full text-left p-4 border-b border-eburon-border hover:bg-eburon-panel transition-colors flex items-center gap-4`}
                    >
                        <div className="w-10 h-10 rounded-full bg-eburon-panel grid place-items-center flex-shrink-0">
                            <PhoneIcon className="w-5 h-5 text-eburon-accent" />
                        </div>
                        <div className="flex-grow overflow-hidden">
                            <div className="flex justify-between items-center">
                                <p className="font-semibold text-eburon-fg truncate">{log.to}</p>
                                <p className="text-xs text-eburon-fg/60 font-mono flex-shrink-0 ml-2">{formatDuration(log.duration)}</p>
                            </div>
                            <div className="flex justify-between items-center">
                                <p className="text-sm text-eburon-fg/70 truncate">From: {log.from}</p>
                                <p className="text-xs text-eburon-fg/50">{new Date(log.created_at).toLocaleDateString()}</p>
                            </div>
                        </div>
                    </button>
                ))}
            </div>
            <div className="p-2 border-t border-eburon-border">
                <button type="button" aria-label="Refresh Logs" onClick={loadLogs} className="w-full flex items-center justify-center gap-2 p-2 rounded-md hover:bg-eburon-panel text-sm text-eburon-fg/70">
                    <RefreshIcon className="w-4 h-4"/>
                    Refresh Logs
                </button>
            </div>
        </div>
    );
};

export default CallLogsView;
