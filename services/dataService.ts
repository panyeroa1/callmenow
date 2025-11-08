import * as idbService from './idbService';
import * as supabaseService from './supabaseService';
import * as blandAiService from './blandAiService';
import * as geminiService from './geminiService';
import { Agent, Voice, CallLog, TtsGeneration, ChatMessage, Feedback, AgentFeedback, LiveTranscript, CallAnalysisResult, TranscriptSegment, Task, Booking } from '../types';
import { MOCK_KNOWLEDGE_BASE, MOCK_VOICES } from '../constants';

type DbMode = 'supabase' | 'indexedDB';
let dbMode: DbMode = 'supabase'; // Assume online by default

export async function initializeDataLayer(): Promise<void> {
  try {
    // A simple, fast query to check if Supabase is reachable.
    const { error } = await supabaseService.supabase
      .from('agents')
      .select('id', { count: 'exact', head: true });

    // We only consider network-related errors as a signal to go offline.
    // Other errors (like table not found on first run) are not connection issues.
    if (error && (error.message.includes('network error') || error.message.includes('Failed to fetch'))) {
      throw new Error('Supabase network error');
    }
    
    console.log('Supabase connection successful. Using online mode.');
    dbMode = 'supabase';
  } catch (e) {
    console.warn('Supabase connection failed. Falling back to IndexedDB for this session.', (e as Error).message);
    dbMode = 'indexedDB';
  }
  
  // Initialize IndexedDB in either case, as it's our fallback.
  await idbService.initDB();
}

// --- AGENTS ---
export async function getAgents(): Promise<Agent[]> {
    if (dbMode === 'supabase') {
        try {
            return await supabaseService.getAgentsFromSupabase();
        } catch (error) {
            console.error("Supabase failed to get agents, falling back to IDB", (error as Error).message);
            dbMode = 'indexedDB';
            return idbService.getAgentsFromIdb();
        }
    }
    return idbService.getAgentsFromIdb();
}

export async function upsertAgents(agents: Agent[]): Promise<void> {
    if (dbMode === 'supabase') {
        try {
            // Sync with Supabase first to get real IDs for new agents
            const syncedAgents = await supabaseService.upsertAgentsToSupabase(agents);
            // Then, save the final, correct state to IDB
            await idbService.upsertAgentsToIdb(syncedAgents);
        } catch (error) {
            console.error("Supabase sync failed for agents", (error as Error).message);
            // Re-throw the error so the UI can display it
            throw error;
        }
    } else {
        // In offline mode, just save to IDB. New agents will have temp IDs.
        await idbService.upsertAgentsToIdb(agents);
    }
}

export async function updateAgent(agent: Agent): Promise<void> {
     await idbService.upsertAgentsToIdb([agent]);
     if (dbMode === 'supabase') {
        try {
            await supabaseService.updateAgentInSupabase(agent);
        } catch (error) {
             console.error("Supabase failed to update agent", (error as Error).message);
        }
     }
}

export async function deleteAgent(agentId: string): Promise<void> {
    await idbService.deleteAgentFromIdb(agentId);
    if (dbMode === 'supabase') {
        try {
            await supabaseService.deleteAgentFromSupabase(agentId);
        } catch (error) {
            console.error("Supabase failed to delete agent", (error as Error).message);
            // Potential to add sync logic here for failed deletions
        }
    }
}

// --- CRM BOOKINGS ---
export async function getBookings(): Promise<Booking[]> {
    if (dbMode === 'supabase') {
        try {
            const bookings = await supabaseService.getBookingsFromSupabase();
            await idbService.upsertBookingsToIdb(bookings);
            return bookings;
        } catch (error) {
            console.error("Supabase failed to get bookings, falling back to IDB", (error as Error).message);
            dbMode = 'indexedDB';
            return idbService.getBookingsFromIdb();
        }
    }
    return idbService.getBookingsFromIdb();
}

export async function upsertBookings(bookings: Booking[]): Promise<Booking[]> {
    if (dbMode === 'supabase') {
        try {
            const syncedBookings = await supabaseService.upsertBookingsToSupabase(bookings);
            await idbService.upsertBookingsToIdb(syncedBookings);
            return syncedBookings;
        } catch (error) {
            console.error("Supabase sync failed for bookings", (error as Error).message);
            throw error;
        }
    } else {
        await idbService.upsertBookingsToIdb(bookings);
        return bookings;
    }
}

export async function deleteBooking(pnr: string): Promise<void> {
    await idbService.deleteBookingFromIdb(pnr);
    if (dbMode === 'supabase') {
        try {
            await supabaseService.deleteBookingFromSupabase(pnr);
        } catch (error) {
            console.error("Supabase failed to delete booking", (error as Error).message);
        }
    }
}

// --- VOICES ---
export async function getVoices(): Promise<Voice[]> {
    try {
        const freshVoices = await blandAiService.listVoices();
        
        const eburonAylaVoice: Voice = {
            id: 'e43eed48-ffec-488e-a0ac-f655c15f5523',
            name: 'Eburon Ayla',
            provider: 'Bland AI',
            type: 'Cloned',
            tags: ['Turkish', 'Female', 'Professional']
        };

        const allVoices = [eburonAylaVoice, ...freshVoices.filter(v => v.id !== eburonAylaVoice.id)];

        let customTagsMap = new Map<string, string[]>();
        if (dbMode === 'supabase') {
            try {
                customTagsMap = await supabaseService.getCustomVoiceTags();
            } catch (e) {
                console.warn("Could not fetch custom tags from Supabase. Voices will be displayed without them.", e);
            }
        }
        
        const mergedVoices = allVoices.map(voice => {
            const customTags = customTagsMap.get(voice.id) || [];
            const allTags = [...new Set([...(voice.tags || []), ...customTags])]; 
            return { ...voice, tags: allTags };
        });

        upsertVoices(mergedVoices).catch(err => console.error("Failed to cache voices:", err));
        return mergedVoices;
    } catch (error) {
        console.error("Failed to fetch fresh voices, falling back to IDB", (error as Error).message);
        const cachedVoices = await idbService.getVoicesFromIdb();
        if (cachedVoices && cachedVoices.length > 0) {
            // FIX: Sanitize cached data to ensure `tags` is always an array, preventing crashes from legacy malformed data.
            return cachedVoices.map(v => ({ ...v, tags: Array.isArray(v.tags) ? v.tags : [] }));
        }
        console.warn("IDB cache for voices is empty, falling back to mock data.");
        return MOCK_VOICES;
    }
}

export async function upsertVoices(voices: Voice[]): Promise<void> {
    await idbService.upsertVoicesToIdb(voices);
    if (dbMode === 'supabase') {
        try {
            await supabaseService.upsertVoicesToSupabase(voices);
        } catch (error) {
            console.error("Supabase failed to upsert voices", (error as Error).message);
        }
    }
}

export const generateVoiceSample = async (voice: Voice, text: string, language: string): Promise<Blob> => {
    return blandAiService.generateVoiceSample(voice.id, text, language);
};

export const generateTts = async (text: string, voiceId: string): Promise<Blob> => {
    const allVoices = await getVoices();
    const selectedVoice = allVoices.find(v => v.id === voiceId);

    if (!selectedVoice) {
        const defaultVoice = allVoices.find(v => v.type === 'Prebuilt' && v.provider === 'Bland AI');
        if (!defaultVoice) {
            throw new Error(`Voice with ID ${voiceId} not found, and no default Bland AI voice is available for fallback.`);
        }
        console.warn(`Voice with ID ${voiceId} not found. Using default voice: ${defaultVoice.name}`);
        return blandAiService.generateVoiceSample(defaultVoice.id, text, 'en-US');
    }
    
    const getLanguageFromTags = (tags: string[] = []): string => {
        const langMap: { [key: string]: string } = {
            english: 'en-US',
            turkish: 'tr-TR',
            spanish: 'es-ES',
        };
        for (const tag of tags) {
            const langCode = langMap[tag.toLowerCase()];
            if (langCode) return langCode;
        }
        return 'en-US';
    };

    const language = getLanguageFromTags(selectedVoice.tags);
    return blandAiService.generateVoiceSample(selectedVoice.id, text, language);
};


export async function saveEmotionTagForVoice(voiceId: string, emotionTag: string): Promise<void> {
    if (dbMode === 'supabase') {
        try {
            await supabaseService.saveEmotionTagForVoice(voiceId, emotionTag);
        } catch (error) {
            console.error("Supabase failed to save emotion tag", (error as Error).message);
            throw error; // Re-throw to be caught in the UI
        }
    } else {
        // This feature is online-only as it requires saving to a specific table.
        console.warn("Cannot save emotion tag in offline mode.");
        throw new Error("This feature requires an online connection.");
    }
}

export async function updateVoiceTags(voiceId: string, newTags: string[]): Promise<void> {
    // Differentiate between API tags and custom tags to save only the custom ones.
    const freshVoices = await blandAiService.listVoices();
    const targetVoice = freshVoices.find(v => v.id === voiceId);
    const baseTags = targetVoice?.tags || [];

    const customTags = newTags.filter(tag => !baseTags.includes(tag));
    
    if (dbMode === 'supabase') {
        try {
            await supabaseService.updateCustomVoiceTags(voiceId, customTags);
        } catch (error) {
            console.error("Supabase failed to update voice tags", (error as Error).message);
            throw error;
        }
    }

    // Update the local IDB cache for immediate UI feedback and offline persistence.
    const voicesFromIdb = await idbService.getVoicesFromIdb();
    const updatedVoices = voicesFromIdb.map(v => 
        v.id === voiceId ? { ...v, tags: newTags } : v
    );
    await idbService.upsertVoicesToIdb(updatedVoices);
}

export async function cloneVoice(name: string, audioSample: Blob): Promise<{ voice_id: string, name: string }> {
    try {
        // This is a network-only operation, no offline/IDB equivalent.
        const clonedVoiceData = await blandAiService.cloneVoice(name, audioSample);
        // The UI should refresh the voice list after this completes successfully to show the new voice.
        // The current implementation in VoicesView does this when switching back to 'list' mode.
        return clonedVoiceData;
    } catch (error) {
        console.error("Data service error during voice cloning:", error);
        // Re-throw for UI to handle
        throw error;
    }
}


// --- CALL LOGS ---
export async function getCallLogs(): Promise<CallLog[]> {
    try {
        const logs = await blandAiService.fetchCallLogs();
        await idbService.upsertCallLogsToIdb(logs);
        return logs;
    } catch (error) {
        console.error("Failed to get call logs from blandAiService, falling back to IDB", (error as Error).message);
        return idbService.getCallLogsFromIdb();
    }
}

export async function upsertCallLogs(logs: CallLog[]): Promise<void> {
    await idbService.upsertCallLogsToIdb(logs);
    if (dbMode === 'supabase') {
        try {
            await supabaseService.upsertCallLogsToSupabase(logs);
        } catch (error) {
            console.error("Supabase failed to upsert call logs", (error as Error).message);
        }
    }
}

export async function saveCallTranscriptAndAnalysis(callId: string, transcript: TranscriptSegment[], analysis: string): Promise<void> {
    const logs = await idbService.getCallLogsFromIdb();
    const logIndex = logs.findIndex(l => l.call_id === callId);

    if (logIndex > -1) {
        const updatedLog = {
            ...logs[logIndex],
            transcript: transcript,
            concatenated_transcript: transcript.map(s => `${s.user === 'agent' ? 'Agent' : 'Customer'}: ${s.text}`).join('\n'),
            shortAnalysis: analysis,
        };
        
        await idbService.upsertCallLogsToIdb([updatedLog]);

        if (dbMode === 'supabase') {
            try {
                await supabaseService.updateCallTranscriptAndAnalysis(callId, transcript, analysis);
            } catch (error) {
                console.error("Supabase failed to update call transcript and analysis", error);
            }
        }
    } else {
        console.warn(`Could not find call log with ID ${callId} to save analysis.`);
    }
}

export async function generateDiarizedTranscriptAndAnalysis(callId: string, audioFile: File): Promise<{ transcript: TranscriptSegment[], analysis: string }> {
    const transcript = await geminiService.transcribeAudioWithDiarization(audioFile);
    if (!transcript || transcript.length === 0) {
        throw new Error("Transcription returned empty or failed.");
    }
    const analysis = await geminiService.generateShortAnalysisFromTranscript(transcript);

    await saveCallTranscriptAndAnalysis(callId, transcript, analysis);
    
    return { transcript, analysis };
}

export async function saveCallAnalysis(callId: string, analysisResult: CallAnalysisResult): Promise<void> {
    try {
        const logs = await idbService.getCallLogsFromIdb();
        const updatedLogs = logs.map(log => 
            log.call_id === callId ? { ...log, analysisResult, shortAnalysis: analysisResult.summary } : log
        );
        await idbService.upsertCallLogsToIdb(updatedLogs);
    } catch (error) {
        console.error("Failed to save call analysis to IDB", error);
    }

    if (dbMode === 'supabase') {
        try {
            await supabaseService.updateCallAnalysisInSupabase(callId, analysisResult);
        } catch (error) {
            console.error("Supabase failed to update call analysis", error);
        }
    }
}

// --- TASKS ---
export async function getTasks(): Promise<Task[]> {
    if (dbMode === 'supabase') {
        try {
            const tasks = await supabaseService.getTasksFromSupabase();
            await idbService.upsertTasksToIdb(tasks);
            return tasks;
        } catch (error) {
            console.error("Supabase failed to get tasks, falling back to IDB", (error as Error).message);
            dbMode = 'indexedDB';
            return idbService.getTasksFromIdb();
        }
    }
    return idbService.getTasksFromIdb();
}

export async function addTask(content: string): Promise<Task> {
    let newTask: Task;
    if (dbMode === 'supabase') {
        try {
            newTask = await supabaseService.addTaskToSupabase(content);
        } catch (error) {
            console.error("Supabase failed to add task", (error as Error).message);
            throw error;
        }
    } else {
        newTask = {
            id: `local-task-${Date.now()}`,
            created_at: new Date().toISOString(),
            content,
            is_completed: false,
        };
    }
    const existingTasks = await idbService.getTasksFromIdb();
    await idbService.upsertTasksToIdb([newTask, ...existingTasks]);
    return newTask;
}

export async function updateTask(taskId: string, updates: Partial<Pick<Task, 'content' | 'is_completed'>>): Promise<Task> {
    let updatedTask: Task;
     if (dbMode === 'supabase') {
        try {
            updatedTask = await supabaseService.updateTaskInSupabase(taskId, updates);
        } catch (error) {
            console.error("Supabase failed to update task", (error as Error).message);
            throw error;
        }
    } else {
        const tasks = await idbService.getTasksFromIdb();
        const taskToUpdate = tasks.find(t => t.id === taskId);
        if (!taskToUpdate) throw new Error("Task not found in local DB");
        updatedTask = { ...taskToUpdate, ...updates };
    }

    const tasks = await idbService.getTasksFromIdb();
    const updatedTasks = tasks.map(t => t.id === taskId ? updatedTask : t);
    await idbService.upsertTasksToIdb(updatedTasks);
    return updatedTask;
}

export async function deleteTask(taskId: string): Promise<void> {
    await idbService.deleteTaskFromIdb(taskId);
    if (dbMode === 'supabase') {
        try {
            await supabaseService.deleteTaskFromSupabase(taskId);
        } catch (error) {
            console.error("Supabase failed to delete task", (error as Error).message);
            // Optionally, queue this for later sync if offline mode was more robust
        }
    }
}

// --- KNOWLEDGE BASE ---
export function getKnowledgeBase(): string {
    return MOCK_KNOWLEDGE_BASE.articles.map(a => `## ${a.title}\n${a.content}`).join('\n\n');
}

// --- TTS GENERATIONS ---
export async function getTtsGenerations(): Promise<TtsGeneration[]> {
    if (dbMode === 'supabase') {
        try {
            const generations = await supabaseService.getTtsGenerationsFromSupabase();
            await idbService.upsertTtsGenerationsToIdb(generations);
            return generations;
        } catch (error) {
            console.error("Supabase failed to get TTS generations, falling back to IDB", (error as Error).message);
            dbMode = 'indexedDB';
            return idbService.getTtsGenerationsFromIdb();
        }
    }
    return idbService.getTtsGenerationsFromIdb();
}

export async function saveTtsGeneration(generationData: {
    input_text: string;
    audio_url: string;
    voice_id: string;
    user_id?: string;
}): Promise<TtsGeneration> {
    const newGeneration: Omit<TtsGeneration, 'id' | 'created_at'> & { user_id?: string } = {
        ...generationData,
    };

    if (dbMode === 'supabase') {
        try {
            const syncedGenerations = await supabaseService.upsertTtsGenerationsToSupabase([newGeneration] as TtsGeneration[]);
            await idbService.upsertTtsGenerationsToIdb(syncedGenerations);
            return syncedGenerations[0];
        } catch (error) {
            console.error("Supabase sync failed for TTS generation", (error as Error).message);
            throw error;
        }
    } else {
        const localGeneration: TtsGeneration = {
            ...newGeneration,
            id: `local-${Date.now()}`,
            created_at: new Date().toISOString(),
        };
        const existing = await idbService.getTtsGenerationsFromIdb();
        await idbService.upsertTtsGenerationsToIdb([localGeneration, ...existing]);
        return localGeneration;
    }
}

// --- CHATBOT MESSAGES ---
export async function getChatbotMessages(): Promise<ChatMessage[]> {
    return idbService.getChatbotMessagesFromIdb();
}

export async function saveChatMessage(message: ChatMessage): Promise<void> {
    await idbService.upsertChatbotMessagesToIdb([message]);
}

export async function clearChatbotMessages(): Promise<void> {
    await idbService.clearChatbotMessagesFromIdb();
}

// --- FEEDBACK ---
export async function submitFeedback(feedbackText: string): Promise<void> {
    const newFeedback: Feedback = {
        id: `feedback-${Date.now()}`,
        created_at: new Date().toISOString(),
        feedback_text: feedbackText
    };

    await idbService.upsertFeedbackToIdb([newFeedback]);
    if (dbMode === 'supabase') {
        try {
            await supabaseService.saveFeedbackToSupabase(feedbackText);
        } catch (error) {
            console.error("Supabase failed to save feedback", (error as Error).message);
        }
    }
}

export async function submitAgentFeedback(agent_id: string, session_id: string, transcript: LiveTranscript[], feedback_text: string): Promise<void> {
    const feedback: Omit<AgentFeedback, 'id' | 'created_at'> = {
        agent_id,
        session_id,
        transcript,
        feedback_text,
    };

    const fullFeedback: AgentFeedback = {
        ...feedback,
        id: `agent-feedback-${session_id}`,
        created_at: new Date().toISOString()
    };

    await idbService.upsertAgentFeedbackToIdb([fullFeedback]);

    if (dbMode === 'supabase') {
        try {
            await supabaseService.saveAgentFeedbackToSupabase(feedback);
        } catch (error) {
            console.error("Supabase failed to save agent feedback", (error as Error).message);
        }
    }
}
