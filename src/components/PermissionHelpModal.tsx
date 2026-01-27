import React, { useState } from 'react';
import { Shield, RefreshCw, X, Lock, AlertTriangle, Apple, Chrome, Keyboard } from 'lucide-react';

interface PermissionHelpModalProps {
    onClose: () => void;
}

const PermissionHelpModal: React.FC<PermissionHelpModalProps> = ({ onClose }) => {
    const [activeTab, setActiveTab] = useState<'chrome' | 'safari' | 'shortcuts'>('chrome');

    const handleReload = () => {
        window.location.reload();
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
            <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">

                {/* Header */}
                <div className="p-6 border-b border-white/10 flex items-center justify-between bg-white/5">
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                        <Lock className="w-5 h-5 text-indigo-400" />
                        Permission Help Guide
                    </h2>
                    <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                        <X className="w-5 h-5 text-slate-400" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6">

                    {/* Privacy Assurance */}
                    <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-5 mb-8">
                        <h3 className="font-bold text-indigo-200 flex items-center gap-2 mb-3">
                            <Shield className="w-5 h-5" />
                            Your Privacy is Guaranteed
                        </h3>
                        <p className="text-sm text-indigo-100/80 leading-relaxed mb-0">
                            <strong>Private Screen Recorder</strong> operates 100% locally in your browser.
                            Microphone and Camera permissions are used <u>strictly for recording</u> and are never sent to any server.
                            Deleting your history instantly removes all data from memory.
                        </p>
                    </div>

                    {/* Instructions */}
                    <div className="mb-8">
                        <h3 className="text-white font-bold mb-4 flex items-center gap-2">
                            <AlertTriangle className="w-5 h-5 text-yellow-500" />
                            How to Unblock Permissions
                        </h3>

                        {/* Tabs */}
                        <div className="flex gap-2 mb-4">
                            <button
                                onClick={() => setActiveTab('chrome')}
                                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'chrome' ? 'bg-white text-slate-900' : 'bg-white/5 text-slate-400 hover:bg-white/10'}`}
                            >
                                <Chrome className="w-4 h-4" /> Chrome / Edge
                            </button>
                            <button
                                onClick={() => setActiveTab('safari')}
                                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'safari' ? 'bg-white text-slate-900' : 'bg-white/5 text-slate-400 hover:bg-white/10'}`}
                            >
                                <Apple className="w-4 h-4" /> Safari
                            </button>
                            <button
                                onClick={() => setActiveTab('shortcuts')}
                                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'shortcuts' ? 'bg-white text-slate-900' : 'bg-white/5 text-slate-400 hover:bg-white/10'}`}
                            >
                                <Keyboard className="w-4 h-4" /> Shortcuts
                            </button>
                        </div>

                        {/* Chrome Content */}
                        {activeTab === 'chrome' && (
                            <div className="bg-black/30 rounded-xl p-5 border border-white/5 text-sm text-slate-300 space-y-3">
                                <p className="flex items-start gap-3">
                                    <span className="bg-white/10 text-white w-5 h-5 rounded-full flex items-center justify-center text-xs flex-shrink-0 mt-0.5">1</span>
                                    <span>Click the <strong>Lock Icon (🔒)</strong> on the left side of the address bar.</span>
                                </p>
                                <p className="flex items-start gap-3">
                                    <span className="bg-white/10 text-white w-5 h-5 rounded-full flex items-center justify-center text-xs flex-shrink-0 mt-0.5">2</span>
                                    <span>Find "Microphone" or "Camera" and toggle the switch to <strong>On</strong> (or Reset Permission).</span>
                                </p>
                                <p className="flex items-start gap-3">
                                    <span className="bg-white/10 text-white w-5 h-5 rounded-full flex items-center justify-center text-xs flex-shrink-0 mt-0.5">3</span>
                                    <span>Reload the page to apply changes.</span>
                                </p>
                            </div>
                        )}

                        {/* Safari Content */}
                        {activeTab === 'safari' && (
                            <div className="bg-black/30 rounded-xl p-5 border border-white/5 text-sm text-slate-300 space-y-3">
                                <p className="flex items-start gap-3">
                                    <span className="bg-white/10 text-white w-5 h-5 rounded-full flex items-center justify-center text-xs flex-shrink-0 mt-0.5">1</span>
                                    <span>Go to the top menu bar: <strong>Safari &gt; Settings for This Website...</strong></span>
                                </p>
                                <p className="flex items-start gap-3">
                                    <span className="bg-white/10 text-white w-5 h-5 rounded-full flex items-center justify-center text-xs flex-shrink-0 mt-0.5">2</span>
                                    <span>Check "Microphone" and "Camera" options. Setup to <strong>Allow</strong>.</span>
                                </p>
                                <p className="flex items-start gap-3">
                                    <span className="bg-white/10 text-white w-5 h-5 rounded-full flex items-center justify-center text-xs flex-shrink-0 mt-0.5">3</span>
                                    <span>Alternatively: <strong>Safari &gt; Settings &gt; Websites</strong> tab to manage all sites.</span>
                                </p>
                            </div>
                        )}

                        {/* Shortcuts Content */}
                        {activeTab === 'shortcuts' && (
                            <div className="bg-black/30 rounded-xl p-5 border border-white/5 text-sm text-slate-300 space-y-3">
                                <p className="text-xs text-slate-500 mb-4">
                                    {navigator.platform.toUpperCase().indexOf('MAC') >= 0
                                        ? 'Mac shortcuts use ⌘ (Command) + ^ (Control)'
                                        : 'Windows shortcuts use Ctrl + Alt'}
                                </p>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="p-3 bg-white/5 rounded-lg flex items-center justify-between">
                                        <span>Start / Stop</span>
                                        <kbd className="bg-white/10 px-2 py-1 rounded text-xs font-mono text-white">
                                            {navigator.platform.toUpperCase().indexOf('MAC') >= 0 ? '⌘+^+S' : 'Ctrl+Alt+S'}
                                        </kbd>
                                    </div>
                                    <div className="p-3 bg-white/5 rounded-lg flex items-center justify-between">
                                        <span>Pause / Resume</span>
                                        <kbd className="bg-white/10 px-2 py-1 rounded text-xs font-mono text-white">
                                            {navigator.platform.toUpperCase().indexOf('MAC') >= 0 ? '⌘+^+P' : 'Ctrl+Alt+P'}
                                        </kbd>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="p-6 border-t border-white/10 bg-white/5 flex flex-col md:flex-row items-center justify-between gap-4">
                    <p className="text-xs text-slate-500">
                        Still having trouble? Try a hard refresh.
                    </p>
                    <div className="flex gap-3 w-full md:w-auto">
                        <button
                            onClick={onClose}
                            className="flex-1 md:flex-none px-4 py-2 text-slate-300 hover:bg-white/5 rounded-lg transition-colors text-sm font-medium"
                        >
                            Close
                        </button>
                        <button
                            onClick={handleReload}
                            className="flex-1 md:flex-none px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-bold transition-colors shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2"
                        >
                            <RefreshCw className="w-4 h-4" />
                            Reload Page
                        </button>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default PermissionHelpModal;
