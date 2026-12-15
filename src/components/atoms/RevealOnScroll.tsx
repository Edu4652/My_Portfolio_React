'use client';

import { useEffect } from 'react';

// Reveals `.io` elements on scroll with two page-wide IntersectionObservers instead of one
// per component (port of the Rust `motion::reveal_on_scroll`). Each `.io` gets `in` once
// and CSS runs the transition; a MutationObserver picks up `.io` elements added later.
export function RevealOnScroll() {
	useEffect(() => {
		const make = (rootMargin: string, threshold: number) =>
			new IntersectionObserver(
				(entries, observer) => {
					// `.io-batch` staggers among elements entering together (0, 100, 200 ms…), not
					// by list position, so on mobile, where they enter one by one, none wait.
					let batch = 0;
					for (const e of entries) {
						if (!e.isIntersecting) continue;
						const el = e.target as HTMLElement;
						if (el.classList.contains('io-batch')) el.style.setProperty('--io-delay', `${batch++ * 100}ms`);
						el.classList.add('in');
						observer.unobserve(el);
					}
				},
				{ rootMargin, threshold },
			);
		// Default: first visible pixel with a 10% viewport lead, so tall blocks don't wait
		// until they're half on screen. Early (skill cards): 200 px lead and 10% visible.
		const normal = make('0px 0px 10% 0px', 0);
		const early = make('0px 0px 200px 0px', 0.1);
		const scan = () => {
			for (const el of document.querySelectorAll('.io:not(.in)')) {
				(el.classList.contains('io-early') ? early : normal).observe(el);
			}
		};
		scan();
		const mo = new MutationObserver(scan);
		mo.observe(document.body, { childList: true, subtree: true });
		return () => {
			mo.disconnect();
			normal.disconnect();
			early.disconnect();
		};
	}, []);
	return null;
}

// Style for `.io`: entrance delay and vertical offset.
export const io = (delay: number, y: number) => ({ '--io-delay': `${delay}ms`, '--io-y': `${y}px` }) as React.CSSProperties;

// Style for `.enter` (CSS keyframes on mount): delay, vertical offset and start scale.
export const enter = (delay: number, y: number, scale: number) =>
	({ '--enter-delay': `${delay}ms`, '--enter-y': `${y}px`, '--enter-scale': scale }) as React.CSSProperties;
