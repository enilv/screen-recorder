"use client";

import dynamic from 'next/dynamic';

const ScreenRecorderApp = dynamic(() => import('../../components/ScreenRecorderApp'), {
    ssr: false,
    loading: () => (
        <div className="min-h-screen bg-slate-900 flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
                <div className="relative w-16 h-16">
                    <div className="absolute inset-0 rounded-full border-4 border-slate-700"></div>
                    <div className="absolute inset-0 rounded-full border-4 border-t-indigo-500 border-r-transparent border-b-transparent border-l-transparent animate-spin"></div>
                </div>
                <p className="text-slate-400 text-sm font-medium animate-pulse">Initializing Recorder...</p>
            </div>
        </div>
    )
});

export default function Page() {
    return <ScreenRecorderApp />;
}
