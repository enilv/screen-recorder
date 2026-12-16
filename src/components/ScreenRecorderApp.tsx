'use client';

import { useRef, useEffect, useState } from 'react';
import { Play, Square, Pause, RotateCcw, Download, Monitor, AlertCircle, Mic, MicOff, Video, VideoOff, ChevronDown, Trash2, AlertTriangle, X, Settings, HelpCircle, Laptop } from 'lucide-react';
import { useScreenRecorder } from '../hooks/useScreenRecorder';
import { AudioVisualizer } from './AudioVisualizer';
import { DonationBanner } from './DonationBanner';
import { useLocale, useTranslations } from 'next-intl';
import SEOContent from './SEOContent';

// import PermissionHelpModal from './PermissionHelpModal'; // Assuming unused if not in render
// import FeaturesSection from './FeaturesSection'; // Assuming unused if not in render

interface RecordingSession {
    id: string;
    url: string;
    extension: string;
    date: Date;
}

const qualityChoices = ['high', 'medium', 'low'] as const;
type Quality = typeof qualityChoices[number];
const bitrates = [
    { label: 'Auto (Recommended)', value: null },
    { label: '15 Mbps (High)', value: 15000000 },
    { label: '10 Mbps (Good)', value: 10000000 },
    { label: '5 Mbps (Standard)', value: 5000000 },
    { label: '2.5 Mbps (Low)', value: 2500000 },
] as const;

function readPreference(key: string): string | null {
    try { return window.localStorage.getItem(key); }
    catch { return null; }
}

function savePreference(key: string, value: string | null) {
    try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, value);
    } catch { /* Settings still apply in this tab when browser storage is unavailable. */ }
}

export default function ScreenRecorderApp() {
    const t = useTranslations('Hero');
    const locale = useLocale();
    const preparingLabel: Record<string, string> = {
        en: 'Preparing recording…', ko: '녹화 준비 중…', ja: '録画を準備中…', zh: '正在准备录制…',
    };
    const recordNewCopy: Record<string, { title: string; keep: string; confirm: string }> = {
        en: { title: 'Prepare another recording?', keep: 'Keep this video', confirm: 'Return to recording' },
        ko: { title: '새 녹화를 준비할까요?', keep: '현재 영상 유지', confirm: '새 녹화 준비' },
        ja: { title: '次の録画を準備しますか？', keep: 'この動画を表示', confirm: '録画画面に戻る' },
        zh: { title: '准备再次录制？', keep: '保留当前视频', confirm: '返回录制' },
    };
    const recordNew = recordNewCopy[locale] || recordNewCopy.en;
    const prepareRequestRef = useRef(false);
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

    const [recordingQuality, setRecordingQuality] = useState<Quality>('high');
    const [customBitrate, setCustomBitrate] = useState<number | null>(null);
    const [showPermissionHelp, setShowPermissionHelp] = useState(false);
    const [countdown, setCountdown] = useState<number | null>(null);
    const [countdownDuration, setCountdownDuration] = useState(3);

    useEffect(() => {
        setIsMac(navigator.platform.toUpperCase().indexOf('MAC') >= 0);
        setIsSafari(/^((?!chrome|android).)*safari/i.test(navigator.userAgent));

        const saved = readPreference('recorder_quality');
        if (saved === 'medium' || saved === 'low') setRecordingQuality(saved);
        const storedBitrate = readPreference('recorder_bitrate');
        const bitrate = bitrates.find(option => String(option.value) === storedBitrate);
        if (bitrate?.value != null) setCustomBitrate(bitrate.value);
        const duration = readPreference('recorder_countdown_duration');
        if (duration && /^(?:[1-9]|10)$/.test(duration)) setCountdownDuration(Number(duration));
    }, []);

    // History & Safety
    const [history, setHistory] = useState<RecordingSession[]>([]);
    const recordingUrlsRef = useRef<Set<string>>(new Set());
    const [showDiscardDialog, setShowDiscardDialog] = useState(false);
    const recordNewButtonRef = useRef<HTMLButtonElement>(null);
    const keepVideoButtonRef = useRef<HTMLButtonElement>(null);
    const startButtonRef = useRef<HTMLButtonElement>(null);
    const nextDialogFocus = useRef<'record-new' | 'start' | null>(null);

    useEffect(() => {
        if (showDiscardDialog) {
            keepVideoButtonRef.current?.focus();
            return;
        }
        const target = nextDialogFocus.current === 'record-new'
            ? recordNewButtonRef.current
            : nextDialogFocus.current === 'start' ? startButtonRef.current : null;
        if (target) {
            nextDialogFocus.current = null;
            target.focus();
        }
    }, [showDiscardDialog, mediaBlobUrl]);

    // The current result and history can share a URL. Release it only after both let go.
    useEffect(() => {
        const retainedUrls = new Set(history.map(session => session.url));
        if (mediaBlobUrl) retainedUrls.add(mediaBlobUrl);
        recordingUrlsRef.current.forEach(url => {
            if (!retainedUrls.has(url)) URL.revokeObjectURL(url);
        });
        recordingUrlsRef.current = retainedUrls;
    }, [history, mediaBlobUrl]);

    useEffect(() => () => {
        recordingUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
        recordingUrlsRef.current.clear();
    }, []);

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
            if (mediaBlobUrl || isRecording || previewStream || history.length > 0) {
                e.preventDefault();
                e.returnValue = 'You have unsaved recording data. Are you sure you want to leave?';
                return e.returnValue;
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [mediaBlobUrl, isRecording, previewStream, history]);

    // Fetch Audio Devices (Initial silent check)
    const getDevices = async () => {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const mics = devices.filter(device => device.kind === 'audioinput');
            setAudioDevices(mics);

            // A late device lookup must not override a choice made while it was pending.
            const savedMic = readPreference('recorder_mic');
            const initialMic = savedMic && mics.some(m => m.deviceId === savedMic) ? savedMic : 'none';
            setSelectedMic(current => current || initialMic);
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
                extension: fileExtension,
                date: new Date()
            };

            setHistory(prev => {
                // Keep max 3 items; URL cleanup runs after the committed owner state changes.
                if (prev.some(session => session.url === mediaBlobUrl)) return prev;
                return [newSession, ...prev].slice(0, 3);
            });
        }
    }, [mediaBlobUrl, fileExtension]);

    const handleStartRecording = async () => {
        if (prepareRequestRef.current || isPreparing || isRecording || previewStream || mediaBlobUrl) return;
        prepareRequestRef.current = true;
        try {
            await prepareRecording(selectedMic === 'none' ? undefined : selectedMic, recordingQuality, customBitrate || undefined);
        } finally {
            prepareRequestRef.current = false;
        }
    };

    // Start countdown when preview is ready (but not yet recording)
    useEffect(() => {
        if (previewStream && !isRecording && countdown === null && !isPreparing) {
            setCountdown(countdownDuration);
        }
    }, [previewStream, isRecording, isPreparing, countdown, countdownDuration]);

    // Countdown effect - when it hits 0, begin actual recording
    useEffect(() => {
        if (!previewStream) {
            setCountdown(null);
            return;
        }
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
    }, [countdown, beginRecording, previewStream]);

    const cancelCountdown = () => {
        setCountdown(null);
        resetRecording(); // Also stop the preview stream
    };

    const handleRecordNewClick = () => {
        setShowDiscardDialog(true);
    };

    const keepCurrentVideo = () => {
        nextDialogFocus.current = 'record-new';
        setShowDiscardDialog(false);
    };

    const confirmRecordNew = () => {
        nextDialogFocus.current = 'start';
        setShowDiscardDialog(false);
        resetRecording();
    };

    const deleteHistoryItem = (id: string) => {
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
                    if (showDiscardDialog) keepCurrentVideo();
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

            <div className="container mx-auto px-4 py-12 md:py-20 relative z-10">

                {/* Header */}
                <header className="text-center mb-8 md:mb-16 animate-fade-in">
                    <div className="inline-flex items-center justify-center p-3 bg-white/5 rounded-2xl mb-4 md:mb-6 border border-white/10 backdrop-blur-sm shadow-xl">
                        <Monitor className="w-8 h-8 text-indigo-400 mr-2" />
                        <span className="text-xl font-bold tracking-tight flex items-center">
                            Private Screen Recorder
                            <span className="ml-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold tracking-widest uppercase shadow-sm pointer-events-none select-none align-middle box-border border-0 ring-1 ring-white/20">
                                {t('badge')}
                            </span>
                        </span>
                    </div>
                    <h1 className="text-4xl md:text-6xl font-black bg-clip-text text-transparent bg-gradient-to-r from-white via-indigo-200 to-indigo-400 mb-4 md:mb-6 tracking-tight"
                        dangerouslySetInnerHTML={{ __html: t.raw('title') }}
                    >
                    </h1>
                    <p className="text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
                        <span className="text-indigo-400 font-medium ml-1">
                            {t('privacy_highlight')}
                        </span>
                    </p>

                    <div className="mt-4 md:mt-6 flex items-center justify-center gap-2 text-indigo-300/80 text-sm font-medium bg-indigo-500/10 py-1.5 px-4 rounded-full border border-indigo-500/20 w-fit mx-auto animate-fade-in hover:bg-indigo-500/20 transition-colors cursor-default">
                        <Laptop className="w-4 h-4" />
                        {t('pc_optimized')}
                    </div>
                </header>

                {/* Main Interface */}
                <div className="max-w-4xl mx-auto">

                    {/* Error Message */}
                    {error && (
                        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center justify-between gap-3 animate-fade-in text-sm">
                            <div className="flex items-center gap-3 text-red-200">
                                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                                <p role="alert">{error}</p>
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
                            <div className="py-6 md:py-20 text-center animate-fade-in flex flex-col items-center">

                                {/* Controls */}
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 md:gap-4 mb-6 md:mb-10 w-full max-w-4xl mx-auto">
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
                                                            savePreference('recorder_mic', 'none');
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
                                                                savePreference('recorder_mic', device.deviceId);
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
                                                    {qualityChoices.map((q) => (
                                                        <div
                                                            key={q}
                                                            onClick={() => { setRecordingQuality(q); savePreference('recorder_quality', q); setIsQualityDropdownOpen(false); }}
                                                            className={`px-4 py-3 text-sm cursor-pointer hover:bg-white/5 whitespace-nowrap border-t border-white/5 first:border-0 ${recordingQuality === q ? 'bg-indigo-500/20 text-indigo-300' : 'text-slate-300'}`}
                                                        >
                                                            {getQualityLabel(q)}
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
                                                    {bitrates.map((option) => (
                                                        <div
                                                            key={option.label}
                                                            onClick={() => { setCustomBitrate(option.value); savePreference('recorder_bitrate', option.value?.toString() ?? null); setIsBitrateDropdownOpen(false); }}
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
                                                            onClick={() => { setCountdownDuration(n); savePreference('recorder_countdown_duration', String(n)); setIsCountdownDropdownOpen(false); }}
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

                                <div className="h-px w-32 bg-white/10 mx-auto mb-6 md:mb-10"></div>

                                <button
                                    ref={startButtonRef}
                                    onClick={handleStartRecording}
                                    aria-disabled={isPreparing}
                                    aria-busy={isPreparing}
                                    aria-describedby="capture-scope-note"
                                    className="aria-disabled:opacity-60 aria-disabled:cursor-wait group relative inline-flex items-center justify-center px-8 py-4 text-lg font-bold text-white transition-all bg-indigo-600 rounded-full hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-600 focus:ring-offset-slate-900 shadow-lg shadow-indigo-600/30 active:scale-95"
                                >
                                    <span className="absolute inset-0 w-full h-full -mt-1 rounded-full opacity-40 bg-gradient-to-g from-indigo-500 via-indigo-600 to-indigo-700 animate-pulse"></span>
                                    <Play className="w-6 h-6 mr-2 fill-current" />
                                    {isPreparing ? (preparingLabel[locale] || preparingLabel.en) : t('start_recording')}
                                </button>
                                <p id="capture-scope-note" className="mt-4 mx-auto max-w-lg text-sm leading-relaxed text-slate-300">
                                    {tUsage('step2_desc')}
                                </p>
                                <div className="mt-3 text-sm text-slate-500 flex flex-col items-center gap-1">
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
                                        title={isPaused ? t('resume_recording') : t('pause_recording')}
                                        aria-label={isPaused ? t('resume_recording') : t('pause_recording')}
                                    >
                                        {isPaused ? <Play className="w-6 h-6 fill-white group-hover:scale-110 transition-transform" /> : <Pause className="w-6 h-6 fill-white group-hover:scale-110 transition-transform" />}
                                    </button>

                                    <button
                                        onClick={stopRecording}
                                        className="p-4 bg-red-500 hover:bg-red-400 rounded-full transition-all shadow-[0_0_20px_rgba(239,68,68,0.4)] hover:shadow-[0_0_30px_rgba(239,68,68,0.6)] active:scale-95 group"
                                        title={t('stop_recording')}
                                        aria-label={t('stop_recording')}
                                    >
                                        <Square className="w-6 h-6 fill-white group-hover:scale-110 transition-transform" />
                                    </button>
                                </div>
                                <div className="mt-4 text-slate-400 text-sm font-mono flex items-center gap-2">
                                    <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
                                    {isPaused ? t('recording_paused') : t('recording_in_progress')}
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
                                        {t('download_video')}
                                    </a>
                                    <button
                                        ref={recordNewButtonRef}
                                        onClick={handleRecordNewClick}
                                        className="flex items-center px-6 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-medium transition-colors border border-white/10"
                                    >
                                        <RotateCcw className="w-5 h-5 mr-2" />
                                        {t('record_new')}
                                    </button>
                                </div>
                                {showDiscardDialog && (
                                    <div
                                        role="alertdialog"
                                        aria-label={recordNew.title}
                                        onKeyDown={event => {
                                            if (event.key !== 'Escape') return;
                                            event.preventDefault();
                                            event.stopPropagation();
                                            keepCurrentVideo();
                                        }}
                                        className="mt-5 w-full max-w-md rounded-xl border border-indigo-400/30 bg-slate-800 p-4 text-center">
                                        <p className="mb-4 font-medium">{recordNew.title}</p>
                                        <div className="flex flex-wrap justify-center gap-3">
                                            <button ref={keepVideoButtonRef} onClick={keepCurrentVideo} className="rounded-lg border border-white/20 px-4 py-2 text-sm">
                                                {recordNew.keep}
                                            </button>
                                            <button onClick={confirmRecordNew} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold hover:bg-indigo-500">
                                                {recordNew.confirm}
                                            </button>
                                        </div>
                                    </div>
                                )}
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
                                    onClick={() => setHistory([])}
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
                                            <div className="absolute top-2 right-2">
                                                <button
                                                    onClick={() => deleteHistoryItem(session.id)}
                                                    className="p-1 bg-black/50 text-white/50 hover:text-red-400 rounded-full hover:bg-black/80 transition-all"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="p-3">
                                            <div className="text-xs text-slate-400 mb-1">
                                                {session.date.toLocaleTimeString(locale)}
                                            </div>
                                            <a
                                                href={session.url}
                                                download={`recording-${session.id}.${session.extension}`}
                                                className="mb-2 inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                                            >
                                                <Download aria-hidden="true" className="h-4 w-4" />
                                                {t('download_video')}
                                                <span className="sr-only"> {session.date.toLocaleTimeString(locale)}</span>
                                            </a>
                                            <div className="text-[10px] text-slate-500 flex items-center gap-1">
                                                <AlertTriangle className="w-3 h-3 text-yellow-500/50" />
                                                {t('recent_download_note')}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <SEOContent />

            </div>
        </div>
    );
}
