import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import React from 'react';
import type { Metadata } from 'next';

export function generateStaticParams() {
    return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    const t = await getTranslations({ locale, namespace: 'Metadata' });

    return {
        metadataBase: new URL('https://www.1daytools.com'),
        title: t('title'),
        description: t('description'),
        authors: [{ name: '1Day Tools Team', url: 'https://www.1daytools.com' }],
        alternates: {
            canonical: `https://www.1daytools.com/${locale === 'en' ? '' : locale + '/'}web-screen-recorder`,
            languages: {
                en: 'https://www.1daytools.com/web-screen-recorder',
                ko: 'https://www.1daytools.com/ko/web-screen-recorder',
                ja: 'https://www.1daytools.com/ja/web-screen-recorder',
                zh: 'https://www.1daytools.com/zh/web-screen-recorder',
            },
        },
        openGraph: {
            title: t('title'),
            description: t('description'),
            url: `https://www.1daytools.com/${locale === 'en' ? '' : locale + '/'}web-screen-recorder`,
            siteName: '1Day Tools',
            locale,
            type: 'website',
        },
        other: {
            "google-adsense-account": "ca-pub-4038898680989973",
        }
    };
}

export default async function LocaleLayout({
    children,
    params
}: {
    children: React.ReactNode;
    params: Promise<{ locale: string }>;
}) {
    const { locale } = await params;

    // Ensure that the incoming `locale` is valid
    if (!routing.locales.includes(locale as any)) {
        notFound();
    }

    // Enable static rendering
    setRequestLocale(locale);

    const messages = await getMessages();

    return (
        <NextIntlClientProvider messages={messages}>
            {children}
        </NextIntlClientProvider>
    );
}
