import { getTranslations, setRequestLocale } from 'next-intl/server';
import ScreenRecorderApp from '../../components/ScreenRecorderApp';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);

    const tSeo = await getTranslations({ locale, namespace: 'SEO' });

    return (
        <>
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
                            <details key={key} className="rounded-xl border border-white/10 bg-white/[0.03] p-4 open:bg-white/[0.07]">
                                <summary className="cursor-pointer font-medium text-white">
                                    {tSeo(`faq.${key}.question`)}
                                </summary>
                                <p
                                    className="mt-3 text-sm leading-relaxed text-slate-300"
                                    dangerouslySetInnerHTML={{ __html: tSeo.raw(`faq.${key}.answer`) }}
                                />
                            </details>
                        ))}
                    </div>
                </div>
            </section>
        </>
    );
}
