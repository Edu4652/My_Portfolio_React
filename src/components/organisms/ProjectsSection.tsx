'use client';

import { useLocale, useTranslations } from 'next-intl';
import React, { memo, useCallback, useEffect, useMemo } from 'react';
import { Button } from '@/components/atoms/Button';
import { Icon } from '@/components/atoms/Icon';
import { io } from '@/components/atoms/RevealOnScroll';
import { ProjectCard } from '@/components/molecules/ProjectCard';
import { personalInfo, projects } from '@/data/portfolio';
import { fitTags } from '@/utils/fitTags';

const CARD_IO = { '--io-y': '50px', '--io-dur': '0.4s' } as React.CSSProperties;

const ProjectsSection: React.FC = () => {
	const t = useTranslations('projects');
	const featuredProjects = useMemo(() => projects.filter((project) => project.featured), []);
	const locale = useLocale();

	// Re-fit tags after paint, on locale change (text length changes) and on resize.
	useEffect(() => {
		const frame = requestAnimationFrame(fitTags);
		const onResize = () => requestAnimationFrame(fitTags);
		addEventListener('resize', onResize);
		// Web fonts change text width, so re-fit once they finish loading.
		let alive = true;
		document.fonts?.ready.then(() => alive && requestAnimationFrame(fitTags));
		addEventListener('load', onResize, { once: true });
		return () => {
			alive = false;
			cancelAnimationFrame(frame);
			removeEventListener('resize', onResize);
			removeEventListener('load', onResize);
		};
	}, [locale]);

	const handleGitHubClick = useCallback(() => {
		window.open(personalInfo.github, '_blank', 'noopener,noreferrer');
	}, []);

	return (
		<section id="projects" className="py-20 relative">
			<div className="container mx-auto px-4 relative z-10 mt-10">
				<div className="io text-center mb-16" style={io(0, 30)}>
					<div className="max-w-3xl mx-auto">
						<h2 className="text-4xl md:text-5xl font-bold mb-6 drop-shadow-lg">
							<span className="bg-gradient-to-r from-cyan-300 via-blue-300 to-cyan-400 bg-clip-text text-transparent [text-shadow:none]">
								{t('title')}
							</span>
						</h2>
						<p className="text-lg text-gray-500 leading-relaxed">{t('description')}</p>
					</div>
				</div>

				{/* Only the headings and cards reveal, never their whole block: a revealing block would
				    delay its cards until both animations end. `.io-batch` staggers cards that enter
				    together instead of by list position. */}
				<div className="mb-16">
					<div className="io flex items-center gap-4 mb-8" style={io(0, 50)}>
						<div className="spin-2s">
							<Icon name="star" size={24} className="text-yellow-400" />
						</div>
						<h3 className="text-2xl font-bold">
							<span className="text-white">{t('featuredProjects')}</span>
						</h3>
					</div>

					<div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
						{featuredProjects.map((project, index) => (
							<div key={project.id} className="io io-batch" style={CARD_IO}>
								<ProjectCard project={project} index={index} className="lg:col-span-1" />
							</div>
						))}
					</div>
				</div>

				<div className="mb-12">
					<div className="io flex items-center justify-between mb-8" style={io(0, 50)}>
						<div className="flex items-center gap-4">
							<div className="pulse-tilt">
								<Icon name="code" size={24} className="text-blue-400" />
							</div>
							<h3 className="text-2xl font-bold">
								<span className="text-white">{t('allProjects')}</span>
							</h3>
						</div>

						<div className="transition-transform duration-200 hover:scale-105 active:scale-95">
							<Button
								variant="secondary"
								size="sm"
								icon={<Icon name="github" size={16} />}
								iconPosition="right"
								onClick={handleGitHubClick}
							>
								{t('viewGitHub')}
							</Button>
						</div>
					</div>

					<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
						{projects.map((project, index) => (
							<div
								key={project.id}
								className="io io-batch transition-transform duration-300 hover:-translate-y-2.5"
								style={CARD_IO}
							>
								<ProjectCard project={project} index={index} />
							</div>
						))}
					</div>
				</div>

				<div className="io" style={io(0, 30)}>
					<div className="text-center relative overflow-hidden">
						<div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 via-purple-500/5 to-blue-500/5 rounded-2xl" />
						<div className="absolute inset-0 backdrop-blur-sm" />

						<div className="relative bg-black/30 rounded-2xl p-8 border border-white/10 border-dashed">
							<div className="flex items-center justify-center gap-3 mb-4">
								<Icon name="info" size={24} className="text-blue-400" />
								<h3 className="text-xl font-semibold">
									<span className="text-blue-400">{t('portfolioConstruction')}</span>
								</h3>
							</div>

							<p className="text-gray-500 max-w-2xl mx-auto leading-relaxed">{t('comingSoon')}</p>

							<div className="breathe mt-6 flex items-center justify-center gap-2 text-sm text-gray-400">
								<Icon name="clock" size={16} />
								<span>{t('updatesComingSoon')}</span>
							</div>
						</div>
					</div>
				</div>
			</div>
		</section>
	);
};

export default memo(ProjectsSection);
export { ProjectsSection };
