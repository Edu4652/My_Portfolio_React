// Next 16 renamed the `middleware` file convention to `proxy`; behavior is the same.
import createMiddleware from 'next-intl/middleware';
import { defaultLocale, locales } from './i18n/config';

export default createMiddleware({
	locales,
	defaultLocale,
	localePrefix: 'always',
	localeDetection: true,
});

export const config = {
	matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
