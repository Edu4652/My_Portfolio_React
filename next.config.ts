import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
	reactStrictMode: true,
	poweredByHeader: false,

	images: {
		unoptimized: true,
		remotePatterns: [
			{ protocol: 'https', hostname: 'images.unsplash.com', port: '', pathname: '/**' },
			{ protocol: 'https', hostname: 'via.placeholder.com', port: '', pathname: '/**' },
		],
		formats: ['image/webp', 'image/avif'],
	},

	compiler: {
		removeConsole: process.env.NODE_ENV === 'production' && { exclude: ['error'] },
	},

	experimental: {
		optimizePackageImports: ['framer-motion', 'lucide-react'],
	},

	async headers() {
		return [
			{
				source: '/(.*)',
				headers: [
					{ key: 'X-Frame-Options', value: 'DENY' },
					{ key: 'X-Content-Type-Options', value: 'nosniff' },
					{ key: 'Referrer-Policy', value: 'origin-when-cross-origin' },
				],
			},
		];
	},

	async redirects() {
		return [{ source: '/home', destination: '/#home', permanent: true }];
	},
};

export default withNextIntl(nextConfig);
