import { getTranslations, setRequestLocale } from 'next-intl/server';
import ScreenRecorderApp from '../../components/ScreenRecorderApp';

const stripHtml = (value: string) => value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);

    const tSeo = await getTranslations({ locale, namespace: 'SEO' });
    const faqItems = ['q1', 'q2', 'q3', 'q4', 'q5'].map((key) => ({
        question: stripHtml(String(tSeo.raw(`faq.${key}.question`))),
        answer: stripHtml(String(tSeo.raw(`faq.${key}.answer`))),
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
        inLanguage: locale,
    };

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
            />
            <ScreenRecorderApp />

            <section className="bg-slate-900 text-slate-200 px-4 pb-24">
                <div className="max-w-4xl mx-auto rounded-3xl border border-white/10 bg-white/[0.02] p-8 md:p-10 space-y-8">
                    <header className="space-y-3">
                        <h2 className="text-2xl md:text-3xl font-bold text-white">{tSeo('intro_title')}</h2>
                        <p className="text-slate-300 leading-relaxed" dangerouslySetInnerHTML={{ __html: tSeo.raw('features.privacy_desc') }} />
                        <p className="text-slate-300 leading-relaxed">{tSeo('features.no_install_desc')}</p>
                    </header>

                    <div className="space-y-4">
                        <h3 className="text-xl font-semibold text-white">{tSeo('faq.title')}</h3>

                        {['q1', 'q2', 'q3', 'q4', 'q5'].map((key) => (
                            <article key={key} className="rounded-xl border border-white/10 bg-white/[0.05] p-4">
                                <h4 className="font-medium text-white">{tSeo(`faq.${key}.question`)}</h4>
                                <p
                                    className="mt-3 text-sm leading-relaxed text-slate-300"
                                    dangerouslySetInnerHTML={{ __html: tSeo.raw(`faq.${key}.answer`) }}
                                />
                            </article>
                        ))}
                    </div>
                </div>
            </section>
        </>
    );
}
