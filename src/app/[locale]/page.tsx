'use client';

import { useRef, useEffect, useState } from 'react';
import { Play, Square, Pause, RotateCcw, Download, Monitor, AlertCircle, Mic, MicOff, Video, VideoOff, ChevronDown, Trash2, AlertTriangle, X, Settings, HelpCircle } from 'lucide-react';
import { useScreenRecorder } from '../../hooks/useScreenRecorder';
import { AudioVisualizer } from '../../components/AudioVisualizer';
import dynamic from 'next/dynamic';
import FaceCam from '../../components/FaceCam';

const SEOContent = dynamic(() => import('../../components/SEOContent'), {
    loading: () => <div className="mt-32 h-[800px] animate-pulse bg-white/5 rounded-3xl" />
});
import PermissionHelpModal from '../../components/PermissionHelpModal';
import FeaturesSection from '../../components/FeaturesSection';
import { DonationBanner } from '../../components/DonationBanner';
import { useTranslations } from 'next-intl';

interface RecordingSession {
    id: string;
    url: string;
    date: Date;
}

export default function Page() {
    const t = useTranslations('Hero');
    const tUsage = useTranslations('Usage');
    const {
        prepareRecording,
        beginRecording,
        stopRecording,
        pauseRecording,
        resumeRecording,
        resetRecording,
        isPreparing,
        isRecording,
        isPaused,
        mediaBlobUrl,
        error,
        setError,
        previewStream,
        fileExtension,
        isFaceCamEnabled,
        faceCamStream,
        toggleFaceCam,
        isMicEnabled,
        toggleMic
    } = useScreenRecorder();

    const videoPreviewRef = useRef<HTMLVideoElement>(null);
    const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
    const [selectedMic, setSelectedMic] = useState<string>(''); // '' = Default, 'none' = No Mic
    // const [isPipEnabled, setIsPipEnabled] = useState(false); // Managed by hook now
    const [isMicDropdownOpen, setIsMicDropdownOpen] = useState(false);
    const [isQualityDropdownOpen, setIsQualityDropdownOpen] = useState(false);
    const [isBitrateDropdownOpen, setIsBitrateDropdownOpen] = useState(false);
    const [isCountdownDropdownOpen, setIsCountdownDropdownOpen] = useState(false);
    const [isMac, setIsMac] = useState(false);
    const [isSafari, setIsSafari] = useState(false);

    // Initialize Quality from LocalStorage or default to 'high'
    // We need to be careful with localStorage access during SSR
    const [recordingQuality, setRecordingQuality] = useState<'high' | 'medium' | 'low'>('high');
    const [customBitrate, setCustomBitrate] = useState<number | null>(null);

    useEffect(() => {
        setIsMac(navigator.platform.toUpperCase().indexOf('MAC') >= 0);
        setIsSafari(/^((?!chrome|android).)*safari/i.test(navigator.userAgent));

        const saved = localStorage.getItem('recorder_quality');
        if (saved === 'medium' || saved === 'low') {
            setRecordingQuality(saved);
        }

        const savedBitrate = localStorage.getItem('recorder_bitrate');
        if (savedBitrate) {
            setCustomBitrate(parseInt(savedBitrate, 10));
        }
    }, []);

    // Save Quality & Bitrate to LocalStorage
    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem('recorder_quality', recordingQuality);
            if (customBitrate) {
                localStorage.setItem('recorder_bitrate', customBitrate.toString());
            } else {
                localStorage.removeItem('recorder_bitrate');
            }
        }
    }, [recordingQuality, customBitrate]);

    const [showPermissionHelp, setShowPermissionHelp] = useState(false);

    // Countdown state
    const [countdown, setCountdown] = useState<number | null>(null);

    // Countdown duration setting (1-10 seconds)
    const [countdownDuration, setCountdownDuration] = useState<number>(3);

    useEffect(() => {
        const saved = localStorage.getItem('recorder_countdown_duration');
        if (saved) {
            const parsed = parseInt(saved, 10);
            if (parsed >= 1 && parsed <= 10) setCountdownDuration(parsed);
        }
    }, []);

    // Save countdown duration to localStorage
    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem('recorder_countdown_duration', countdownDuration.toString());
        }
    }, [countdownDuration]);

    // History & Safety
    const [history, setHistory] = useState<RecordingSession[]>([]);
    const [showDiscardDialog, setShowDiscardDialog] = useState(false);

    // Auto-play preview stream - only re-assign if srcObject changed or video element changed
    useEffect(() => {
        if (videoPreviewRef.current && previewStream) {
            // Only set srcObject if it's different (prevents flicker on countdown changes)
            if (videoPreviewRef.current.srcObject !== previewStream) {
                videoPreviewRef.current.srcObject = previewStream;
            }
            // Always try to play (handles paused state after element re-render)
            if (videoPreviewRef.current.paused) {
                videoPreviewRef.current.play().catch(() => { });
            }
        }
    }, [previewStream, countdown, isRecording]);

    // Warn before leaving page if there's unsaved recording data
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (mediaBlobUrl || isRecording || previewStream) {
                e.preventDefault();
                e.returnValue = 'You have unsaved recording data. Are you sure you want to leave?';
                return e.returnValue;
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [mediaBlobUrl, isRecording, previewStream]);

    // Fetch Audio Devices (Initial silent check)
    const getDevices = async () => {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const mics = devices.filter(device => device.kind === 'audioinput');
            setAudioDevices(mics);

            // Restore saved mic or set default
            const savedMic = localStorage.getItem('recorder_mic');
            const savedMicExists = mics.some(m => m.deviceId === savedMic);

            // Don't override if user already selected something in this session (unless it's initial load)
            // Actually, we can just check if selectedMic is empty (initial state)
            if (!selectedMic) {
                if (savedMic && savedMicExists) {
                    setSelectedMic(savedMic);
                } else {
                    // Default to None (User must explicitly select mic)
                    setSelectedMic('none');
                }
            }
        } catch (err) {
            console.warn("Could not fetch devices", err);
        }
    };

    useEffect(() => {
        getDevices();
    }, []);

    // Explicitly request permission to get labels
    const requestMicPermission = async () => {
        try {
            setError(null); // Clear previous errors
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            // Stop immediately, we just wanted labels
            stream.getTracks().forEach(track => track.stop());
            await getDevices(); // Refresh list with labels
        } catch (err) {
            console.warn("Mic permission denied", err);
            setError("Microphone access blocked. Please check browser permissions (🔒 icon or Safari Settings) to allow access.");
        }
    };

    // Add to history when recording finishes
    useEffect(() => {
        if (mediaBlobUrl) {
            const newSession: RecordingSession = {
                id: Date.now().toString(),
                url: mediaBlobUrl,
                date: new Date()
            };

            setHistory(prev => {
                // Keep max 3 items, delete oldest URLs to free memory
                const updated = [newSession, ...prev];
                if (updated.length > 3) {
                    const removed = updated.pop();
                    if (removed) URL.revokeObjectURL(removed.url); // Memory Cleanup
                }
                return updated;
            });
        }
    }, [mediaBlobUrl]);

    const handleStartRecording = () => {
        // Just prepare - this gets the stream and shows preview
        prepareRecording(selectedMic === 'none' ? undefined : selectedMic, recordingQuality, customBitrate || undefined);
    };

    // Start countdown when preview is ready (but not yet recording)
    useEffect(() => {
        if (previewStream && !isRecording && countdown === null && !isPreparing) {
            setCountdown(countdownDuration);
        }
    }, [previewStream, isRecording, isPreparing, countdown, countdownDuration]);

    // Countdown effect - when it hits 0, begin actual recording
    useEffect(() => {
        if (countdown === null) return;

        if (countdown === 0) {
            setCountdown(null);
            beginRecording();
            return;
        }

        const timer = setTimeout(() => {
            setCountdown(prev => (prev !== null ? prev - 1 : null));
        }, 1000);

        return () => clearTimeout(timer);
    }, [countdown, beginRecording]);

    const cancelCountdown = () => {
        setCountdown(null);
        resetRecording(); // Also stop the preview stream
    };

    const handleRecordNewClick = () => {
        setShowDiscardDialog(true);
    };

    const confirmRecordNew = () => {
        setShowDiscardDialog(false);
        resetRecording();
    };

    const deleteHistoryItem = (id: string, url: string) => {
        URL.revokeObjectURL(url);
        setHistory(prev => prev.filter(item => item.id !== id));
    };

    const getQualityLabel = (q: 'high' | 'medium' | 'low') => {
        switch (q) {
            case 'high': return 'High (1080p)';
            case 'medium': return 'Medium (720p)';
            case 'low': return 'Low (480p)';
        }
    };

    // Keyboard Shortcuts (Complex combinations to avoid accidental triggers)
    // Mac: Cmd+Ctrl+S for Start/Stop, Cmd+Ctrl+P for Pause
    // Windows: Ctrl+Alt+S for Start/Stop, Ctrl+Alt+P for Pause
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Ignore if typing in an input
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) return;
            // No navigation check here, relying on isMac state if needed or just re-checking

            const isMacEnv = navigator.platform.toUpperCase().indexOf('MAC') >= 0;

            // Check for modifier combination
            const hasCorrectModifiers = isMacEnv
                ? (e.metaKey && e.ctrlKey) // Mac: Cmd + Ctrl
                : (e.ctrlKey && e.altKey);  // Windows: Ctrl + Alt

            if (!hasCorrectModifiers) return;

            switch (e.code) {
                case 'KeyS':
                    e.preventDefault();
                    if (countdown !== null) {
                        cancelCountdown();
                    } else if (isRecording) {
                        stopRecording();
                    } else if (!mediaBlobUrl && !showDiscardDialog) {
                        handleStartRecording();
                    } else if (mediaBlobUrl) {
                        handleRecordNewClick();
                    }
                    break;
                case 'KeyP':
                    e.preventDefault();
                    if (isRecording) {
                        isPaused ? resumeRecording() : pauseRecording();
                    }
                    break;
                case 'Escape':
                    e.preventDefault();
                    if (countdown !== null) cancelCountdown();
                    if (isRecording) stopRecording();
                    if (showPermissionHelp) setShowPermissionHelp(false);
                    if (showDiscardDialog) setShowDiscardDialog(false);
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isRecording, isPaused, mediaBlobUrl, showDiscardDialog, showPermissionHelp, countdown]);

    return (
        <div className="min-h-screen bg-slate-900 text-white font-sans selection:bg-indigo-500/30 font-inter">
            {/* Background Gradients */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-indigo-600/20 rounded-full blur-[120px]"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[600px] h-[600px] bg-purple-600/20 rounded-full blur-[120px]"></div>
            </div>

            {/* Top Right Help Button */}
            <div className="absolute top-6 right-6 z-50">
                <button
                    onClick={() => setShowPermissionHelp(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-sm text-slate-300 transition-all hover:text-white"
                >
                    <HelpCircle className="w-4 h-4" />
                    <span className="hidden sm:inline">Help & Privacy</span>
                </button>
            </div>

            <div className="container mx-auto px-4 py-20 relative z-10">

                {/* Header */}
                <header className="text-center mb-16 animate-fade-in">
                    <div className="inline-flex items-center justify-center p-3 bg-white/5 rounded-2xl mb-6 border border-white/10 backdrop-blur-sm shadow-xl">
                        <Monitor className="w-8 h-8 text-indigo-400 mr-2" />
                        <span className="text-xl font-bold tracking-tight flex items-center">
                            Private Screen Recorder
                            <span className="ml-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold tracking-widest uppercase shadow-sm pointer-events-none select-none align-middle box-border border-0 ring-1 ring-white/20">
                                {t('badge')}
                            </span>
                        </span>
                    </div>
                    <h1 className="text-4xl md:text-6xl font-black bg-clip-text text-transparent bg-gradient-to-r from-white via-indigo-200 to-indigo-400 mb-6 tracking-tight"
                        dangerouslySetInnerHTML={{ __html: t.raw('title') }}
                    >
                    </h1>
                    <p className="text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
                        {t('subtitle')}
                        <span className="text-indigo-400 font-medium ml-1">
                            {t('privacy_highlight')}
                        </span>
                    </p>
                </header>

                {/* Main Interface */}
                <div className="max-w-4xl mx-auto">

                    {/* Error Message */}
                    {error && (
                        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center justify-between gap-3 animate-fade-in text-sm">
                            <div className="flex items-center gap-3 text-red-200">
                                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                                <p>{error}</p>
                            </div>
                            <button
                                onClick={() => setShowPermissionHelp(true)}
                                className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-100 rounded-lg text-xs font-bold transition-colors whitespace-nowrap border border-red-500/20 flex items-center gap-2"
                            >
                                <HelpCircle className="w-3 h-3" />
                                Help & Privacy
                            </button>
                        </div>
                    )}

                    {/* Action Area */}
                    <div className="bg-white/5 border border-white/10 rounded-3xl p-2 md:p-8 backdrop-blur-md shadow-2xl relative overflow-hidden group transition-all duration-500 hover:bg-white/[0.07]">

                        {/* Glow Effect */}
                        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"></div>

                        {!isRecording && !mediaBlobUrl && !previewStream && (
                            <div className="py-12 md:py-20 text-center animate-fade-in flex flex-col items-center">

                                {/* Controls */}
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-10 w-full max-w-4xl mx-auto">
                                    {/* Mic Select (Custom Dropdown) */}
                                    <div className="relative group/mic h-full">
                                        <button
                                            onClick={() => {
                                                if (!isMicDropdownOpen) {
                                                    // Only request if opening and we suspect missing labels (short labels usually mean no permission)
                                                    const hasLabels = audioDevices.some(d => d.label.length > 0);
                                                    if (!hasLabels) {
                                                        requestMicPermission();
                                                    }
                                                }
                                                setIsMicDropdownOpen(!isMicDropdownOpen);
                                            }}
                                            className="w-full h-14 bg-white/5 border border-white/10 text-white rounded-xl pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all hover:bg-white/10 cursor-pointer flex items-center justify-between min-w-0"
                                        >
                                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                {selectedMic === 'none' ? <MicOff className="h-5 w-5 text-slate-400" /> : <Mic className="h-5 w-5 text-indigo-400" />}
                                            </div>
                                            <span className="truncate flex-1 text-left mr-2 text-sm font-medium">
                                                {(() => {
                                                    if (selectedMic === 'none') return 'No Microphone';
                                                    const device = audioDevices.find(d => d.deviceId === selectedMic);
                                                    if (device) return device.label || `Microphone (${device.deviceId.slice(0, 4)})`;
                                                    if (selectedMic === '' && audioDevices.length > 0) return audioDevices[0].label || `Microphone (${audioDevices[0].deviceId.slice(0, 4)})`;
                                                    return 'Select Microphone';
                                                })()}
                                            </span>
                                            <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${isMicDropdownOpen ? 'rotate-180' : ''}`} />
                                        </button>

                                        {/* Dropdown Menu */}
                                        {isMicDropdownOpen && (
                                            <>
                                                <div className="fixed inset-0 z-40" onClick={() => setIsMicDropdownOpen(false)}></div>
                                                <div className="absolute top-full left-0 mt-2 w-auto min-w-full max-w-[90vw] bg-slate-800 border border-white/10 rounded-xl shadow-xl z-50 overflow-hidden max-h-60 overflow-y-auto ring-1 ring-black/5">
                                                    <div
                                                        onClick={() => {
                                                            setSelectedMic('none');
                                                            localStorage.setItem('recorder_mic', 'none');
                                                            setIsMicDropdownOpen(false);
                                                        }}
                                                        className={`px-4 py-3 text-sm cursor-pointer hover:bg-white/5 whitespace-nowrap ${selectedMic === 'none' ? 'bg-indigo-500/20 text-indigo-300' : 'text-slate-300'}`}
                                                    >
                                                        No Microphone
                                                    </div>
                                                    {audioDevices.map(device => (
                                                        <div
                                                            key={device.deviceId}
                                                            onClick={() => {
                                                                setSelectedMic(device.deviceId);
                                                                localStorage.setItem('recorder_mic', device.deviceId);
                                                                setIsMicDropdownOpen(false);
                                                            }}
                                                            className={`px-4 py-3 text-sm cursor-pointer hover:bg-white/5 whitespace-nowrap border-t border-white/5 ${selectedMic === device.deviceId ? 'bg-indigo-500/20 text-indigo-300' : 'text-slate-300'}`}
                                                        >
                                                            {device.label || `Microphone (${device.deviceId.slice(0, 4)})`}
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    {/* Camera Toggle */}
                                    <button
                                        onClick={() => toggleFaceCam()}
                                        className={`relative w-full h-14 flex items-center justify-between pl-10 pr-4 rounded-xl border transition-all font-medium text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${isFaceCamEnabled ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'}`}
                                    >
                                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                            {isFaceCamEnabled ? <Video className="w-5 h-5 shrink-0" /> : <VideoOff className="w-5 h-5 shrink-0" />}
                                        </div>
                                        <span className="truncate">{isFaceCamEnabled ? 'Face Cam On' : 'Face Cam Off'}</span>
                                    </button>

                                    {/* Quality Select (Custom Dropdown) */}
                                    <div className="relative group/quality h-full">
                                        <button
                                            onClick={() => !isSafari && setIsQualityDropdownOpen(!isQualityDropdownOpen)}
                                            disabled={isSafari}
                                            className={`w-full h-14 bg-white/5 border border-white/10 text-white rounded-xl pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all flex items-center justify-between min-w-0 ${isSafari ? 'opacity-50 cursor-not-allowed' : 'hover:bg-white/10 cursor-pointer'}`}
                                            title={isSafari ? t('safari_tooltip') : "Select Quality"}
                                        >
                                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                <Settings className="h-5 w-5 text-indigo-400" />
                                            </div>
                                            <span className="truncate flex-1 text-left mr-2 text-sm font-medium">
                                                {getQualityLabel(recordingQuality)}
                                            </span>
                                            <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${isQualityDropdownOpen ? 'rotate-180' : ''}`} />
                                        </button>

                                        {/* Quality Menu */}
                                        {isQualityDropdownOpen && !isSafari && (
                                            <>
                                                <div className="fixed inset-0 z-40" onClick={() => setIsQualityDropdownOpen(false)}></div>
                                                <div className="absolute top-full right-0 mt-2 w-full bg-slate-800 border border-white/10 rounded-xl shadow-xl z-50 overflow-hidden ring-1 ring-black/5">
                                                    {['high', 'medium', 'low'].map((q) => (
                                                        <div
                                                            key={q}
                                                            onClick={() => { setRecordingQuality(q as any); setIsQualityDropdownOpen(false); }}
                                                            className={`px-4 py-3 text-sm cursor-pointer hover:bg-white/5 whitespace-nowrap border-t border-white/5 first:border-0 ${recordingQuality === q ? 'bg-indigo-500/20 text-indigo-300' : 'text-slate-300'}`}
                                                        >
                                                            {getQualityLabel(q as any)}
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    {/* Bitrate Select (Custom Dropdown) */}
                                    <div className="relative group/bitrate h-full">
                                        <button
                                            onClick={() => !isSafari && setIsBitrateDropdownOpen(!isBitrateDropdownOpen)}
                                            disabled={isSafari}
                                            className={`w-full h-14 bg-white/5 border border-white/10 text-white rounded-xl pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all flex items-center justify-between min-w-0 ${isSafari ? 'opacity-50 cursor-not-allowed' : 'hover:bg-white/10 cursor-pointer'}`}
                                            title={isSafari ? t('safari_tooltip') : "Select Bitrate"}
                                        >
                                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                <svg className="h-5 w-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                                </svg>
                                            </div>
                                            <span className="truncate flex-1 text-left mr-2 text-sm font-medium">
                                                {customBitrate ? `${customBitrate / 1000000} Mbps` : 'Auto Bitrate'}
                                            </span>
                                            <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${isBitrateDropdownOpen ? 'rotate-180' : ''}`} />
                                        </button>

                                        {/* Bitrate Menu */}
                                        {isBitrateDropdownOpen && (
                                            <>
                                                <div className="fixed inset-0 z-40" onClick={() => setIsBitrateDropdownOpen(false)}></div>
                                                <div className="absolute top-full right-0 mt-2 w-full bg-slate-800 border border-white/10 rounded-xl shadow-xl z-50 overflow-hidden ring-1 ring-black/5 max-h-60 overflow-y-auto">
                                                    {[
                                                        { label: 'Auto (Recommended)', value: null },
                                                        { label: '15 Mbps (High)', value: 15000000 },
                                                        { label: '10 Mbps (Good)', value: 10000000 },
                                                        { label: '5 Mbps (Standard)', value: 5000000 },
                                                        { label: '2.5 Mbps (Low)', value: 2500000 }
                                                    ].map((option) => (
                                                        <div
                                                            key={option.label}
                                                            onClick={() => { setCustomBitrate(option.value); setIsBitrateDropdownOpen(false); }}
                                                            className={`px-4 py-3 text-sm cursor-pointer hover:bg-white/5 whitespace-nowrap border-t border-white/5 first:border-0 ${customBitrate === option.value ? 'bg-indigo-500/20 text-indigo-300' : 'text-slate-300'}`}
                                                        >
                                                            {option.label}
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    {/* Countdown Duration Selector (Custom Dropdown) */}
                                    <div className="relative group/countdown h-full">
                                        <button
                                            onClick={() => setIsCountdownDropdownOpen(!isCountdownDropdownOpen)}
                                            className="w-full h-14 bg-white/5 border border-white/10 text-white rounded-xl pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all hover:bg-white/10 cursor-pointer flex items-center justify-between min-w-0"
                                        >
                                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                <svg className="h-5 w-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                                </svg>
                                            </div>
                                            <span className="truncate flex-1 text-left mr-2 text-sm font-medium">
                                                {countdownDuration}초 카운트
                                            </span>
                                            <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${isCountdownDropdownOpen ? 'rotate-180' : ''}`} />
                                        </button>

                                        {/* Countdown Menu */}
                                        {isCountdownDropdownOpen && (
                                            <>
                                                <div className="fixed inset-0 z-40" onClick={() => setIsCountdownDropdownOpen(false)}></div>
                                                <div className="absolute top-full right-0 mt-2 w-full bg-slate-800 border border-white/10 rounded-xl shadow-xl z-50 overflow-hidden ring-1 ring-black/5 max-h-48 overflow-y-auto">
                                                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                                                        <div
                                                            key={n}
                                                            onClick={() => { setCountdownDuration(n); setIsCountdownDropdownOpen(false); }}
                                                            className={`px-4 py-3 text-sm cursor-pointer hover:bg-white/5 whitespace-nowrap border-t border-white/5 first:border-0 ${countdownDuration === n ? 'bg-indigo-500/20 text-indigo-300' : 'text-slate-300'}`}
                                                        >
                                                            {n}초
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>

                                {/* Safari Warning */}
                                {isSafari && (
                                    <div className="w-full max-w-4xl mx-auto mb-8 bg-orange-500/10 border border-orange-500/20 rounded-xl p-4 flex items-start gap-4 animate-fade-in text-left">
                                        <AlertTriangle className="w-6 h-6 text-orange-400 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="font-bold text-orange-200">Browser Compatibility Notice</p>
                                            <p className="text-sm text-orange-200/80 mt-1 leading-relaxed">
                                                {t('safari_warning')}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                <div className="h-px w-32 bg-white/10 mx-auto mb-10"></div>

                                <button
                                    onClick={handleStartRecording}
                                    className="group relative inline-flex items-center justify-center px-8 py-4 text-lg font-bold text-white transition-all bg-indigo-600 rounded-full hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-600 focus:ring-offset-slate-900 shadow-lg shadow-indigo-600/30 active:scale-95"
                                >
                                    <span className="absolute inset-0 w-full h-full -mt-1 rounded-full opacity-40 bg-gradient-to-g from-indigo-500 via-indigo-600 to-indigo-700 animate-pulse"></span>
                                    <Play className="w-6 h-6 mr-2 fill-current" />
                                    {t('start_recording')}
                                </button>
                                <div className="mt-6 text-sm text-slate-500 flex flex-col items-center gap-1">
                                    <span>{t('privacy_notice')}</span>
                                    <span className="text-xs text-slate-600 font-mono bg-white/5 px-2 py-0.5 rounded border border-white/5">
                                        {isMac ? t('mac_shortcut') : t('win_shortcut')}
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* Countdown State (Preview ready, waiting to start) */}
                        {previewStream && countdown !== null && !isRecording && (
                            <div className="flex flex-col items-center animate-fade-in py-8">
                                <div className="relative w-full aspect-video bg-black/50 rounded-2xl overflow-hidden mb-8 border border-white/10 shadow-inner">
                                    <video
                                        ref={videoPreviewRef}
                                        autoPlay
                                        playsInline
                                        muted
                                        className="w-full h-full object-contain"
                                    />
                                    {/* Countdown Overlay on Preview */}
                                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/30">
                                        <div className="w-28 h-28 rounded-full border-4 border-white/80 flex items-center justify-center backdrop-blur-sm bg-white/10">
                                            <span key={countdown} className="text-5xl font-bold text-white animate-countdown-pop drop-shadow-lg">{countdown}</span>
                                        </div>
                                        <p className="mt-5 text-white/90 text-base font-medium drop-shadow">Recording starts in...</p>
                                    </div>
                                </div>
                                <button
                                    onClick={cancelCountdown}
                                    className="px-6 py-2 text-sm text-slate-400 hover:text-red-400 border border-white/10 rounded-full transition-colors"
                                >
                                    Cancel
                                </button>
                            </div>
                        )}

                        {/* Recording State */}
                        {isRecording && (
                            <div className="flex flex-col items-center animate-fade-in py-8">

                                {/* Active Controls (Above Preview) */}
                                <div className="flex items-center gap-4 mb-6 bg-white/5 p-2 rounded-2xl border border-white/10 backdrop-blur-sm">
                                    <button
                                        onClick={toggleMic}
                                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${isMicEnabled ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' : 'bg-white/5 text-slate-400 hover:text-white border border-white/5'}`}
                                    >
                                        {isMicEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                                        {isMicEnabled ? 'Mic On' : 'Mic Off'}
                                    </button>

                                    <div className="w-px h-6 bg-white/10"></div>

                                    <button
                                        onClick={() => toggleFaceCam()}
                                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${isFaceCamEnabled ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' : 'bg-white/5 text-slate-400 hover:text-white border border-white/5'}`}
                                    >
                                        {isFaceCamEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                                        {isFaceCamEnabled ? 'Cam On' : 'Cam Off'}
                                    </button>
                                </div>

                                {/* Video Preview */}
                                <div className="relative w-full aspect-video bg-black/50 rounded-2xl overflow-hidden mb-6 border border-white/10 shadow-inner">
                                    <video
                                        ref={videoPreviewRef}
                                        autoPlay
                                        playsInline
                                        muted
                                        className="w-full h-full object-contain"
                                    />
                                    <div className="absolute top-4 right-4 flex items-center gap-2 bg-black/60 backdrop-blur px-3 py-1.5 rounded-full border border-white/10 z-10">
                                        <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse"></div>
                                        <span className="text-xs font-mono font-medium text-white">REC</span>
                                    </div>
                                </div>

                                {/* Audio Visualizer (Below Preview) */}
                                <div className="w-full max-w-2xl mx-auto mb-8 relative z-20 px-4">
                                    <AudioVisualizer stream={previewStream} isRecording={isRecording || isPreparing} />
                                </div>

                                <div className="flex items-center gap-4">
                                    <button
                                        onClick={isPaused ? resumeRecording : pauseRecording}
                                        className="p-4 bg-white/10 hover:bg-white/20 rounded-full transition-all border border-white/5 hover:border-white/20 active:scale-95 group"
                                        title={isPaused ? "Resume" : "Pause"}
                                    >
                                        {isPaused ? <Play className="w-6 h-6 fill-white group-hover:scale-110 transition-transform" /> : <Pause className="w-6 h-6 fill-white group-hover:scale-110 transition-transform" />}
                                    </button>

                                    <button
                                        onClick={stopRecording}
                                        className="p-4 bg-red-500 hover:bg-red-400 rounded-full transition-all shadow-[0_0_20px_rgba(239,68,68,0.4)] hover:shadow-[0_0_30px_rgba(239,68,68,0.6)] active:scale-95 group"
                                        title="Stop Recording"
                                    >
                                        <Square className="w-6 h-6 fill-white group-hover:scale-110 transition-transform" />
                                    </button>
                                </div>
                                <div className="mt-4 text-slate-400 text-sm font-mono flex items-center gap-2">
                                    <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
                                    {isPaused ? "Recording Paused" : "Recording in progress..."}
                                </div>
                            </div>
                        )}

                        {/* Post-Recording View */}
                        {mediaBlobUrl && (
                            <div className="flex flex-col items-center animate-fade-in py-8">
                                <div className="w-full aspect-video bg-black rounded-2xl overflow-hidden mb-8 border border-white/10 shadow-2xl">
                                    <video
                                        src={mediaBlobUrl}
                                        controls
                                        className="w-full h-full object-contain"
                                    />
                                </div>

                                <div className="flex flex-wrap gap-4 justify-center">
                                    <a
                                        href={mediaBlobUrl}
                                        download={`screen-recording-${new Date().toISOString()}.${fileExtension}`}
                                        className="flex items-center px-6 py-3 bg-white text-slate-900 rounded-xl font-bold hover:bg-indigo-50 transition-colors shadow-lg shadow-white/10"
                                    >
                                        <Download className="w-5 h-5 mr-2" />
                                        Download Video
                                    </a>
                                    <button
                                        onClick={handleRecordNewClick}
                                        className="flex items-center px-6 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-medium transition-colors border border-white/10"
                                    >
                                        <RotateCcw className="w-5 h-5 mr-2" />
                                        Record New
                                    </button>
                                </div>
                                <DonationBanner />
                            </div>
                        )}

                    </div>

                    {/* History Section */}
                    {history.length > 0 && (
                        <div className="mt-12 max-w-4xl mx-auto animate-fade-in">
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-xl font-bold text-white flex items-center">
                                    <RotateCcw className="w-5 h-5 mr-2 text-indigo-400" />
                                    Recent Recordings
                                </h3>
                                <button
                                    onClick={() => {
                                        history.forEach(h => URL.revokeObjectURL(h.url));
                                        setHistory([]);
                                    }}
                                    className="text-xs text-slate-500 hover:text-red-400 transition-colors flex items-center"
                                >
                                    <Trash2 className="w-3 h-3 mr-1" />
                                    Clear All
                                </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {history.map((session) => (
                                    <div key={session.id} className="bg-white/5 border border-white/10 rounded-xl overflow-hidden group hover:border-indigo-500/30 transition-all">
                                        <div className="relative aspect-video bg-black/40">
                                            <video src={session.url} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" />
                                            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                                <a
                                                    href={session.url}
                                                    download={`recording-${session.id}.${fileExtension}`}
                                                    className="p-2 bg-indigo-600 rounded-full text-white shadow-lg hover:bg-indigo-500 transform scale-90 hover:scale-100 transition-all"
                                                >
                                                    <Download className="w-5 h-5" />
                                                </a>
                                            </div>
                                            <div className="absolute top-2 right-2">
                                                <button
                                                    onClick={() => deleteHistoryItem(session.id, session.url)}
                                                    className="p-1 bg-black/50 text-white/50 hover:text-red-400 rounded-full hover:bg-black/80 transition-all"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="p-3">
                                            <div className="text-xs text-slate-400 mb-1">
                                                {session.date.toLocaleTimeString()}
                                            </div>
                                            <div className="text-[10px] text-slate-500 flex items-center gap-1">
                                                <AlertTriangle className="w-3 h-3 text-yellow-500/50" />
                                                Not saved to disk yet
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <p className="mt-4 text-center text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
                                ⚠️ <strong>Memory Warning:</strong> These recordings are stored in your browser's temporary memory.
                                They will be permanently deleted if you refresh the page or if the browser runs out of memory.
                                Please download important recordings immediately.
                            </p>
                        </div>
                    )}

                    {/* Usage Guide */}
                    <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-8 text-center animate-fade-in" style={{ animationDelay: '0.1s' }}>
                        <div className="bg-white/5 p-6 rounded-2xl border border-white/5">
                            <div className="w-10 h-10 bg-indigo-500/20 text-indigo-400 rounded-full flex items-center justify-center mx-auto mb-4 font-bold text-lg">1</div>
                            <h3 className="font-bold text-white mb-2">{tUsage('step1_title')}</h3>
                            <p className="text-sm text-slate-400">{tUsage('step1_desc')}</p>
                        </div>
                        <div className="bg-white/5 p-6 rounded-2xl border border-white/5 relative overflow-hidden">
                            <div className="absolute top-0 right-0 p-1 bg-yellow-500/10 text-yellow-500 text-[10px] font-bold uppercase tracking-wider rounded-bl-lg border-l border-b border-yellow-500/20">{tUsage('step2_badge')}</div>
                            <div className="w-10 h-10 bg-indigo-500/20 text-indigo-400 rounded-full flex items-center justify-center mx-auto mb-4 font-bold text-lg">2</div>
                            <h3 className="font-bold text-white mb-2">{tUsage('step2_title')}</h3>
                            <p className="text-sm text-slate-400" dangerouslySetInnerHTML={{ __html: tUsage.raw('step2_desc') }}></p>
                        </div>
                        <div className="bg-white/5 p-6 rounded-2xl border border-white/5">
                            <div className="w-10 h-10 bg-indigo-500/20 text-indigo-400 rounded-full flex items-center justify-center mx-auto mb-4 font-bold text-lg">3</div>
                            <h3 className="font-bold text-white mb-2">{tUsage('step3_title')}</h3>
                            <p className="text-sm text-slate-400">{tUsage('step3_desc')}</p>
                        </div>
                    </div>

                    <div className="mt-12 text-center">
                        <p className="text-slate-500 text-sm" dangerouslySetInnerHTML={{ __html: tUsage.raw('privacy_note') }}></p>
                    </div>

                    {/* SEO Content & FAQ */}
                    <SEOContent />

                </div>
            </div>

            {/* Features Section */}
            <FeaturesSection />

            {/* PiP FaceCam */}
            {isFaceCamEnabled && <FaceCam stream={faceCamStream} onClose={() => toggleFaceCam()} onError={(msg) => setError(msg)} />}

            {/* Confirmation Modal */}
            {
                showDiscardDialog && (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
                        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowDiscardDialog(false)}></div>
                        <div className="bg-slate-800 border border-white/10 rounded-2xl p-6 max-w-sm w-full relative z-10 shadow-2xl animate-fade-in">
                            <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
                                <AlertTriangle className="text-yellow-500 w-6 h-6" />
                                Start New Recording?
                            </h3>
                            <p className="text-slate-300 text-sm mb-6 leading-relaxed">
                                Make sure you have downloaded the current recording. <br />
                                Starting a new one will move the current video to the history list, but <span className="text-yellow-500">unsaved videos may be lost</span> if memory runs out.
                            </p>
                            <div className="flex gap-3 justify-end">
                                <button
                                    onClick={() => setShowDiscardDialog(false)}
                                    className="px-4 py-2 text-slate-300 hover:bg-white/5 rounded-lg transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={confirmRecordNew}
                                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-bold transition-colors shadow-lg shadow-indigo-500/20"
                                >
                                    Yes, Start New
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Permission Help Modal */}
            {showPermissionHelp && <PermissionHelpModal onClose={() => setShowPermissionHelp(false)} />}
        </div >
    );
}
