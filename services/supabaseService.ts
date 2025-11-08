
import { createClient } from '@supabase/supabase-js';
import { Agent, Voice, CallLog, TtsGeneration, ChatMessage, AgentFeedback, CallAnalysisResult, LiveTranscript, TranscriptSegment, Task, Booking } from '../types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error("Supabase credentials are missing. Please set VITE_SUPABASE_URL and VITE_SUPABASE_KEY in your environment.");
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// AGENTS
export const getAgentsFromSupabase = async (): Promise<Agent[]> => {
    const { data, error } = await supabase.from('agents').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    // Map snake_case from DB to camelCase in application
    return data.map(agent => ({
        id: agent.id,
        name: agent.name,
        description: agent.description || '',
        voice: agent.voice,
        systemPrompt: agent.system_prompt,
        firstSentence: agent.first_sentence || '',
        thinkingMode: agent.thinking_mode,
        avatarUrl: null, // The 'avatar_url' column does not exist in the schema.
        tools: agent.tools || [],
    }));
};

export const upsertAgentsToSupabase = async (agents: Agent[]): Promise<Agent[]> => {
    const newAgentPayloads: any[] = [];
    const existingAgents: Agent[] = [];

    for (const agent of agents) {
        if (agent.id.startsWith('new-agent-')) {
            const { id, systemPrompt, firstSentence, thinkingMode, avatarUrl, ...rest } = agent;
            newAgentPayloads.push({
                ...rest,
                system_prompt: systemPrompt,
                first_sentence: firstSentence,
                thinking_mode: thinkingMode,
            });
        } else {
            existingAgents.push(agent);
        }
    }
    
    let createdAgents: Agent[] = [];

    if (newAgentPayloads.length > 0) {
        const { data, error } = await supabase.from('agents').insert(newAgentPayloads).select();
        if (error) {
            console.error("Supabase failed to insert new agents:", error);
            throw error;
        }
        createdAgents = data.map(dbAgent => ({
            id: dbAgent.id,
            name: dbAgent.name,
            description: dbAgent.description || '',
            voice: dbAgent.voice,
            systemPrompt: dbAgent.system_prompt,
            firstSentence: dbAgent.first_sentence || '',
            thinkingMode: dbAgent.thinking_mode,
            avatarUrl: null,
            tools: dbAgent.tools || [],
        }));
    }

    if (existingAgents.length > 0) {
        const existingAgentsForSupabase = existingAgents.map(agent => {
            const { systemPrompt, firstSentence, thinkingMode, avatarUrl, ...rest } = agent;
            return {
                ...rest,
                system_prompt: systemPrompt,
                first_sentence: firstSentence,
                thinking_mode: thinkingMode,
            };
        });
        const { error } = await supabase.from('agents').upsert(existingAgentsForSupabase, { onConflict: 'id' });
        if (error) {
            console.error("Supabase failed to upsert existing agents:", error);
            throw error;
        }
    }

    return [...createdAgents, ...existingAgents];
};


export const updateAgentInSupabase = async (agent: Agent) => {
    // Map camelCase properties to snake_case for Supabase.
    const { id, systemPrompt, firstSentence, thinkingMode, avatarUrl, ...rest } = agent;
    const updatePayload = {
        ...rest, // includes name, description, voice, tools
        system_prompt: systemPrompt,
        first_sentence: firstSentence,
        thinking_mode: thinkingMode,
        // avatar_url is removed as the column does not exist.
    };
    
    const { error } = await supabase.from('agents').update(updatePayload).eq('id', agent.id);
    if (error) throw error;
};

export const deleteAgentFromSupabase = async (agentId: string) => {
    const { error } = await supabase.from('agents').delete().eq('id', agentId);
    if (error) throw error;
};

// VOICES
export const getVoicesFromSupabase = async (): Promise<Voice[]> => {
    const { data, error } = await supabase.from('voices').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    // The data from Supabase won't have a `tags` property. To conform to the `Voice` type, we add an empty array.
    return data.map(v => ({...v, tags: [] })) as Voice[];
};

export const upsertVoicesToSupabase = async (voices: Voice[]) => {
    // The 'voices' table in Supabase does not have a 'tags' column.
    // We must remove it from the payload before upserting.
    const voicesForSupabase = voices.map(({ tags, ...restOfVoice }) => restOfVoice);

    const { error } = await supabase.from('voices').upsert(voicesForSupabase, { onConflict: 'id' });
    if (error) {
        // Log the full error object for better debugging
        console.error("Supabase failed to upsert voices:", error);
        throw error;
    }
};

export const saveEmotionTagForVoice = async (voiceId: string, emotionTag: string): Promise<void> => {
    // Fetch existing tags first
    const { data: existingData, error: selectError } = await supabase
        .from('voices_tags_backup')
        .select('tags')
        .eq('id', voiceId)
        .single();

    // PGRST116 = 'single row not found', which is a normal case for the first tag.
    if (selectError && selectError.code !== 'PGRST116') {
        console.error("Supabase failed to select existing tags:", selectError);
        throw selectError;
    }

    const existingTags = existingData?.tags ? existingData.tags.split(', ') : [];
    if (!existingTags.includes(emotionTag)) {
        existingTags.push(emotionTag);
    }
    
    const newTags = existingTags.join(', ');

    const { error: upsertError } = await supabase
        .from('voices_tags_backup')
        .upsert({ id: voiceId, tags: newTags }, { onConflict: 'id' });

    if (upsertError) {
        console.error("Supabase failed to save emotion tag:", upsertError);
        throw upsertError;
    }
};

export const getCustomVoiceTags = async (): Promise<Map<string, string[]>> => {
    const { data, error } = await supabase.from('voices_tags_backup').select('id, tags');
    if (error) {
        // Let the caller handle the error. This provides more flexibility and better error reporting.
        throw error;
    }
    const tagMap = new Map<string, string[]>();
    if (data) {
        data.forEach(item => {
            if (item.id && item.tags) {
                tagMap.set(item.id, item.tags.split(',').map((t: string) => t.trim()).filter(Boolean));
            }
        });
    }
    return tagMap;
};

export const updateCustomVoiceTags = async (voiceId: string, tags: string[]): Promise<void> => {
    const tagsString = tags.join(', ');
    const { error } = await supabase.from('voices_tags_backup').upsert({ id: voiceId, tags: tagsString }, { onConflict: 'id' });
    if (error) {
        console.error("Supabase failed to update custom voice tags:", error);
        throw error;
    }
};


// CALL LOGS
export const getCallLogsFromSupabase = async (): Promise<CallLog[]> => {
    const { data, error } = await supabase.from('call_logs').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data.map(log => ({
        ...log,
        analysisResult: log.analysis_result,
        shortAnalysis: log.short_analysis,
    }));
}

export const upsertCallLogsToSupabase = async (logs: CallLog[]) => {
    const sanitizedLogs = logs.map(log => ({
        call_id: log.call_id,
        created_at: log.created_at,
        duration: log.duration,
        from: log.from,
        to: log.to,
        recording_url: log.recording_url,
        concatenated_transcript: log.concatenated_transcript,
        transcript: log.transcript,
        analysis_result: log.analysisResult,
        short_analysis: log.shortAnalysis,
    }));
    const { error } = await supabase.from('call_logs').upsert(sanitizedLogs, { onConflict: 'call_id' });
    if (error) throw error;
};

export const updateCallAnalysisInSupabase = async (callId: string, analysisResult: CallAnalysisResult): Promise<void> => {
    const { error } = await supabase
        .from('call_logs')
        .update({ 
            analysis_result: analysisResult,
            short_analysis: analysisResult.summary 
        })
        .eq('call_id', callId);

    if (error) {
        console.error("Supabase failed to update call analysis:", error);
        throw error;
    }
};

export const updateCallTranscriptAndAnalysis = async (callId: string, transcript: TranscriptSegment[], analysis: string): Promise<void> => {
    const concatenated_transcript = transcript.map(s => `${s.user === 'agent' ? 'Agent' : 'Customer'}: ${s.text}`).join('\n');
    const { error } = await supabase
      .from('call_logs')
      .update({ 
          transcript: transcript, 
          short_analysis: analysis,
          concatenated_transcript: concatenated_transcript,
      })
      .eq('call_id', callId);
  
    if (error) {
      console.error("Supabase failed to update transcript and analysis:", error);
      throw error;
    }
};

// TASKS
export const getTasksFromSupabase = async (): Promise<Task[]> => {
    const { data, error } = await supabase.from('tasks').select('*').order('created_at', { ascending: true });
    if (error) throw error;
    return data.map(task => ({
        id: task.id,
        created_at: task.created_at,
        content: task.content,
        is_completed: task.is_completed,
    }));
};

export const addTaskToSupabase = async (taskContent: string): Promise<Task> => {
    const { data, error } = await supabase
        .from('tasks')
        .insert({ content: taskContent, is_completed: false })
        .select()
        .single();

    if (error) throw error;
    return {
        id: data.id,
        created_at: data.created_at,
        content: data.content,
        is_completed: data.is_completed,
    };
};

export const updateTaskInSupabase = async (taskId: string, updates: Partial<Pick<Task, 'content' | 'is_completed'>>): Promise<Task> => {
    const { data, error } = await supabase
        .from('tasks')
        .update(updates)
        .eq('id', taskId)
        .select()
        .single();
    
    if (error) throw error;
    return {
        id: data.id,
        created_at: data.created_at,
        content: data.content,
        is_completed: data.is_completed,
    };
};

export const deleteTaskFromSupabase = async (taskId: string): Promise<void> => {
    const { error } = await supabase.from('tasks').delete().eq('id', taskId);
    if (error) throw error;
};

// CRM BOOKINGS
export const getBookingsFromSupabase = async (): Promise<Booking[]> => {
    const { data, error } = await supabase.from('bookings').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data.map(booking => ({
        id: booking.id,
        passengerName: booking.passenger_name,
        pnr: booking.pnr,
        email: booking.email,
        flightNumber: booking.flight_number,
        origin: booking.origin,
        destination: booking.destination,
        flightDate: booking.flight_date,
        status: booking.status,
        notes: booking.notes,
        createdAt: booking.created_at,
    }));
};

export const upsertBookingsToSupabase = async (bookings: Booking[]): Promise<Booking[]> => {
    const bookingPayloads = bookings.map(booking => ({
        id: booking.id.startsWith('booking-') || booking.id.startsWith('imported-') ? undefined : booking.id,
        passenger_name: booking.passengerName,
        pnr: booking.pnr,
        email: booking.email,
        flight_number: booking.flightNumber,
        origin: booking.origin,
        destination: booking.destination,
        flight_date: booking.flightDate,
        status: booking.status,
        notes: booking.notes,
    }));

    const { data, error } = await supabase.from('bookings').upsert(bookingPayloads, { onConflict: 'pnr' }).select();
    if (error) {
        console.error("Supabase failed to upsert bookings:", error);
        throw error;
    }
    return data.map(booking => ({
        id: booking.id,
        passengerName: booking.passenger_name,
        pnr: booking.pnr,
        email: booking.email,
        flightNumber: booking.flight_number,
        origin: booking.origin,
        destination: booking.destination,
        flightDate: booking.flight_date,
        status: booking.status,
        notes: booking.notes,
        createdAt: booking.created_at,
    }));
};

export const deleteBookingFromSupabase = async (pnr: string): Promise<void> => {
    const { error } = await supabase.from('bookings').delete().eq('pnr', pnr);
    if (error) throw error;
};

// TTS GENERATIONS
export const getTtsGenerationsFromSupabase = async (): Promise<TtsGeneration[]> => {
    const { data, error } = await supabase.from('tts_generations').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data;
};

export const upsertTtsGenerationsToSupabase = async (generations: TtsGeneration[]): Promise<TtsGeneration[]> => {
    const generationPayloads = generations.map(gen => ({
        ...gen,
        id: gen.id?.startsWith('local-') ? undefined : gen.id,
    }));

    const { data, error } = await supabase.from('tts_generations').upsert(generationPayloads).select();
    
    if (error) {
        console.error("Supabase failed to upsert TTS generations:", error);
        throw error;
    }
    return data;
};


// STORAGE
export const uploadChatImage = async (file: File): Promise<string> => {
    const filePath = `public/${Date.now()}-${file.name}`;
    const { data, error } = await supabase.storage
        .from('eburon-chat-images')
        .upload(filePath, file);

    if (error) {
        console.error("Supabase storage error (uploadChatImage):", error);
        throw error;
    }

    const { data: publicUrlData } = supabase.storage
        .from('eburon-chat-images')
        .getPublicUrl(data.path);

    if (!publicUrlData || !publicUrlData.publicUrl) {
        throw new Error("Could not get public URL for the uploaded image.");
    }

    return publicUrlData.publicUrl;
};

export const uploadTtsAudio = async (audioBlob: Blob): Promise<string> => {
    const fileName = `tts-generation-${Date.now()}.wav`;
    const filePath = `public/${fileName}`;

    const { data, error } = await supabase.storage
        .from('eburon-audio')
        .upload(filePath, audioBlob, {
            contentType: 'audio/wav',
            upsert: false,
        });

    if (error) {
        console.error("Supabase storage error (uploadTtsAudio):", error);
        throw error;
    }

    const { data: publicUrlData } = supabase.storage
        .from('eburon-audio')
        .getPublicUrl(data.path);

    if (!publicUrlData || !publicUrlData.publicUrl) {
        throw new Error("Could not get public URL for the uploaded TTS audio.");
    }
    
    return publicUrlData.publicUrl;
};


// FEEDBACK
export const saveFeedbackToSupabase = async (feedbackText: string): Promise<void> => {
    const { error } = await supabase
        .from('feedback')
        .insert({ feedback_text: feedbackText });

    if (error) {
        console.error("Supabase failed to save feedback:", error);
        throw error;
    }
};

export const saveAgentFeedbackToSupabase = async (feedback: Omit<AgentFeedback, 'id' | 'created_at'>): Promise<void> => {
    const { error } = await supabase
        .from('agent_feedback')
        .insert(feedback);

    if (error) {
        console.error("Supabase failed to save agent feedback:", error);
        throw error;
    }
};
