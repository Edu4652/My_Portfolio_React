'use client';

import { useTranslations } from 'next-intl';
import type React from 'react';
import { AfterLoad } from '@/components/atoms/AfterLoad';
import { Backdrop } from '@/components/atoms/Backdrop';
import { Badge } from '@/components/atoms/Badge';
import { Button } from '@/components/atoms/Button';
import FluidSimulation from '@/components/atoms/FluidSimulation';
import { Icon } from '@/components/atoms/Icon';
import { Magnetic } from '@/components/atoms/Magnetic';
import { personalInfo } from '@/data/portfolio';

// Entrance timing for `.enter` (CSS keyframes), as in the Rust version.
const enter = (delay: number, y: number, scale: number) =>
	({ '--enter-delay': `${delay}ms`, '--enter-y': `${y}px`, '--enter-scale': scale }) as React.CSSProperties;

// Rotating shapes, fixed to the viewport.
const SHAPES = [
	['top-20 left-20 w-32 h-32 border-blue-400/10 rounded-lg opacity-30', 'spin-slow'],
	['top-40 right-32 w-24 h-24 border-purple-400/10 rounded-full opacity-25', 'spin-rev'],
	['bottom-32 left-1/4 w-20 h-20 border-pink-400/10 opacity-20', 'spin-slow'],
] as const;

const SOCIAL =
	'p-3 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 hover:bg-white/20 transition hover:scale-[1.2] hover:-translate-y-[5px] active:scale-95';

const scrollToId = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

const HeroSection: React.FC = () => {
	const t = useTranslations('hero');

	return (
		<section id="home" className="hero-section-adaptive flex items-center justify-center relative overflow-hidden">
			<div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
				{SHAPES.map(([at, anim]) => (
					<div key={at} className={`${anim} absolute border-2 ${at}`} />
				))}
			</div>
			<AfterLoad>
				<Backdrop />
				<FluidSimulation />
			</AfterLoad>
			<div
				className="blob absolute top-20 left-10 w-[300px] h-[300px] bg-[rgba(59,130,246,0.05)]"
				aria-hidden="true"
			/>
			<div
				className="blob absolute bottom-20 right-20 w-[200px] h-[200px] bg-[rgba(139,92,246,0.05)]"
				aria-hidden="true"
			/>
			<div className="absolute inset-0 bg-gradient-to-br from-blue-900/5 via-purple-900/5 to-pink-900/5" />

			<div className="container mx-auto my-auto px-4 sm:px-6 relative z-10 w-full">
				<div className="text-center max-w-4xl mx-auto space-y-4 sm:space-y-6">
					<div className="enter mb-3 sm:mb-6" style={enter(300, 30, 1)}>
						<Badge variant="glass" size="lg" animated>
							<Icon name="heart" size={16} className="mr-2" />
							{t('greeting')}
						</Badge>
					</div>

					<div className="float">
						<div className="inline-block">
							<h1 className="enter text-4xl sm:text-5xl md:text-7xl font-bold mb-3 sm:mb-6 mt-4" style={enter(500, 50, 0.8)}>
								<span className="glitch relative inline-block text-blue-400">{personalInfo.name}</span>
							</h1>
						</div>
					</div>

					<h2 className="enter text-xl sm:text-2xl md:text-3xl text-gray-300 mb-2 sm:mb-4" style={enter(800, 30, 1)}>
						{t('title')}
					</h2>

					<p
						className="enter text-base sm:text-lg text-gray-500 mb-4 sm:mb-8 max-w-2xl mx-auto leading-relaxed px-4"
						style={enter(1100, 20, 1)}
					>
						{t('description')}
					</p>

					<div className="enter flex flex-wrap justify-center gap-3 mb-6 sm:mb-12" style={enter(500, 30, 1)}>
						{['React', 'TypeScript', 'Node.js', 'Next.js'].map((tech, i) => (
							<div key={tech} className="enter" style={enter(1000 + i * 100, 0, 0.8)}>
								<Badge variant="glass" size="md" animated>
									{tech}
								</Badge>
							</div>
						))}
					</div>

					<div
						className="enter flex flex-col sm:flex-row gap-4 sm:gap-12 justify-center items-center px-4"
						style={enter(700, 30, 1)}
					>
						<Magnetic>
							<Button
								variant="primary"
								size="lg"
								icon={<Icon name="code" size={20} />}
								iconPosition="right"
								className="w-full sm:min-w-[200px] backdrop-blur-sm bg-gradient-to-r from-blue-500/80 to-purple-500/80 shadow-lg hover:shadow-blue-500/25 transition-all duration-300"
								onClick={() => scrollToId('projects')}
							>
								{t('cta.viewProjects')}
							</Button>
						</Magnetic>
						<Magnetic>
							<Button
								variant="secondary"
								size="lg"
								icon={<Icon name="mail" size={20} />}
								className="w-full sm:min-w-[200px] backdrop-blur-sm bg-gradient-to-r from-purple-500/20 to-pink-500/20 border-purple-400/50 shadow-lg hover:shadow-purple-500/25 transition-all duration-300"
								onClick={() => scrollToId('contact')}
							>
								{t('cta.contact')}
							</Button>
						</Magnetic>
					</div>

					<div className="enter flex justify-center gap-6 mt-12" style={enter(900, 30, 1)}>
						<a href={personalInfo.github} target="_blank" rel="noopener noreferrer" aria-label="GitHub" className={SOCIAL}>
							<Icon name="github" size={24} />
						</a>
						<a href={personalInfo.linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" className={SOCIAL}>
							<Icon name="linkedin" size={24} />
						</a>
					</div>
				</div>
			</div>

			<div
				className="enter relative mt-8 md:mt-0 md:absolute md:bottom-8 w-full flex justify-center"
				style={enter(2000, 20, 1)}
			>
				<div className="bob flex flex-col items-center text-gray-400 text-center">
					<span className="text-sm mb-2">{t('scroll')}</span>
					<Icon name="chevronRight" size={24} className="rotate-90" />
				</div>
			</div>
		</section>
	);
};

export { HeroSection };
