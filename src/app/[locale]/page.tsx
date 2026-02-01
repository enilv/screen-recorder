"use client";

import dynamic from 'next/dynamic';

const ScreenRecorderApp = dynamic(() => import('../../components/ScreenRecorderApp'), {
    ssr: false,
    loading: () => <div className="min-h-screen bg-slate-900" /> // Minimal placeholder
});

export default function Page() {
    return <ScreenRecorderApp />;
}
