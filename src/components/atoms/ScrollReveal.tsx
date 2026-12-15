'use client';

import { animated, useSpring } from '@react-spring/web';
import { ReactNode, useEffect, useState } from 'react';
import { useInView } from 'react-intersection-observer';

interface ScrollRevealProps {
	children: ReactNode;
	direction?: 'up' | 'down' | 'left' | 'right';
	delay?: number;
	distance?: number;
	className?: string;
}

export function ScrollReveal({
	children,
	direction = 'up',
	delay = 0,
	distance = 50,
	className = '',
}: ScrollRevealProps) {
	const [ref, inView] = useInView({
		threshold: 0.1,
		triggerOnce: true,
	});

	const [hasAnimated, setHasAnimated] = useState(false);

	useEffect(() => {
		if (inView && !hasAnimated) {
			setHasAnimated(true);
		}
	}, [inView, hasAnimated]);

	const getInitialTransform = () => {
		switch (direction) {
			case 'up':
				return `translateY(${distance}px)`;
			case 'down':
				return `translateY(-${distance}px)`;
			case 'left':
				return `translateX(${distance}px)`;
			case 'right':
				return `translateX(-${distance}px)`;
			default:
				return `translateY(${distance}px)`;
		}
	};

	const springProps = useSpring({
		from: {
			opacity: 0,
			transform: getInitialTransform(),
		},
		to: hasAnimated
			? {
					opacity: 1,
					transform: 'translateY(0px) translateX(0px)',
				}
			: {
					opacity: 0,
					transform: getInitialTransform(),
				},
		delay,
		config: {
			tension: 300,
			friction: 30,
			mass: 1,
		},
	});

	return (
		<animated.div ref={ref} className={className} style={springProps}>
			{children}
		</animated.div>
	);
}
