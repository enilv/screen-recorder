import React from 'react';
import { HelpCircle, ShieldCheck, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';

const stripHtml = (value: string) => value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const SEOContent: React.FC = () => {
    const t = useTranslations('SEO');
    const faqItems = ['q1', 'q2', 'q3', 'q4', 'q5'].map((key) => ({
        question: stripHtml(String(t.raw(`faq.${key}.question`))),
        answer: stripHtml(String(t.raw(`faq.${key}.answer`))),
    }));
    const faqJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: {
                '@type': 'Answer',
                text: item.answer,
            },
        })),
    };

    return (
        <div className="mt-32 border-t border-white/5 pt-16">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
            />

            {/* Features Section */}
            <section className="mb-20 max-w-4xl mx-auto text-center">
                <h2 className="text-3xl font-bold text-white mb-12 flex items-center justify-center">
                    {t('intro_title')}
                    <span className="ml-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold tracking-widest uppercase shadow-sm pointer-events-none select-none align-middle box-border border-0 ring-1 ring-white/20">Pro</span>
                    ?
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-left">
                    <div className="bg-white/5 p-8 rounded-3xl border border-white/5 hover:bg-white/[0.07] transition-colors">
                        <ShieldCheck className="w-10 h-10 text-indigo-400 mb-4" />
                        <h3 className="text-xl font-bold text-white mb-2">{t('features.privacy_title')}</h3>
                        <p className="text-slate-400 leading-relaxed">
                            {t.rich('features.privacy_desc', {
                                strong: (children) => <strong>{children}</strong>
                            })}
                        </p>
                    </div>
                    <div className="bg-white/5 p-8 rounded-3xl border border-white/5 hover:bg-white/[0.07] transition-colors">
                        <Zap className="w-10 h-10 text-indigo-400 mb-4" />
                        <h3 className="text-xl font-bold text-white mb-2">{t('features.no_install_title')}</h3>
                        <p className="text-slate-400 leading-relaxed">
                            {t('features.no_install_desc')}
                        </p>
                    </div>
                </div>
            </section>

            {/* FAQ Section */}
            <section className="max-w-3xl mx-auto">
                <h3 className="text-2xl font-bold text-white mb-8 flex items-center justify-center gap-2">
                    <HelpCircle className="w-6 h-6 text-indigo-400" />
                    {t('faq.title')}
                </h3>

                <div className="space-y-4">
                    {['q1', 'q2', 'q3', 'q4', 'q5'].map((key) => (
                        <FAQItem
                            key={key}
                            question={t(`faq.${key}.question`)}
                            answer={t.rich(`faq.${key}.answer`, {
                                strong: (children) => <strong>{children}</strong>
                            })}
                        />
                    ))}
                </div>
            </section>
        </div>
    );
};

const FAQItem = ({ question, answer }: { question: string; answer: React.ReactNode }) => {
    return (
        <article className="rounded-2xl border border-white/5 bg-white/[0.03] p-5">
            <h4 className="font-medium text-white text-lg">
                {question}
            </h4>
            <div className="mt-2 text-slate-400 leading-relaxed">
                {answer}
            </div>
        </article>
    );
};

export default SEOContent;
