import { Shield, Zap, Monitor, Cpu } from 'lucide-react';
import { useTranslations } from 'next-intl';

const FeaturesSection = () => {
    const t = useTranslations('Features');

    const features = [
        {
            icon: <Shield className="w-8 h-8 text-indigo-400" />,
            title: t('secure_title'),
            description: t('secure_desc')
        },
        {
            icon: <Zap className="w-8 h-8 text-yellow-400" />,
            title: t('install_title'),
            description: t('install_desc')
        },
        {
            icon: <Monitor className="w-8 h-8 text-purple-400" />,
            title: t('quality_title'),
            description: t('quality_desc')
        },
        {
            icon: <Cpu className="w-8 h-8 text-emerald-400" />,
            title: t('unlimited_title'),
            description: t('unlimited_desc')
        }
    ];

    return (
        <section className="py-24 relative z-10">
            <div className="container mx-auto px-4">
                <div className="text-center mb-16">
                    <h2 className="text-3xl md:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400 mb-4">
                        {t('title')}
                    </h2>
                    <p className="text-slate-400 text-lg max-w-2xl mx-auto">
                        {t('subtitle')}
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
