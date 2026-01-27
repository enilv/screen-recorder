import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
    /* config options here */
    basePath: '/private-screen-recorder',
    // output: "export", // Disabled because next-intl middleware doesn't fully support static export in this mode usually, but allow it if needed. Actually standard next-intl + middleware requires Node server OR static export with specific config.
    // For static export with next-intl, we usually need 'output: export' AND generateStaticParams in all pages.
    // output: "export", // Middleware is enabled, so we cannot use static export. Vercel will handle this automatically.
    images: {
        unoptimized: true,
    },
};

export default withNextIntl(nextConfig);
