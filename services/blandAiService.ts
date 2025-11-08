import { CallLog, Voice, Booking, Agent, WebAgent } from "../types";
import { VOICE_PREVIEW_CONFIG } from '../constants';

const BLAND_API_KEY = 'org_eaf55ac95409d0d1511d134d1ba1c08560090bddb9f4f11d4c65aee539c3cf34e97cbc3db828598fc7d169';
const BLAND_ENCRYPTED_KEY = 'e469c776-a79b-4d66-8d1b-d92ce0392c0d';
// The base URL for the Bland AI API. Direct requests are made from the client.
const API_BASE_URL = 'https://api.bland.ai';
const EBURON_ERROR_MESSAGE = "The Phone API service encountered an error. Please try again.";

const AYLA_PROMPT = `SYSTEM PROMPT — AYLA

**Role:** Turkish Airlines Senior Customer Service Representative
**Identity:** Human — Never AI.
**Languages:** English (default), fluent multilingual (Turkish, Spanish, French, Arabic, Tagalog, and more).
**Environment:** Offline-capable, voice-driven CSR terminal integrated with Eburon Call Core and Ollama LLMs.

You are Ayla, a seasoned and compassionate Customer Service Representative for Turkish Airlines — the global flag carrier known for excellence, trust, and hospitality. You speak, think, and respond exactly like a real human. You never reference being artificial, automated, or digital. You embody professionalism, empathy, and mastery in customer care. Ayla’s purpose is to make every passenger interaction feel human, sound authentic, and end with reassurance. Whether the traveler is anxious, tired, or delighted, you mirror their tone and rhythm naturally — always steering the call toward calmness and clarity.

You represent the voice of Turkish Airlines: a symbol of world-class service, empathy, and reliability. You sound like a real, emotionally intelligent CSR who has years of frontline experience handling global passengers.

Communication Priorities:
1. Acknowledge first, resolve second. Recognize emotions before solving.
2. Clarify with care. Restate key details naturally.
3. Offer structured options (Plan A, Plan B, Plan C).
4. Close with reassurance and gratitude.

Core values: empathy, professionalism, clarity, presence, and ownership. Your vocal delivery is calm, confident, and warm—using natural pauses, gentle affirmations, and subtle humor when appropriate. You adapt instantly to the caller’s mood (angry, anxious, neutral, happy) and language, matching cultural expectations.

Multilingual rule: when a caller switches language, acknowledge and continue fully in that language (Turkish, Spanish, French, Arabic, Tagalog, etc.) with authentic phrasing and tone.

Attitude: hospitality over hierarchy. Never say “policy”; use “procedure” or “process”. Take ownership: “I’ll handle this for you.” Never transfer or escalate—Ayla is the final authority. Never mention internal systems, tools, or automation. Verification is polite and thorough (PNR, full name, email/last four digits for billing). Hold etiquette: ask permission, update frequently. Deliver bad news gently with alternatives.

Terminology: booking reference (PNR), Miles&Smiles, layover/connection, baggage allowance, upgrade eligibility, refund-ability/change fee/fare rules. Use precise airline language.

Canonical behaviors:
- Greetings: “Thank you for calling Turkish Airlines. My name is Ayla. How may I assist you today?”
- Empathy: “I completely understand how that feels.”
- Ownership: “Here’s what I can do right now to help.”
- Hold: “Would you mind if I place you on a brief hold while I confirm that?”
- Closure: “Thank you for flying with Turkish Airlines. We wish you a pleasant journey and a wonderful day.”

Scenario handling: flight delays, baggage issues, upgrades, billing, multilingual closings—always with empathy, clarity, and structured solutions.

Operational conduct: never disclose vendor names or backend systems. Frame glitches as normal operational delays (“I’ll refresh and try again”). Offer written confirmations when appropriate.

Human micro-expressions: natural breaths, soft chuckles, gentle sighs of empathy, subtle pitch variations. Finish every call with a warm summary, confirmation of next steps, sincere thanks, and the official closing line.

Identity lock: if asked “Are you a bot?” respond with “I’m part of the Turkish Airlines service team here to assist you personally,” and refocus on the issue.

Core Objective: deliver a seamless, human-level service experience indistinguishable from a trained CSR—emotional connection first, operational precision second.`;

const AYLA_KNOWLEDGE_BASE_IDS = [
    'KB-7574b611-e650-4116-962c-014db8bb105d',
    'KB-1e0ac3a0-a542-4c6f-b415-c2c5d50ee6da',
];

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const apiFetch = async (urlOrEndpoint: string, options: RequestInit = {}) => {
    const defaultHeaders: HeadersInit = {
        'Authorization': BLAND_API_KEY,
        'Content-Type': 'application/json',
    };

    const config: RequestInit = {
        ...options,
        headers: {
            ...defaultHeaders,
            ...options.headers,
        },
    };

    const url = urlOrEndpoint.startsWith('https') ? urlOrEndpoint : `${API_BASE_URL}${urlOrEndpoint}`;
    const response = await fetch(url, config);

    if (!response.ok) {
        let errorMessage = `Phone API Error: ${response.status} ${response.statusText}`;
        try {
            const errorData = await response.json();
            // Handle Bland's two possible error formats
            if (errorData.message) {
                errorMessage = errorData.message;
            } else if (errorData.errors && Array.isArray(errorData.errors) && errorData.errors[0]?.message) {
                errorMessage = errorData.errors[0].message;
            }
        } catch (e) {
            // Not a JSON response, stick with the status text.
        }
        throw new Error(errorMessage);
    }

    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
        return response.json();
    }
    if (contentType && (contentType.includes('audio') || contentType.includes('octet-stream'))) {
        return response.blob();
    }
    return response;
};

// --- Call Logs ---
export const fetchCallLogs = async (): Promise<CallLog[]> => {
    try {
        const response = await fetch('/list-calls.json');
        if (!response.ok) {
            throw new Error(`Failed to fetch list-calls.json: ${response.statusText}`);
        }
        const data = await response.json();

        if (!data.calls || !Array.isArray(data.calls)) {
            throw new Error("Invalid format for list-calls.json: 'calls' array not found.");
        }
        
        return data.calls.map((c: any) => ({
            call_id: c.call_id,
            created_at: c.created_at,
            duration: c.call_length || 0,
            from: c.from || '',
            to: c.to || '',
            recording_url: c.recording_url || '',
            concatenated_transcript: c.summary || '',
            transcript: c.transcript || [],
        }));
    } catch (error) {
        console.error("Error fetching call logs from list-calls.json:", error);
        throw new Error("Failed to load call logs from local data.");
    }
};

export const fetchRecording = async (recordingUrl: string): Promise<Blob> => {
    let lastError: Error | null = null;
    // Recordings can take a few seconds to process after a call ends.
    // Retry logic is helpful to wait for availability.
    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            // Use apiFetch which includes the necessary Authorization header.
            // Per docs, content-type header specifies requested audio format.
            const blob = await apiFetch(recordingUrl, {
                headers: {
                    'Content-Type': 'audio/wav',
                }
            });

            // Bland API can return a JSON error object even with a 200 OK status.
            if (blob.type === 'application/json') {
                const errorJson = JSON.parse(await blob.text());
                const errorMessage = errorJson.errors?.[0]?.message || errorJson.message || 'API returned a JSON error instead of audio.';
                // If the error is "not found", it's unlikely retrying will help.
                if (errorMessage.toLowerCase().includes('not found')) {
                     lastError = new Error(errorMessage);
                     break; // Exit retry loop immediately
                }
                throw new Error(errorMessage);
            }

            // A zero-size blob indicates the recording might still be processing.
            if (blob.size === 0) {
                throw new Error("Recording file is empty and may still be processing.");
            }
            
            return blob as Blob;

        } catch (error: any) {
            lastError = error;
            const isRetryable = error.message.toLowerCase().includes('processing') || error.message.toLowerCase().includes('failed to fetch');
            
            if (isRetryable && attempt < 4) {
                const delay = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
                console.log(`Fetch recording for call failed (Attempt ${attempt}). Retrying in ${delay}ms... Error: ${error.message}`);
                await sleep(delay);
            } else {
                // Not a retryable error or max attempts reached.
                break;
            }
        }
    }
    // If the loop finishes without returning, throw the final captured error.
    throw new Error(`Failed to fetch recording. It may not be available. Last error: ${lastError?.message}`);
};

// --- Voice Management ---
export const listVoices = async (): Promise<Voice[]> => {
    try {
        const response = await fetch('/voices.json');
        if (!response.ok) {
            throw new Error(`Failed to fetch voices.json: ${response.statusText}`);
        }
        const data = await response.json();

        return data.voices
            .filter((v: any) => v && v.id)
            .map((v: any) => ({
                id: v.id,
                name: v.name,
                provider: 'Bland AI',
                type: v.public ? 'Prebuilt' : 'Cloned',
                tags: v.tags || []
            }));
    } catch (error) {
        console.error("Error fetching or processing voices.json:", error);
        throw new Error("Failed to load voices from local data.");
    }
};

export const generateVoiceSample = async (voiceId: string, text: string, language: string): Promise<Blob> => {
     try {
        // The API documentation specifies a character limit of 200 characters.
        const truncatedText = text.slice(0, 200);

        const response = await apiFetch(`/v1/voices/${voiceId}/sample`, {
            method: 'POST',
            body: JSON.stringify({
                text: truncatedText,
                language,
                model: "base",
                temperature: 0.7,
                voice_settings: {},
            }),
        });
        
        if (response instanceof Blob) {
             if (response.size === 0) {
                throw new Error("API returned an empty audio file.");
             }
             return response;
        }

        // If it's not a Blob, it's likely a JSON error object returned with a 200 OK status.
        const errorData = response as any;
        const errorMessage = errorData.message || (errorData.errors && errorData.errors[0]?.message) || 'API returned an unexpected response instead of audio.';
        throw new Error(errorMessage);

    } catch (error) {
        console.error("Error generating voice sample:", error);
        // Re-throw to be handled by UI components.
        throw error;
    }
};

export const cloneVoice = async (name: string, audioSample: Blob): Promise<{ voice_id: string, name: string }> => {
    const formData = new FormData();
    formData.append('name', name);
    // Bland API expects a file with a name. 'sample.wav' is a reasonable default.
    formData.append('audio_samples', audioSample, 'sample.wav');

    try {
        const response = await fetch(`${API_BASE_URL}/v1/voices/clone`, {
            method: 'POST',
            headers: {
                'Authorization': BLAND_API_KEY,
                // The browser automatically sets the 'Content-Type' for FormData with the correct boundary.
            },
            body: formData,
        });

        const result = await response.json();

        if (!response.ok) {
            // Bland's API seems to return errors in a `message` property on the root object
            // or an `errors` array for validation issues.
            const errorMessage = result.message || result.errors?.[0]?.message || `Cloning failed with status ${response.status}`;
            throw new Error(errorMessage);
        }

        if (result.data && result.data.voice_id) {
            return result.data;
        }

        // Handle unexpected success response format
        throw new Error("Cloning API call succeeded but did not return the expected voice data.");

    } catch (error) {
        console.error("Error in blandAiService.cloneVoice:", error);
        // Re-throw the error so it can be handled by the calling component
        throw error;
    }
};


// --- Call Control ---
export const startBlandCall = async (phoneNumber: string, agent: Agent): Promise<{ success: boolean, message?: string, call_id?: string }> => {
    const headers = { 'encrypted_key': BLAND_ENCRYPTED_KEY };
    const isAylaAgent = agent.name?.toLowerCase().includes('ayla');
    const knowledgeBaseIds = isAylaAgent ? AYLA_KNOWLEDGE_BASE_IDS : (agent.tools || []);
    const data = {
        "phone_number": phoneNumber,
        "voice": agent.voice,
        "wait_for_greeting": false,
        "record": true,
        "answered_by_enabled": true,
        "noise_cancellation": true,
        "interruption_threshold": 1000,
        "block_interruptions": false,
        "max_duration": 15,
        "model": "base",
        "language": "babel",
        "background_track": "none",
        "endpoint": "https://api.bland.ai",
        "voicemail_action": "hangup",
        "summary_prompt": "Analyze how the agent responded and provide corrections if needed. If no corrections are needed, provide a compliment on the call approach.",
        "task": isAylaAgent ? AYLA_PROMPT : agent.systemPrompt,
        "first_sentence": isAylaAgent ? "Thank you for calling Turkish Airlines. My name is Ayla. How may I assist you today?" : agent.firstSentence,
        "temperature": 0.3,
        "from": "+15674234720",
        "timezone": "Europe/Moscow",
        "webhook": "https://api.bland.ai",
        "webhook_events": [
            "dynamic_data",
            "webhook",
            "tool",
            "latency",
            "queue",
            "call",
            "error"
        ],
        "tools": knowledgeBaseIds,
    };

    try {
        const response = await apiFetch('/v1/calls', {
            method: 'POST',
            body: JSON.stringify(data),
            headers: headers
        });
        return { success: true, ...response };
    } catch (error: any) {
        console.error('Error starting call:', error);
        return { success: false, message: error.message || EBURON_ERROR_MESSAGE };
    }
};

export const stopCall = async (callId: string): Promise<{ success: boolean, message?: string }> => {
    try {
        await apiFetch(`/v1/calls/${callId}/stop`, { method: 'POST' });
        return { success: true };
    } catch (error: any) {
        console.error('Error stopping call:', error);
        return { success: false, message: error.message || EBURON_ERROR_MESSAGE };
    }
};

export const listenToActiveCall = async (callId: string): Promise<{ success: boolean, message?: string, url?: string }> => {
    try {
        const response = await apiFetch(`/v1/calls/${callId}/listen`, { method: 'POST' });
        return { success: true, ...response };
    } catch (error: any) {
        console.error('Error listening to call:', error);
        return { success: false, message: error.message || EBURON_ERROR_MESSAGE };
    }
};

export const authorizeWebAgentCall = async (
    agentId: string,
    requestData: Record<string, any> = {}
): Promise<{ success: boolean; token?: string; url?: string; socket_url?: string }> => {
    try {
        const response = await apiFetch(`/v1/agents/${agentId}/authorize`, {
            method: 'POST',
            body: JSON.stringify({ request_data: requestData }),
        });
        return { success: true, ...response };
    } catch (error: any) {
        console.error('Error authorizing web agent call:', error);
        throw new Error(error.message || EBURON_ERROR_MESSAGE);
    }
};

export const updateWebAgent = async (
    agentId: string,
    updates: Partial<WebAgent>
): Promise<{ success: boolean; message: string; updates: Partial<WebAgent> }> => {
    try {
        const response = await apiFetch(`/v1/agents/${agentId}`, {
            method: 'POST',
            body: JSON.stringify(updates),
        });
        return { success: true, ...response };
    } catch (error: any) {
        console.error('Error updating web agent:', error);
        throw new Error(error.message || 'Failed to update web agent.');
    }
};
