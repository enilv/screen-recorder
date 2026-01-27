import React, { useState } from 'react';
import { ChevronDown, HelpCircle, ShieldCheck, Zap } from 'lucide-react';

const SEOContent: React.FC = () => {
    return (
        <div className="mt-32 border-t border-white/5 pt-16">

            {/* Features Section */}
            <section className="mb-20 max-w-4xl mx-auto text-center">
                <h2 className="text-3xl font-bold text-white mb-12 flex items-center justify-center">
                    Why use Private Screen Recorder
                    <span className="ml-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold tracking-widest uppercase shadow-sm pointer-events-none select-none align-middle box-border border-0 ring-1 ring-white/20">Pro</span>
                    ?
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-left">
                    <div className="bg-white/5 p-8 rounded-3xl border border-white/5 hover:bg-white/[0.07] transition-colors">
                        <ShieldCheck className="w-10 h-10 text-indigo-400 mb-4" />
                        <h3 className="text-xl font-bold text-white mb-2">100% Private & Secure</h3>
                        <p className="text-slate-400 leading-relaxed">
                            Unlike other online recorders, we don't upload your video to any server.
                            All processing happens <strong>locally in your browser</strong>. Your data never leaves your device.
                        </p>
                    </div>
                    <div className="bg-white/5 p-8 rounded-3xl border border-white/5 hover:bg-white/[0.07] transition-colors">
                        <Zap className="w-10 h-10 text-indigo-400 mb-4" />
                        <h3 className="text-xl font-bold text-white mb-2">No Installation Needed</h3>
                        <p className="text-slate-400 leading-relaxed">
                            Forget about installing heavy software or suspicious Chrome extensions.
                            Web Screen Recorder Pro works instantly on any modern browser using native WebRTC technology.
                        </p>
                    </div>
                </div>
            </section>

            {/* FAQ Section */}
            <section className="max-w-3xl mx-auto">
                <h3 className="text-2xl font-bold text-white mb-8 flex items-center justify-center gap-2">
                    <HelpCircle className="w-6 h-6 text-indigo-400" />
                    Frequently Asked Questions
                </h3>

                <div className="space-y-4">
                    <FAQItem
                        question="Is this screen recorder really free?"
                        answer="Yes, it is completely free to use without any watermarks or time limits. Since it runs in your browser, we don't have expensive server costs to cover, allowing us to offer it for free."
                    />
                    <FAQItem
                        question="Why do I see a permission popup?"
                        answer={
                            <span>
                                Browsers like Chrome and Edge require your explicit permission to share your screen for privacy reasons.
                                You must select <strong>'Entire Screen'</strong> or a specific <strong>'Window'</strong> and click <strong>'Allow'</strong> to start recording.
                            </span>
                        }
                    />
                    <FAQItem
                        question="Can I record system audio?"
                        answer="Yes! When the permission popup appears, make sure to check the 'Share system audio' checkbox (usually located at the bottom left of the popup) before clicking 'Share'."
                    />
                    <FAQItem
                        question="Where is my video saved?"
                        answer="The video is processed in your browser's memory. When you click 'Download', it is saved directly to your computer's default 'Downloads' folder as a .webm file."
                    />
                    <FAQItem
                        question="What is a .webm file? How do I open it?"
                        answer="WebM is a modern video format optimized for the web. It is high quality and small in size. You can play it in Chrome, Edge, or use VLC Media Player. You can also upload it directly to YouTube."
                    />
                </div>
            </section>
        </div>
    );
};

const FAQItem = ({ question, answer }: { question: string; answer: React.ReactNode }) => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div
            className="rounded-2xl border border-white/5 overflow-hidden transition-all duration-300"
            style={{ backgroundColor: isOpen ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.02)' }}
        >
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="w-full text-left p-5 flex justify-between items-center focus:outline-none group"
            >
                <h4 className="font-medium text-white group-hover:text-indigo-300 transition-colors text-lg">
                    {question}
                </h4>
                <ChevronDown
                    className={`w-5 h-5 text-white/50 transition-transform duration-300 ${isOpen ? 'rotate-180 text-indigo-400' : ''}`}
                />
            </button>

            <div
                className={`transition-all duration-300 ease-in-out overflow-hidden ${isOpen ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'
                    }`}
            >
                <div className="p-5 pt-0 text-slate-400 leading-relaxed border-t border-white/5 mt-2">
                    {answer}
                </div>
            </div>
        </div>
    );
};

export default SEOContent;
