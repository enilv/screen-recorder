"use client";

import { useTranslations } from "next-intl";
import { Coffee, QrCode } from "lucide-react";

export function DonationBanner() {
    const t = useTranslations('Donation');

    return (
        <div className="bg-slate-800/50 p-6 rounded-2xl border border-white/5 text-center my-12 max-w-xl mx-auto backdrop-blur-sm">
            <div className="flex items-center justify-center gap-2 mb-3">
                <Coffee className="w-5 h-5 text-yellow-400" />
                <h3 className="text-lg font-bold text-white">
                    {t('title')}
                </h3>
            </div>
            <p className="text-slate-400 text-sm mb-6 max-w-sm mx-auto leading-relaxed">
                {t('description')}
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                {/* 1. Buy Me a Coffee */}
                <a
                    href="https://buymeacoffee.com/1daytools"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-5 py-2.5 bg-[#FFDD00] text-black font-bold rounded-xl hover:bg-[#FFEA5C] transition-colors w-full sm:w-auto justify-center text-sm shadow-lg shadow-yellow-500/10"
                >
                    <Coffee className="w-4 h-4" />
                    <span>{t('button_coffee')}</span>
                </a>

                {/* 2. KakaoPay QR */}
                <a
                    href="https://qr.kakaopay.com/FCjQ7cEjP"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-5 py-2.5 bg-[#FEE500] text-[#191919] font-bold rounded-xl hover:bg-[#FFF064] transition-colors w-full sm:w-auto justify-center text-sm shadow-lg shadow-yellow-500/10"
                >
                    <QrCode className="w-4 h-4" />
                    <span>{t('button_kakaopay')}</span>
                </a>
            </div>
        </div>
    );
}
