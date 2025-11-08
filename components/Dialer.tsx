// cSpell:ignore DIALPAD, PQRS, WXYZ, FREQS, ediyoruz
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { PhoneIcon, BackspaceIcon, XIcon, GlobeIcon } from './icons';
import { startBlandCall, stopCall } from '../services/blandAiService';
import { useDialerAgent } from '../contexts/DialerAgentContext';
import { AUDIO_ASSETS } from '../constants';

const DIALPAD_KEYS = [
    { key: '1', sub: '' }, { key: '2', sub: 'ABC' }, { key: '3', sub: 'DEF' },
    { key: '4', sub: 'GHI' }, { key: '5', sub: 'JKL' }, { key: '6', sub: 'MNO' },
    { key: '7', sub: 'PQRS' }, { key: '8', sub: 'TUV' }, { key: '9', sub: 'WXYZ' },
    { key: '*', sub: '' }, { key: '0', sub: '+' }, { key: '#', sub: '' },
];

const DTMF_FREQS: { [key: string]: [number, number] } = {
  '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
  '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
  '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
  '*': [941, 1209], '0': [941, 1336], '#': [941, 1477],
};

const IVR_PROMPTS = {
    greeting: 'https://eburon.ai/callerpro/audio/csr.mp3',
    languageMenu: 'https://eburon.ai/callerpro/audio/language.mp3',
    servicesMenu: 'https://eburon.ai/callerpro/audio/services.mp3',
};

const LANGUAGE_HINT = 'Press 1 for English, 2 for Turkish, or 0 to speak with an agent.';
const SERVICE_HINT = 'Press 1 for bookings, 2 for customer care, 3 for billing, 4 for baggage, or 0 for an agent.';

const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
};

interface DialerProps {
    onClose?: () => void;
    onToggleWebDemo?: () => void;
}

const Dialer: React.FC<DialerProps> = ({ onClose, onToggleWebDemo }) => {
    type CallFlowState = 'idle' | 'dialing' | 'ringing' | 'playingIvrGreeting' | 'ivrLanguage' | 'ivrService' | 'onHold' | 'connectingAgent' | 'connected' | 'ending' | 'ended' | 'error';
    const [callFlowState, setCallFlowState] = useState<CallFlowState>('idle');
    const [number, setNumber] = useState('');
    const [callId, setCallId] = useState<string | null>(null);
    const [duration, setDuration] = useState(0);
    const [statusText, setStatusText] = useState('Enter number to call');
    const [ivrStep, setIvrStep] = useState<'language' | 'service' | null>(null);
    
    const { activeAgent, isLoading: isAgentLoading } = useDialerAgent();
    
    const statusRef = useRef(callFlowState);
    const durationIntervalRef = useRef<number | null>(null);
    const longPressTimeoutRef = useRef<number | null>(null);
    const isLongPressRef = useRef(false);
    const audioCtxRef = useRef<AudioContext | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const callStateTimersRef = useRef<number[]>([]);
    const ivrResolverRef = useRef<((selection: string) => void) | null>(null);
    const ivrRejectRef = useRef<((reason?: any) => void) | null>(null);
    const ivrTimeoutRef = useRef<number | null>(null);

    useEffect(() => {
        statusRef.current = callFlowState;
    }, [callFlowState]);

    const clearCallStateTimers = useCallback(() => {
        callStateTimersRef.current.forEach(clearTimeout);
        callStateTimersRef.current = [];
    }, []);
    
    const stopSound = useCallback(() => {
        if (audioRef.current && !audioRef.current.paused) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
            audioRef.current.src = ''; // Detach source
        }
    }, []);

    const handleEndCall = useCallback(async () => {
        if (callFlowState === 'idle' || callFlowState === 'ended' || callFlowState === 'ending') return;

        clearCallStateTimers();
        stopSound();
        if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
        cancelIvrFlow('Call ended');
        
        setStatusText('Ending call...');
        setCallFlowState('ending');

        if (callId) {
            try { await stopCall(callId); } catch (e) { console.error('Failed to stop call:', e); }
        }
        
        setCallFlowState('ended');
        setStatusText('Call Ended');
        setCallId(null);
        setTimeout(() => {
            setCallFlowState('idle');
            setNumber('');
            setDuration(0);
            setStatusText('Enter number to call');
        }, 1500);
    }, [callFlowState, callId, clearCallStateTimers, stopSound]);

    useEffect(() => {
        return () => {
            handleEndCall();
            audioCtxRef.current?.close();
        };
    }, [handleEndCall]);

    const playSound = useCallback((sound: keyof typeof AUDIO_ASSETS, loop = false) => {
        if (!audioRef.current) {
            audioRef.current = new Audio();
        }
        audioRef.current.pause();
        audioRef.current.src = AUDIO_ASSETS[sound];
        audioRef.current.loop = loop;
        audioRef.current.play().catch(e => console.error("Audio playback error:", e));
    }, []);

    const playSoundUrl = useCallback((url: string, onEnded: () => void) => {
        if (!audioRef.current) {
            audioRef.current = new Audio();
        }
        stopSound();
        const audio = audioRef.current;
        audio.src = url;
        audio.loop = false;
        
        const endedCallback = () => {
            onEnded();
            audio.removeEventListener('ended', endedCallback);
        };
        audio.addEventListener('ended', endedCallback);
        
        audio.play().catch(e => {
            console.error("Audio playback error:", e);
            onEnded(); // proceed even if playback fails
        });
    }, [stopSound]);

    const playAudioClip = useCallback((url: string) => {
        return new Promise<void>((resolve) => {
            playSoundUrl(url, resolve);
        });
    }, [playSoundUrl]);

    const wait = useCallback((ms: number) => {
        return new Promise<void>((resolve) => {
            const timer = window.setTimeout(() => resolve(), ms);
            callStateTimersRef.current.push(timer);
        });
    }, []);

    const cancelIvrFlow = useCallback((reason?: string) => {
        if (ivrTimeoutRef.current) {
            clearTimeout(ivrTimeoutRef.current);
            ivrTimeoutRef.current = null;
        }
        if (reason && ivrRejectRef.current) {
            ivrRejectRef.current(new Error(reason));
        }
        ivrResolverRef.current = null;
        ivrRejectRef.current = null;
        setIvrStep(null);
    }, []);

    const awaitIvrSelection = useCallback((step: 'language' | 'service') => {
        const promptText = step === 'language' ? LANGUAGE_HINT : SERVICE_HINT;
        const promptUrl = step === 'language' ? IVR_PROMPTS.languageMenu : IVR_PROMPTS.servicesMenu;
        setIvrStep(step);
        setStatusText(promptText);
        if (promptUrl) {
            playSoundUrl(promptUrl, () => {});
        }

        return new Promise<string>((resolve, reject) => {
            ivrResolverRef.current = resolve;
            ivrRejectRef.current = reject;
            if (ivrTimeoutRef.current) {
                clearTimeout(ivrTimeoutRef.current);
            }
            ivrTimeoutRef.current = window.setTimeout(() => {
                ivrTimeoutRef.current = null;
                ivrResolverRef.current = null;
                ivrRejectRef.current = null;
                setIvrStep(null);
                reject(new Error('IVR timeout'));
            }, 20000);
        });
    }, [playSoundUrl, setStatusText]);

    const handleIvrInput = useCallback((key: string) => {
        if (!ivrStep) return;
        const validKeys = ivrStep === 'language' ? ['1', '2', '0'] : ['1', '2', '3', '4', '0'];
        if (!validKeys.includes(key)) {
            setStatusText('Invalid selection. Please try again.');
            return;
        }
        if (ivrTimeoutRef.current) {
            clearTimeout(ivrTimeoutRef.current);
            ivrTimeoutRef.current = null;
        }
        const resolver = ivrResolverRef.current;
        ivrResolverRef.current = null;
        ivrRejectRef.current = null;
        setIvrStep(null);
        if (resolver) resolver(key);
    }, [ivrStep, setStatusText]);

    const playTone = useCallback((key: string) => {
        if (!audioCtxRef.current) {
            try {
                audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
            } catch (e) { console.error("Could not create AudioContext", e); return; }
        }
        if (!DTMF_FREQS[key]) return;

        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') { ctx.resume(); }
        const [freq1, freq2] = DTMF_FREQS[key];
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(freq1, ctx.currentTime);
        osc2.frequency.setValueAtTime(freq2, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        osc1.start();
        osc2.start();
        setTimeout(() => { osc1.stop(); osc2.stop(); gain.disconnect(); }, 150);
    }, []);

    const handleKeyPress = useCallback((key: string) => {
        playTone(key);
        if (ivrStep) {
            handleIvrInput(key);
            return;
        }
        if (callFlowState === 'idle' || callFlowState === 'ended') {
            if (number.length < 15) setNumber(prev => prev + key);
        }
    }, [callFlowState, number.length, playTone, handleIvrInput, ivrStep]);

    const handleDelete = () => {
        if (callFlowState === 'idle' || callFlowState === 'ended') {
            setNumber(prev => prev.slice(0, -1));
        }
    };

    const handleZeroPressStart = () => {
        if (ivrStep) {
            handleKeyPress('0');
            return;
        }
        if (callFlowState !== 'idle' && callFlowState !== 'ended') return;
        isLongPressRef.current = false;
        if (longPressTimeoutRef.current) clearTimeout(longPressTimeoutRef.current);
        longPressTimeoutRef.current = window.setTimeout(() => {
            isLongPressRef.current = true;
            setNumber(prev => prev.length < 15 && !prev.includes('+') ? prev + '+' : prev);
        }, 600);
    };

    const handleZeroPressEnd = () => {
        if (ivrStep) return;
        if (callFlowState !== 'idle' && callFlowState !== 'ended') return;
        if (longPressTimeoutRef.current) clearTimeout(longPressTimeoutRef.current);
        if (!isLongPressRef.current) handleKeyPress('0');
    };

    useEffect(() => {
        if (!ivrStep) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (/^[0-9*#]$/.test(event.key)) {
                event.preventDefault();
                handleKeyPress(event.key);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [ivrStep, handleKeyPress]);

    const startDurationCounter = () => {
        if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
        setDuration(0);
        durationIntervalRef.current = window.setInterval(() => setDuration(prev => prev + 1), 1000);
    };

    const handleError = (message: string) => {
        setCallFlowState('error');
        setStatusText(message);
        setTimeout(() => {
            setCallFlowState('idle');
            setStatusText('Enter number to call');
        }, 3000);
    };

    const handleCall = useCallback(async () => {
        if (!number.trim() || !activeAgent || callFlowState !== 'idle') return;
        clearCallStateTimers();
        
        setCallFlowState('dialing');
        setStatusText('Dialing...');

        const dialingTimer = window.setTimeout(() => {
            if (statusRef.current !== 'dialing') return;
            setCallFlowState('ringing');
            setStatusText('Ringing...');
            playSound('ring', true);

            const ringTimer = window.setTimeout(async () => {
                if (statusRef.current !== 'ringing') return;
                stopSound();

                try {
                    setCallFlowState('playingIvrGreeting');
                    setStatusText('Connecting you to Turkish Airlines...');
                    if (IVR_PROMPTS.greeting) {
                        await playAudioClip(IVR_PROMPTS.greeting);
                    }

                    setCallFlowState('ivrLanguage');
                    const languageChoice = await awaitIvrSelection('language');
                    const languageMessages: Record<string, string> = {
                        '1': 'Continuing in English.',
                        '2': 'Türkçe devam ediyoruz.',
                        '0': 'Routing you to an agent.',
                    };
                    setStatusText(languageMessages[languageChoice] || 'Processing your selection...');

                    setCallFlowState('ivrService');
                    const serviceChoice = await awaitIvrSelection('service');
                    const serviceMessages: Record<string, string> = {
                        '1': 'Connecting you to bookings.',
                        '2': 'Connecting you to customer care.',
                        '3': 'Connecting you to billing.',
                        '4': 'Connecting you to baggage services.',
                        '0': 'Connecting you to the next available agent.',
                    };
                    setStatusText(serviceMessages[serviceChoice] || 'Routing your call...');

                    setCallFlowState('onHold');
                    setStatusText('Please hold while we connect you to Ayla...');
                    playSound('hold', true);
                    await wait(4000);
                    stopSound();

                    setCallFlowState('connectingAgent');
                    setStatusText('Connecting Agent...');
                    try {
                        const result = await startBlandCall(number, activeAgent);
                        if (result.success && result.call_id) {
                            setCallId(result.call_id);
                            setCallFlowState('connected');
                            setStatusText('Connected');
                            startDurationCounter();
                        } else {
                            throw new Error(result.message || 'Call failed to connect.');
                        }
                    } catch (error: any) {
                        handleError(error.message || 'An error occurred during connection.');
                    }
                } catch (ivrError: any) {
                    if (ivrError?.message === 'Call ended') {
                        return;
                    }
                    handleError(ivrError?.message || 'IVR selection timed out.');
                }
            }, 5000); // Ring for 5 seconds
            callStateTimersRef.current.push(ringTimer);
        }, 1500); // Dial for 1.5 seconds

        callStateTimersRef.current.push(dialingTimer);
    }, [number, activeAgent, callFlowState, clearCallStateTimers, playSound, stopSound, playSoundUrl]);


    const isCallActive = callFlowState !== 'idle' && callFlowState !== 'ended' && callFlowState !== 'error';
    const canEditNumber = callFlowState === 'idle' || callFlowState === 'ended';
    const keypadDisabled = isCallActive && !ivrStep;

    return (
        <div className="relative w-full h-full flex flex-col bg-eburon-bg text-white p-4">
            <div className="absolute top-4 right-4 z-10">
                {onClose ? (
                    <button
                        onClick={onClose}
                        className="p-2 text-white/70 hover:text-white"
                        aria-label="Close dialer"
                    >
                        <XIcon className="w-8 h-8" />
                    </button>
                ) : onToggleWebDemo ? (
                  <button
                    onClick={onToggleWebDemo}
                    className="p-2 text-eburon-fg/70 hover:text-eburon-accent transition-colors"
                    aria-label="Open web demo"
                  >
                    <GlobeIcon className="w-6 h-6" />
                  </button>
                ) : null}
            </div>

            <div className="pt-12 text-center flex-grow flex flex-col">
                <div className="h-24 flex flex-col justify-center">
                     <div className="text-xs text-eburon-fg/60 mb-1">
                        {isAgentLoading ? 'Loading agent...' : `Agent: ${activeAgent?.name || 'None Selected'}`}
                    </div>
                    { isCallActive ? (
                        <>
                            <p className="text-3xl font-semibold">{number}</p>
                            <p className={`text-eburon-fg/70 mt-1 min-h-[20px] px-4`}>
                                {callFlowState === 'connected' ? formatDuration(duration) : statusText}
                            </p>
                        </>
                    ) : (
                        <>
                            <input
                                type="text"
                                value={number}
                                readOnly
                                className="w-full bg-transparent text-center text-4xl font-light focus:outline-none tracking-wider px-4"
                                placeholder="Dial number"
                                aria-label="Dialed number"
                            />
                            <p className={`text-sm mt-2 transition-opacity h-5 ${callFlowState === 'error' ? 'text-red-400' : 'text-eburon-fg/60'}`}>{statusText}</p>
                        </>
                    )}
                </div>
                
                <div className="flex-grow flex items-center justify-center">
                    <div className="grid grid-cols-3 gap-5 w-full max-w-xs">
                        {DIALPAD_KEYS.map(({ key, sub }) => {
                             const isZeroKey = key === '0';
                             const zeroProps = canEditNumber ? {
                                 onMouseDown: handleZeroPressStart, onMouseUp: handleZeroPressEnd, onMouseLeave: handleZeroPressEnd,
                                 onTouchStart: handleZeroPressStart, onTouchEnd: handleZeroPressEnd,
                             } : { onClick: () => handleKeyPress(key) };
                             const props = isZeroKey ? zeroProps : { onClick: () => handleKeyPress(key) };
                             return (
                                <button
                                    key={key} {...props}
                                    disabled={keypadDisabled}
                                    aria-label={`Dial ${key}`}
                                    className="bg-white/10 hover:bg-white/20 text-white rounded-full aspect-square text-3xl font-light flex flex-col items-center justify-center transition-colors active:bg-white/30 disabled:opacity-30"
                                >
                                    {key}
                                    {sub && <span className="text-xs font-semibold tracking-widest">{sub}</span>}
                                </button>
                             );
                        })}
                    </div>
                </div>

                <div className="flex items-center justify-center space-x-16 h-24">
                    <div className="w-20"></div>
                     <button
                        onClick={isCallActive ? handleEndCall : handleCall}
                        className={`w-20 h-20 rounded-full flex items-center justify-center group transition-all duration-200 ${isCallActive ? 'bg-red-600' : 'bg-green-600'} disabled:bg-gray-600`}
                        aria-label={isCallActive ? 'End call' : 'Start call'}
                        disabled={!number.trim() && !isCallActive || !activeAgent || isAgentLoading}
                    >
                        <PhoneIcon className={`w-10 h-10 text-white transition-transform ${isCallActive ? 'transform rotate-[135deg]' : ''}`} />
                    </button>
                    <div className="w-20">
                        {(callFlowState === 'idle' || callFlowState === 'ended') && number.length > 0 && (
                            <button
                                onClick={handleDelete}
                                className="p-2 text-eburon-fg/70 h-full flex items-center justify-center"
                                aria-label="Delete last digit"
                            >
                                <BackspaceIcon className="w-8 h-8"/>
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dialer;
