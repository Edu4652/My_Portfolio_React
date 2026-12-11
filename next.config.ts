import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// Única configuración (antes había también un next.config.js, que era el que se usaba:
// sus opciones están aquí). Next 16 ya no admite la opción `eslint`.
const nextConfig: NextConfig = {
	reactStrictMode: true,
	poweredByHeader: false,

	// Uncomment for static export (Cloudflare Pages, etc.)
	// output: 'export',
	// trailingSlash: true,
	images: {
		unoptimized: true,
		remotePatterns: [
			{ protocol: 'https', hostname: 'images.unsplash.com', port: '', pathname: '/**' },
			{ protocol: 'https', hostname: 'via.placeholder.com', port: '', pathname: '/**' },
		],
		formats: ['image/webp', 'image/avif'],
	},

	compiler: {
		// Remove console logs in production (except errors)
		removeConsole: process.env.NODE_ENV === 'production' && { exclude: ['error'] },
	},

	experimental: {
		optimizePackageImports: ['framer-motion', 'lucide-react'],
	},

	// Security headers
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

	// Redirects for SEO
	async redirects() {
		return [{ source: '/home', destination: '/#home', permanent: true }];
	},
};

export default withNextIntl(nextConfig);
