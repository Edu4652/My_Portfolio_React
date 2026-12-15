'use client';

import { type ReactNode, useRef } from 'react';

// Content follows the cursor with a pull proportional to its distance from the center.
// Writes the transform directly (no React state), so moving the mouse doesn't re-render.
export function Magnetic({ children, strength = 0.4 }: { children: ReactNode; strength?: number }) {
	const ref = useRef<HTMLDivElement>(null);

	const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const r = e.currentTarget.getBoundingClientRect();
		const x = (e.clientX - (r.left + r.width / 2)) * strength;
		const y = (e.clientY - (r.top + r.height / 2)) * strength;
		e.currentTarget.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.05)`;
	};

	return (
		<div
			ref={ref}
			className="transition-transform duration-300 ease-out"
			onMouseMove={onMove}
			onMouseLeave={() => {
				if (ref.current) ref.current.style.transform = '';
			}}
		>
			{children}
		</div>
	);
}
