
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Type } from '@google/genai';
import { createAudioBlob, createFullAudioPart } from './utils/audio';
import { uploadToCatsone } from './services/catsoneService';

// Helper Icon Components
const MicrophoneIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
        <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
        <line x1="12" y1="19" x2="12" y2="22"></line>
    </svg>
);

const StopIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="10" height="10" x="7" y="7" rx="1" />
    </svg>
);

const SaveIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2-2z"></path>
        <polyline points="17 21 17 13 7 13 7 21"></polyline>
        <polyline points="7 3 7 8 15 8"></polyline>
    </svg>
);

const DownloadIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
    </svg>
);

const SparklesIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M12 3L9.27 9.27L3 12l6.27 2.73L12 21l2.73-6.27L21 12l-6.27-2.73L12 3z" />
        <path d="M5 3v4" />
        <path d="M19 3v4" />
        <path d="M3 19h4" />
        <path d="M17 19h4" />
    </svg>
);

const CheckIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
);

const UploadIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="17 12 12 7 7 12"></polyline>
        <line x1="12" y1="7" x2="12" y2="21"></line>
    </svg>
);

interface Analysis {
    summaryOfFacts: string;
    motivationalProfile: string;
    communicationStyle: string;
    mbtiProfile: string;
    nlpProfile: string; // VAK profile
    recommendation: string;
}

const App: React.FC = () => {
    // Call & Transcription State
    const [isListening, setIsListening] = useState<boolean>(false);
    const [callInProgress, setCallInProgress] = useState<boolean>(false);
    const [statusMessage, setStatusMessage] = useState<string>('Připraven k zahájení hovoru');
    const [transcription, setTranscription] = useState<string>('');
    
    // Preparation State
    const [positionDescription, setPositionDescription] = useState<string>('');
    const [cv, setCv] = useState<string>('');
    const [interviewScript, setInterviewScript] = useState<string>('');
    const [isGeneratingScript, setIsGeneratingScript] = useState<boolean>(false);

    // Analysis State
    const [analysis, setAnalysis] = useState<Analysis | null>(null);
    const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
    const [analysisError, setAnalysisError] = useState<string | null>(null);

    // Client Summary State
    const [clientSummary, setClientSummary] = useState<string>('');
    const [isGeneratingClientSummary, setIsGeneratingClientSummary] = useState<boolean>(false);

    // Export & Upload State
    const [candidateId, setCandidateId] = useState<string>('');
    const [isUploading, setIsUploading] = useState<boolean>(false);
    const [uploadMessage, setUploadMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
    const [uploadSelection, setUploadSelection] = useState<'transcription' | 'analysis' | 'customSummary'>('transcription');
    const [uploadSuccessForCandidateId, setUploadSuccessForCandidateId] = useState<string | null>(null);

    // Refs
    const sessionPromiseRef = useRef<Promise<any> | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const processorRef = useRef<ScriptProcessorNode | null>(null);
    const transcriptionRef = useRef<string>('');
    const lastUiUpdateRef = useRef<number>(0);
    const isListeningRef = useRef<boolean>(false);
    const recordedAudioChunksRef = useRef<Float32Array[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        isListeningRef.current = isListening;
    }, [isListening]);

    const cleanup = useCallback(() => {
        streamRef.current?.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        if (processorRef.current) {
            processorRef.current.disconnect();
            processorRef.current = null;
        }
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
            audioContextRef.current.close().catch(e => console.error("Error closing AudioContext:", e));
            audioContextRef.current = null;
        }
    }, []);

    const handlePauseRecording = useCallback(() => {
        setIsListening(false);
        setStatusMessage('Nahrávání pozastaveno. Pokračujte v nahrávání nebo ukončete hovor.');
        if (sessionPromiseRef.current) {
            sessionPromiseRef.current.then(session => session.close());
            sessionPromiseRef.current = null;
        }
        cleanup();
        setTranscription(transcriptionRef.current);
    }, [cleanup]);

    const handleStartRecording = useCallback(async () => {
        if (isListeningRef.current) return;
        if (!callInProgress) {
            setCallInProgress(true);
            setTranscription('');
            setAnalysis(null);
            setClientSummary('');
            setAnalysisError(null);
            transcriptionRef.current = '';
            recordedAudioChunksRef.current = [];
            setUploadMessage(null);
            setUploadSuccessForCandidateId(null);
        } else {
             transcriptionRef.current += '\n--- Nahrávání obnoveno ---\n';
             setTranscription(transcriptionRef.current);
        }
        setIsListening(true);
        setStatusMessage('Žádám o přístup k mikrofonu...');
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
            setStatusMessage('Připojování k serveru...');
            sessionPromiseRef.current = ai.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-09-2025',
                callbacks: {
                    onopen: () => {
                        setStatusMessage('Naslouchám...');
                        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
                        const source = audioContextRef.current.createMediaStreamSource(stream);
                        processorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);
                        processorRef.current.onaudioprocess = (audioProcessingEvent) => {
                            const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                            const pcmBlob = createAudioBlob(inputData);
                            sessionPromiseRef.current?.then((session) => {
                                if (isListeningRef.current) session.sendRealtimeInput({ media: pcmBlob });
                            });
                            recordedAudioChunksRef.current.push(inputData.slice());
                        };
                        source.connect(processorRef.current);
                        processorRef.current.connect(audioContextRef.current.destination);
                    },
                    onmessage: (message: LiveServerMessage) => {
                        let shouldUpdateUi = false;
                        if (message.serverContent?.inputTranscription) {
                            const text = message.serverContent.inputTranscription.text;
                            transcriptionRef.current += text;
                            if (Date.now() - lastUiUpdateRef.current > 250) {
                                shouldUpdateUi = true;
                                lastUiUpdateRef.current = Date.now();
                            }
                        }
                        if (message.serverContent?.turnComplete) {
                            transcriptionRef.current += ' ';
                            shouldUpdateUi = true;
                        }
                        if (shouldUpdateUi) setTranscription(transcriptionRef.current);
                    },
                    onerror: (e: ErrorEvent) => {
                        console.error('Chyba spojení:', e);
                        setStatusMessage(`Chyba: ${e.message}. Nahrávání pozastaveno.`);
                        if (isListeningRef.current) handlePauseRecording();
                    },
                    onclose: (e: CloseEvent) => {
                        console.log(`Spojení ukončeno: Kód=${e.code}, Důvod='${e.reason}', Bylo čisté=${e.wasClean}`);
                        if (isListeningRef.current) {
                           setStatusMessage('Spojení přerušeno. Nahrávání pozastaveno.');
                           setTranscription(transcriptionRef.current);
                           cleanup();
                           setIsListening(false);
                        }
                    },
                },
                config: { inputAudioTranscription: {}, responseModalities: [Modality.AUDIO] },
            });
        } catch (error) {
            console.error('Nepodařilo se spustit nahrávání:', error);
            setStatusMessage('Chyba: Mikrofon není dostupný.');
            setIsListening(false);
            setCallInProgress(false);
            cleanup();
        }
    }, [callInProgress, cleanup, handlePauseRecording]);
    
    const handleEndCall = useCallback(() => {
        if (isListeningRef.current) handlePauseRecording();
        setCallInProgress(false);
        setStatusMessage('Hovor ukončen. Můžete vygenerovat analýzu nebo přepis uložit.');
    }, [handlePauseRecording]);

    const handleGenerateScript = async () => {
        if (!positionDescription && !cv) {
            alert("Prosím, vložte popis pozice nebo životopis pro vygenerování skriptu.");
            return;
        }
        setIsGeneratingScript(true);
        setInterviewScript('');
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
            const prompt = `Jsi HR expert. Na základě následujícího popisu pozice a životopisu kandidáta vytvoř skript pro pohovor. Cílem je ověřit osobnostní a motivační profil kandidáta.

Zahrň:
- 3-5 otázek pro odhad MBTI profilu.
- 3-4 otázky pro odhad NLP (VAK) profilu (zaměřené na vizuální, auditivní, nebo kinestetické vnímání).

Formátuj odpověď jako přehledný seznam otázek v češtině.

Popis pozice:
---
${positionDescription || "Není uvedeno"}
---

Životopis kandidáta:
---
${cv || "Není uveden"}
---`;
            const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
            setInterviewScript(response.text);
        } catch (error) {
            console.error("Chyba při generování skriptu:", error);
            setInterviewScript("Nepodařilo se vygenerovat skript. Zkuste to prosím znovu.");
        } finally {
            setIsGeneratingScript(false);
        }
    };
    
    const analyzeTranscript = async (text: string, audioChunks: Float32Array[] | null) => {
        setIsAnalyzing(true);
        setAnalysisError(null);
        setAnalysis(null);
        setClientSummary('');
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
            const prompt = `Jsi expertní HR analytik. Tvým úkolem je na základě následujícího přepisu ${audioChunks ? "A PŘILOŽENÉ AUDIO NAHRÁVKY" : ""} telefonního hovoru vyhodnotit kandidáta.

Pro každou z následujících kategorií poskytni stručnou analýzu (max 2 věty). Mluv v češtině.
1.  **summaryOfFacts**: Stručný, faktický souhrn toho, co kandidát řekl, ve formě odrážek.
2.  **motivationalProfile**: Co kandidáta nejvíce motivuje (Jistota, Peníze, Růst, Status, Smysl)?
3.  **communicationStyle**: Popiš jeho styl komunikace (Dominantní, Analytický, Kooperativní, Opatrný).
4.  **mbtiProfile**: Odhadni kandidátův MBTI typ (např. INTJ, ESFP) a stručně zdůvodni.
5.  **nlpProfile**: Odhadni kandidátův NLP profil (Vizuální, Auditivní, Kinestetický) a stručně zdůvodni.
6.  **recommendation**: Jak s kandidátem dále efektivně komunikovat?

Přepis:
---
${text}`;
            
            const parts: any[] = [{ text: prompt }];
            if (audioChunks && audioChunks.length > 0) {
                parts.push(createFullAudioPart(audioChunks));
            }

            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: { parts },
                config: {
                    responseMimeType: "application/json",
                    responseSchema: {
                        type: Type.OBJECT,
                        properties: {
                            summaryOfFacts: { type: Type.STRING },
                            motivationalProfile: { type: Type.STRING },
                            communicationStyle: { type: Type.STRING },
                            mbtiProfile: { type: Type.STRING },
                            nlpProfile: { type: Type.STRING },
                            recommendation: { type: Type.STRING },
                        }
                    }
                }
            });
    
            const jsonResponse = JSON.parse(response.text);
            setAnalysis(jsonResponse);
    
        } catch (error) {
            console.error("Chyba při analýze:", error);
            setAnalysisError("Nepodařilo se vygenerovat analýzu. Zkuste to prosím znovu.");
        } finally {
            setIsAnalyzing(false);
        }
    };

    const handleDownloadAndAnalyze = () => {
        if (!transcription) return;
        const blob = new Blob([transcription], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `prepis-hovoru-${candidateId || 'kandidat'}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        analyzeTranscript(transcription, recordedAudioChunksRef.current);
    };

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (file.type !== 'text/plain') {
            setStatusMessage('Chyba: Nahrávejte prosím pouze soubory .txt');
            return;
        }
        const reader = new FileReader();
        reader.onload = async (e) => {
            const text = e.target?.result as string;
            if (text) {
                setTranscription(text);
                transcriptionRef.current = text;
                setCallInProgress(false);
                recordedAudioChunksRef.current = [];
                await analyzeTranscript(text, null);
            }
        };
        reader.readAsText(file);
        event.target.value = '';
    };

    const handleGenerateClientSummary = async (type: 'email' | 'assessment') => {
        if (!analysis) return;
        setIsGeneratingClientSummary(true);
        setClientSummary('');
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
            const prompt = `Jsi HR konzultant. Tvým úkolem je vytvořit profesionální výstup pro klienta.

**Kontext:**
- **Pozice:** ${positionDescription || "Není specifikována"}
- **Kandidát (CV):** ${cv || "Není přiloženo"}
- **Analýza z pohovoru:**
  - Shrnutí: ${analysis.summaryOfFacts}
  - Motivace: ${analysis.motivationalProfile}
  - Komunikace: ${analysis.communicationStyle}
  - MBTI: ${analysis.mbtiProfile}
  - NLP: ${analysis.nlpProfile}
  - Doporučení: ${analysis.recommendation}

**Úkol:**
Na základě všech těchto informací vygeneruj **${type === 'email' ? 'email pro klienta' : 'strukturované hodnocení (assessment) pro klienta'}**.

- **Email:** Napiš souvislý, profesionální a stručný email. Shrň nejdůležitější zjištění a uveď jasné doporučení.
- **Assessment:** Vytvoř strukturovaný dokument s nadpisy: Shrnutí, Silné stránky, Oblasti k zvážení, Závěr a doporučení.

Výstup musí být v češtině.`;
            const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
            setClientSummary(response.text);
        } catch (error) {
            console.error("Chyba při generování shrnutí pro klienta:", error);
            setClientSummary("Nepodařilo se vygenerovat shrnutí. Zkuste to prosím znovu.");
        } finally {
            setIsGeneratingClientSummary(false);
        }
    };
    
    const handleSaveToCatsone = async () => {
        let contentToUpload = '';
        let fileNamePrefix = '';
        if (uploadSelection === 'analysis' && analysis) {
            contentToUpload = `HLOUBKOVÁ ANALÝZA\n======\n\nSHRNUTÍ FAKTŮ\n---\n${analysis.summaryOfFacts}\n\nMOTIVAČNÍ PROFIL\n---\n${analysis.motivationalProfile}\n\nKOMUNIKAČNÍ STYL\n---\n${analysis.communicationStyle}\n\nODHADOVANÝ MBTI PROFIL\n---\n${analysis.mbtiProfile}\n\nODHADOVANÝ NLP PROFIL\n---\n${analysis.nlpProfile}\n\nDOPORUČENÍ\n---\n${analysis.recommendation}`;
            fileNamePrefix = 'analyza';
        } else if (uploadSelection === 'customSummary' && clientSummary) {
            contentToUpload = clientSummary;
            fileNamePrefix = 'shrnuti-pro-klienta';
        } else {
            contentToUpload = transcription;
            fileNamePrefix = 'prepis';
        }
        
        if (!candidateId || !contentToUpload) {
            setUploadMessage({ type: 'error', text: 'Prosím, vyplňte ID kandidáta a ujistěte se, že je obsah k nahrání vygenerován.' });
            return;
        }
        setIsUploading(true);
        setUploadMessage(null);
        try {
            const result = await uploadToCatsone(candidateId, contentToUpload, uploadSelection as any);
            setUploadMessage({ type: 'success', text: result.message });
            setUploadSuccessForCandidateId(candidateId);
        } catch (error: any) {
            setUploadMessage({ type: 'error', text: error.message || 'Neznámá chyba při nahrávání.' });
        } finally {
            setIsUploading(false);
        }
    };
    
    const canAnalyzeAndExport = (!callInProgress && transcription.length > 0);
    const isUploadedForCurrentCandidate = uploadSuccessForCandidateId === candidateId && !!candidateId;

    return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gray-50 dark:bg-gray-900 font-sans">
            <div className="w-full max-w-7xl mx-auto space-y-8">
                <header className="text-center">
                    <h1 className="text-4xl md:text-5xl font-bold text-gray-800 dark:text-white">HR Asistent pro pohovory</h1>
                    <p className="text-lg text-gray-600 dark:text-gray-300 mt-2">{statusMessage}</p>
                </header>

                {/* --- Příprava --- */}
                <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 md:p-8 space-y-4">
                    <h2 className="text-2xl font-semibold text-center text-gray-700 dark:text-gray-200">Příprava na hovor</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <textarea value={positionDescription} onChange={(e) => setPositionDescription(e.target.value)} placeholder="Vložte popis pozice..." className="w-full h-24 p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
                        <textarea value={cv} onChange={(e) => setCv(e.target.value)} placeholder="Vložte životopis kandidáta..." className="w-full h-24 p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
                    </div>
                    <div className="text-center">
                        <button onClick={handleGenerateScript} disabled={isGeneratingScript} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-400">
                            {isGeneratingScript ? 'Generuji...' : 'Vygenerovat skript pro pohovor'}
                        </button>
                    </div>
                    {interviewScript && (
                        <div className="pt-4">
                            <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300">Skript pro pohovor:</h3>
                            <textarea readOnly value={interviewScript} className="whitespace-pre-wrap w-full mt-2 p-4 h-40 border-2 rounded-lg bg-gray-50 dark:bg-gray-700 resize-y" />
                        </div>
                    )}
                </div>

                <main className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 md:p-8 space-y-6">
                    <div className="flex flex-col items-center">
                        <button
                            onClick={isListening ? handlePauseRecording : handleStartRecording}
                            className={`flex items-center justify-center w-24 h-24 rounded-full transition-all duration-300 ease-in-out focus:outline-none focus:ring-4 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${isListening ? 'bg-red-500 hover:bg-red-600 text-white focus:ring-red-400 pulsing-rec' : 'bg-green-500 hover:bg-green-600 text-white focus:ring-green-400'}`}
                        >
                            {isListening ? <StopIcon className="w-10 h-10"/> : <MicrophoneIcon className="w-10 h-10"/>}
                        </button>
                        {callInProgress && (
                             <button onClick={handleEndCall} className="mt-4 px-6 py-2 border border-red-500 text-red-500 rounded-md hover:bg-red-500 hover:text-white transition-colors duration-200 font-semibold">Ukončit hovor</button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="flex flex-col space-y-2">
                             <div className="flex justify-center items-center gap-4">
                                <label className="text-lg font-semibold">Přepis</label>
                                <button onClick={() => fileInputRef.current?.click()} disabled={isListening || callInProgress} title="Nahrát a analyzovat existující přepis (.txt)" className="flex items-center gap-2 px-3 py-1 border rounded text-sm disabled:opacity-50"><UploadIcon className="w-4 h-4" /><span>Nahrát...</span></button>
                                <input type="file" ref={fileInputRef} onChange={handleFileChange} accept=".txt,text/plain" className="hidden"/>
                            </div>
                            <textarea readOnly value={transcription || "Zde se zobrazí přepis v reálném čase..."} className="w-full h-96 lg:h-[30rem] p-4 border-2 rounded-lg bg-gray-50 dark:bg-gray-700 resize-none"/>
                        </div>
                        <div className="flex flex-col space-y-3">
                            <h2 className="text-xl font-semibold text-center">Hloubková analýza</h2>
                            {isAnalyzing ? <div className="text-center p-4">Analyzuji...</div> : analysisError ? <div className="text-center text-red-500 p-4">{analysisError}</div> : analysis ? (
                                <div className="space-y-2">
                                    <p><strong>Shrnutí faktů:</strong> {analysis.summaryOfFacts}</p>
                                    <p><strong>Motivační profil:</strong> {analysis.motivationalProfile}</p>
                                    <p><strong>Styl komunikace:</strong> {analysis.communicationStyle}</p>
                                    <p><strong>Odhad MBTI:</strong> {analysis.mbtiProfile}</p>
                                    <p><strong>Odhad NLP (VAK):</strong> {analysis.nlpProfile}</p>
                                    <p><strong>Doporučení:</strong> {analysis.recommendation}</p>
                                </div>
                            ) : <div className="text-center text-gray-500 p-4">Zde se zobrazí analýza po ukončení hovoru.</div>}
                        </div>
                    </div>
                    
                    {canAnalyzeAndExport && (
                        <div className="border-t border-gray-200 dark:border-gray-700 pt-6 space-y-6">
                            <div className="text-center">
                                <button onClick={handleDownloadAndAnalyze} disabled={isAnalyzing} className="flex items-center justify-center gap-2 mx-auto px-6 py-3 border rounded-md text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400">
                                    {isAnalyzing ? <><div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div><span>Generuji...</span></> : <><SparklesIcon className="w-5 h-5" /><span>Stáhnout přepis a vytvořit analýzu</span></>}
                                </button>
                            </div>

                            {/* Client Summary Generation */}
                            {analysis && !analysisError && (
                                <div className="border-t border-gray-200 dark:border-gray-700 pt-6 space-y-4">
                                     <h2 className="text-xl font-semibold text-center">Vytvořit vlastní shrnutí pro klienta</h2>
                                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <textarea value={positionDescription} onChange={(e) => setPositionDescription(e.target.value)} placeholder="Vložte popis pozice (pokud není vyplněn)..." className="w-full h-24 p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
                                        <textarea value={cv} onChange={(e) => setCv(e.target.value)} placeholder="Vložte životopis kandidáta (pokud není vyplněn)..." className="w-full h-24 p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
                                    </div>
                                    <div className="flex justify-center gap-4">
                                        <button onClick={() => handleGenerateClientSummary('email')} disabled={isGeneratingClientSummary} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-400">{isGeneratingClientSummary ? 'Generuji...' : 'Generovat email'}</button>
                                        <button onClick={() => handleGenerateClientSummary('assessment')} disabled={isGeneratingClientSummary} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-400">{isGeneratingClientSummary ? 'Generuji...' : 'Generovat hodnocení'}</button>
                                    </div>
                                    {clientSummary && <textarea readOnly value={clientSummary} className="whitespace-pre-wrap w-full mt-2 p-4 h-48 border-2 rounded-lg bg-gray-50 dark:bg-gray-700 resize-y" />}
                                </div>
                            )}

                            {/* Catsone Export */}
                            <div className="border-t border-gray-200 dark:border-gray-700 pt-6 space-y-4">
                                <h2 className="text-xl font-semibold text-center">Export do Catsone</h2>
                                <input type="text" value={candidateId} onChange={(e) => setCandidateId(e.target.value)} placeholder="Vložte ID kandidáta" className="w-full max-w-sm mx-auto block p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
                                <fieldset>
                                    <div className="flex items-center justify-center flex-wrap gap-x-6 gap-y-2">
                                        <div className="flex items-center"><input id="up-trans" type="radio" checked={uploadSelection === 'transcription'} onChange={() => setUploadSelection('transcription')} className="h-4 w-4" /><label htmlFor="up-trans" className="ml-2">Nahrát přepis</label></div>
                                        {analysis && <div className="flex items-center"><input id="up-analysis" type="radio" checked={uploadSelection === 'analysis'} onChange={() => setUploadSelection('analysis')} className="h-4 w-4" /><label htmlFor="up-analysis" className="ml-2">Nahrát analýzu</label></div>}
                                        {clientSummary && <div className="flex items-center"><input id="up-custom" type="radio" checked={uploadSelection === 'customSummary'} onChange={() => setUploadSelection('customSummary')} className="h-4 w-4" /><label htmlFor="up-custom" className="ml-2">Nahrát shrnutí pro klienta</label></div>}
                                    </div>
                                </fieldset>
                                {uploadMessage && <div className={`p-3 rounded-md text-center ${uploadMessage.type === 'success' ? 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200' : 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200'}`}>{uploadMessage.text}</div>}
                                <div className="text-center">
                                    <button onClick={handleSaveToCatsone} disabled={isUploading || isUploadedForCurrentCandidate} className={`w-full max-w-xs flex items-center justify-center gap-2 px-6 py-3 border rounded-md text-white transition-colors duration-200 ${isUploadedForCurrentCandidate ? 'bg-teal-600' : 'bg-green-600 hover:bg-green-700'} disabled:bg-gray-400`}>
                                        {isUploading ? <><div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div><span>Nahrávám...</span></> : isUploadedForCurrentCandidate ? <><CheckIcon className="w-5 h-5"/><span>Uloženo</span></> : <><SaveIcon className="w-5 h-5"/><span>Uložit do Catsone</span></>}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
};

export default App;
