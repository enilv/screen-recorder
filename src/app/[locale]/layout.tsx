import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import React from 'react';
import type { Metadata } from 'next';

export function generateStaticParams() {
    return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;

    // Default metadata - should be localized in a real app
    return {
        title: 'Private Screen Recorder - Free Online Tool',
        description: 'Record your screen directly from the browser. No installation, private, and free.',
        alternates: {
            canonical: `https://1daytools.com/${locale === 'en' ? '' : locale + '/'}private-screen-recorder`,
        },
        openGraph: {
            images: ['/private-screen-recorder/icon.png'],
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
