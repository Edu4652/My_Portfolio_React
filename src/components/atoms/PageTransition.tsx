'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { ReactNode } from 'react';

interface PageTransitionProps {
	children: ReactNode;
	className?: string;
}

export function PageTransition({ children, className = '' }: PageTransitionProps) {
	const pageVariants = {
		initial: {
			// 0.01, not 0: this wraps the whole page and Chrome doesn't count opacity-0 content
			// as painted, so LCP waited for JavaScript.
			opacity: 0.01,
			y: 50,
			scale: 0.95,
		},
		in: {
			opacity: 1,
			y: 0,
			scale: 1,
		},
		out: {
			opacity: 0,
			y: -50,
			scale: 1.05,
		},
	};

	const pageTransition = {
		type: 'tween' as const,
		ease: 'anticipate' as const,
		duration: 0.6,
	};

	return (
		<AnimatePresence mode="wait">
			<motion.div
				initial="initial"
				animate="in"
				exit="out"
				variants={pageVariants}
				transition={pageTransition}
				className={className}
			>
				{children}
			</motion.div>
		</AnimatePresence>
	);
}
