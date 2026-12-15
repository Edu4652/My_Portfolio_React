export const formatDate = (date: Date | string, locale: string = 'es-ES'): string => {
	if (date === 'present' || date === 'Present') {
		return date as string;
	}

	try {
		return new Intl.DateTimeFormat(locale, {
			year: 'numeric',
			month: 'long',
		}).format(new Date(date));
	} catch {
		return String(date);
	}
};
