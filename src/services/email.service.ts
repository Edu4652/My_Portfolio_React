import emailjs from '@emailjs/browser';
import { env } from '@/lib/env';
import type { EmailResponse, EmailTemplateParams } from '@/types';

const isConfigured = (): boolean => {
	return Boolean(env.emailjs.serviceId && env.emailjs.templateId && env.emailjs.publicKey);
};

export const initEmailJS = (): void => {
	if (isConfigured()) {
		emailjs.init(env.emailjs.publicKey);
	}
};

export const sendEmail = async (templateParams: EmailTemplateParams): Promise<EmailResponse> => {
	if (!isConfigured()) {
		// Keys are inlined at build time (NEXT_PUBLIC_EMAILJS_*); log instead of failing silently.
		console.error('EmailJS: faltan NEXT_PUBLIC_EMAILJS_SERVICE_ID / TEMPLATE_ID / PUBLIC_KEY en el build');
		return { success: false, message: 'EmailJS not configured' };
	}

	try {
		const formattedParams = {
			title: `Nuevo mensaje desde portafolio: ${templateParams.subject}`,
			name: templateParams.from_name,
			email: templateParams.from_email,
			time: new Date().toLocaleString('es-ES', {
				year: 'numeric',
				month: 'long',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit',
			}),
			message: templateParams.message,
		};

		await emailjs.send(
			env.emailjs.serviceId,
			env.emailjs.templateId,
			formattedParams,
			env.emailjs.publicKey,
		);
		return { success: true, message: 'Email sent successfully' };
	} catch (error) {
		// EmailJS rejects with { status, text } (e.g. 422 "The recipients address is empty");
		// log it to tell key, template and service errors apart.
		const { status, text } = (error ?? {}) as { status?: number; text?: string };
		console.error(`EmailJS: ${status ?? '?'}: ${text ?? String(error)}`);
		return { success: false, message: 'Failed to send email' };
	}
};
