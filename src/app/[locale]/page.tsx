import { getTranslations, setRequestLocale } from 'next-intl/server';
import ScreenRecorderApp from '../../components/ScreenRecorderApp';

const stripHtml = (value: string) => value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

type LocaleKey = 'en' | 'ko' | 'ja' | 'zh';

type GuideSection = {
    title: string;
    description: string;
    bullets: string[];
};

const GUIDE_COPY: Record<
    LocaleKey,
    {
        eyebrow: string;
        heading: string;
        intro: string;
        sections: GuideSection[];
        supportPrefix: string;
        supportSuffix: string;
    }
> = {
    en: {
        eyebrow: 'Recording Guide',
        heading: 'Choose capture scope by delivery goal, not by habit.',
        intro:
            'This recorder is most useful when you decide first whether the final output is for bug reporting, tutorial sharing, team handoff, or personal archiving. The right capture surface and audio mix depend on that goal.',
        sections: [
            {
                title: 'Tab capture is best for clean demos',
                description: 'If the goal is a tutorial, workflow explanation, or bug report inside one browser tab, tab recording keeps the frame focused and reduces accidental exposure.',
                bullets: [
                    'Use tab mode when browser UI is irrelevant to the explanation.',
                    'Prefer it for lightweight files and cleaner narration.',
                    'It also lowers the chance of notifications or other windows appearing.',
                ],
            },
            {
                title: 'Window or screen capture is best for workflows',
                description: 'Choose a full window or entire screen only when the explanation requires context outside the browser, such as desktop apps, file movement, or multi-window collaboration.',
                bullets: [
                    'Close unrelated windows before recording longer sessions.',
                    'Check whether system audio or microphone is actually needed before starting.',
                    'Run one short test clip to verify permissions and final playback quality.',
                ],
            },
            {
                title: 'Interpret output as evidence, not as archive master',
                description: 'Browser recording is excellent for fast capture and local privacy, but it is still a working copy that may need trimming, renaming, or conversion later.',
                bullets: [
                    'Rename files immediately if you record multiple takes.',
                    'For long-term storage, keep a simple naming convention and review format compatibility.',
                    'If audio sync matters, verify one exported clip before recording a full session.',
                ],
            },
        ],
        supportPrefix: 'We keep browser-specific notes and recording guidance updated as permissions and playback behavior change. Questions or correction requests:',
        supportSuffix: '.',
    },
    ko: {
        eyebrow: '녹화 가이드',
        heading: '익숙한 방식이 아니라 결과물 목적에 맞춰 캡처 범위를 고르세요.',
        intro:
            '이 녹화 도구는 버그 제보, 튜토리얼, 팀 인수인계, 개인 기록 중 어떤 용도로 쓸지 먼저 정한 뒤 캡처 범위와 오디오 구성을 고를 때 가장 효율적입니다. 목적이 달라지면 적합한 녹화 범위도 달라집니다.',
        sections: [
            {
                title: '탭 녹화는 깔끔한 데모에 적합합니다',
                description: '브라우저 탭 하나 안에서 설명이 끝나는 튜토리얼, 기능 안내, 버그 재현은 탭 녹화가 가장 안전하고 군더더기가 적습니다.',
                bullets: [
                    '브라우저 UI가 중요하지 않다면 탭 녹화가 가장 깔끔합니다.',
                    '파일 용량과 설명 집중도를 함께 관리하기 좋습니다.',
                    '알림이나 다른 창 노출 위험도 줄일 수 있습니다.',
                ],
            },
            {
                title: '창/전체 화면은 작업 흐름 설명용입니다',
                description: '데스크톱 앱, 파일 이동, 여러 창 협업처럼 브라우저 밖 맥락이 필요한 경우에만 창 또는 전체 화면 녹화를 선택하는 편이 좋습니다.',
                bullets: [
                    '긴 녹화 전에는 불필요한 창을 먼저 닫아두세요.',
                    '시스템 오디오와 마이크가 모두 필요한지 시작 전에 판단하세요.',
                    '권한과 화질 확인용으로 짧은 테스트 영상을 먼저 찍는 것이 안전합니다.',
                ],
            },
            {
                title: '출력 파일은 증거용 초안처럼 다루세요',
                description: '브라우저 녹화는 빠른 캡처와 프라이버시에는 강하지만, 장기 보관본으로는 파일명 정리나 포맷 점검이 추가로 필요할 수 있습니다.',
                bullets: [
                    '여러 번 녹화할 때는 바로 파일명을 정리하는 것이 좋습니다.',
                    '장기 보관 시에는 이름 규칙과 재생 호환성을 함께 점검하세요.',
                    '오디오 싱크가 중요하면 전체 녹화 전에 샘플 파일로 먼저 확인하세요.',
                ],
            },
        ],
        supportPrefix: '브라우저 권한과 재생 동작 변화에 맞춰 녹화 가이드를 계속 보강합니다. 문의나 수정 요청은',
        supportSuffix: '로 보내주세요.',
    },
    ja: {
        eyebrow: '録画ガイド',
        heading: '慣れではなく、最終成果物の目的でキャプチャ範囲を選んでください。',
        intro:
            'この録画ツールは、バグ報告、チュートリアル、引き継ぎ、個人記録のどれに使うかを先に決め、その目的に合わせてキャプチャ範囲と音声構成を選ぶ時に最も有効です。',
        sections: [
            {
                title: 'タブ録画はクリーンなデモ向け',
                description: '1つのブラウザタブ内で説明が完結するチュートリアルや不具合再現には、タブ録画が最も安全です。',
                bullets: [
                    'ブラウザUIが不要ならタブ録画が最もすっきりします。',
                    'ファイルサイズと説明集中度を両立しやすいです。',
                    '通知や別ウィンドウ露出のリスクも下げられます。',
                ],
            },
            {
                title: 'ウィンドウ/全画面は流れ説明向け',
                description: 'デスクトップアプリ、ファイル移動、複数ウィンドウ操作など、ブラウザ外文脈が必要な場合に限って選ぶのが適切です。',
                bullets: [
                    '長い録画前に不要なウィンドウは閉じてください。',
                    'システム音声とマイクが本当に必要か先に確認します。',
                    '権限と画質確認用に短いテスト録画を挟むと安全です。',
                ],
            },
            {
                title: '出力は作業証跡として扱う',
                description: 'ブラウザ録画は高速でプライベートですが、長期保管や正式提出用にはファイル名整理や形式確認が別途必要な場合があります。',
                bullets: [
                    '複数テイクを取る時は直後にファイル名を整理してください。',
                    '保管用途なら命名規則と再生互換性も確認してください。',
                    '音ズレが重要なら本番前にサンプル出力で確認してください。',
                ],
            },
        ],
        supportPrefix: '権限仕様や再生挙動の変化に合わせて録画ガイドを更新しています。修正依頼やお問い合わせは',
        supportSuffix: 'までお願いします。',
    },
    zh: {
        eyebrow: '录制指南',
        heading: '不要按习惯选择录制范围，而要按最终用途来选。',
        intro:
            '这个录屏工具在你先明确“是为了提 bug、做教程、做交接，还是做个人留档”之后最有价值。不同目的决定了应录标签页、窗口还是整个屏幕，也决定是否真的需要音频。',
        sections: [
            {
                title: '标签页录制适合干净演示',
                description: '如果讲解内容只发生在一个浏览器标签页里，标签页录制通常最干净，也最不容易暴露无关信息。',
                bullets: [
                    '浏览器外壳不重要时，优先选择标签页录制。',
                    '更容易得到轻量且清晰的演示文件。',
                    '还能降低通知或其他窗口误入画面的风险。',
                ],
            },
            {
                title: '窗口或整屏适合流程说明',
                description: '只有在需要展示桌面软件、文件移动、多窗口协作时，才建议使用窗口或整屏录制。',
                bullets: [
                    '长录制前请先关闭无关窗口。',
                    '开始前先判断系统音频和麦克风是否都需要。',
                    '先录一段短样本确认权限和回放效果会更安全。',
                ],
            },
            {
                title: '输出文件应视为工作稿',
                description: '浏览器录屏很适合快速取证和本地隐私保护，但用于长期归档或正式交付时，仍应再做命名整理与兼容性确认。',
                bullets: [
                    '多次录制时建议立刻整理文件名。',
                    '长期保存时请一起检查命名规则与播放兼容性。',
                    '如果音画同步很重要，应先验证一段导出样本。',
                ],
            },
        ],
        supportPrefix: '我们会根据浏览器权限和播放行为变化持续更新录制说明。修正建议或联系请发送至',
        supportSuffix: '。',
    },
};

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    const localeKey: LocaleKey = (['en', 'ko', 'ja', 'zh'] as const).includes(locale as LocaleKey)
        ? (locale as LocaleKey)
        : 'en';

    const tSeo = await getTranslations({ locale, namespace: 'SEO' });
    const guide = GUIDE_COPY[localeKey];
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

                    <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-950/40 p-5">
                        <div className="space-y-2">
                            <span className="inline-flex rounded-full border border-cyan-400/20 bg-cyan-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
                                {guide.eyebrow}
                            </span>
                            <h3 className="text-xl font-semibold text-white">{guide.heading}</h3>
                            <p className="text-slate-300 leading-relaxed">{guide.intro}</p>
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                            {guide.sections.map((section) => (
                                <article key={section.title} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                                    <h4 className="font-medium text-white">{section.title}</h4>
                                    <p className="mt-2 text-sm leading-relaxed text-slate-300">{section.description}</p>
                                    <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-400">
                                        {section.bullets.map((bullet) => (
                                            <li key={bullet} className="flex items-start gap-2">
                                                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-cyan-300" />
                                                <span>{bullet}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </article>
                            ))}
                        </div>
                        <p className="text-sm leading-relaxed text-slate-400">
                            {guide.supportPrefix}{' '}
                            <a href="mailto:contact@1daytools.com" className="font-medium text-cyan-300 hover:text-cyan-200 transition-colors">
                                contact@1daytools.com
                            </a>
                            {guide.supportSuffix}
                        </p>
                    </div>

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
