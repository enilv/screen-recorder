import { Shield, Zap, Monitor, Cpu } from 'lucide-react';

const FeaturesSection = () => {
    const features = [
        {
            icon: <Shield className="w-8 h-8 text-indigo-400" />,
            title: "100% Private & Secure",
            description: "Your recordings are processed locally in your browser. No video data is ever sent to our servers. Your privacy is guaranteed."
        },
        {
            icon: <Zap className="w-8 h-8 text-yellow-400" />,
            title: "No Installation Needed",
            description: "Start recording instantly without downloading bulky software or extensions. Works perfectly on Chrome, Edge, and Safari."
        },
        {
            icon: <Monitor className="w-8 h-8 text-purple-400" />,
            title: "High Definition Quality",
            description: "Capture crystal clear video up to 1080p Full HD. Adjust bitrates and resolution to suit your needs."
        },
        {
            icon: <Cpu className="w-8 h-8 text-emerald-400" />,
            title: "Unlimited Recording",
            description: "Record as long as you have disk space. No artificial time limits or watermarks on your videos."
        }
    ];

    return (
        <section className="py-24 relative z-10">
            <div className="container mx-auto px-4">
                <div className="text-center mb-16">
                    <h2 className="text-3xl md:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400 mb-4">
                        Why Choose Private Recorder?
                    </h2>
                    <p className="text-slate-400 text-lg max-w-2xl mx-auto">
                        We built the simplest, fastest, and most secure screen recorder for the modern web.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                    {features.map((feature, index) => (
                        <div key={index} className="p-8 bg-white/5 border border-white/10 rounded-3xl hover:bg-white/10 transition-colors group">
                            <div className="mb-6 bg-white/5 w-16 h-16 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                                {feature.icon}
                            </div>
                            <h3 className="text-xl font-bold text-white mb-3">{feature.title}</h3>
                            <p className="text-slate-400 leading-relaxed text-sm">
                                {feature.description}
                            </p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};

export default FeaturesSection;
