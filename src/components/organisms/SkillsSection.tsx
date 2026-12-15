'use client';

import { useTranslations } from 'next-intl';
import React, { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GlassLight } from '@/components/atoms/GlassLight';
import { Icon } from '@/components/atoms/Icon';
import { enter, io } from '@/components/atoms/RevealOnScroll';
import { SkillCard } from '@/components/molecules/SkillCard';
import { skills } from '@/data/portfolio';
import { SkillCategory } from '@/types';
import { cn } from '@/utils';

interface CategoryButtonProps {
	readonly category: string;
	readonly label: string;
	readonly isActive: boolean;
	readonly onClick: (category: string) => void;
}

const CategoryButton = memo<CategoryButtonProps>(({ category, label, isActive, onClick }) => (
	<button
		type="button"
		onClick={() => onClick(category)}
		className={cn(
			'px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 flex items-center gap-2 hover:scale-105 active:scale-95',
			isActive
				? 'bg-blue-500 text-white shadow-lg'
				: 'bg-white/10 text-gray-300 hover:bg-white/20 hover:text-white',
		)}
		role="tab"
		aria-selected={isActive}
	>
		{category === 'featured' && (
			<Icon name="star" size={16} className={cn(isActive ? 'text-yellow-300' : 'text-yellow-400')} />
		)}
		{label}
	</button>
));

CategoryButton.displayName = 'CategoryButton';

const SkillsSection: React.FC = () => {
	const t = useTranslations('skills');
	const [activeCategory, setActiveCategory] = useState<string>('featured');
	const [clicked, setClicked] = useState(false);
	// Wrapper height before a filter change, so the blocks below glide instead of jumping.
	const wrap = useRef<HTMLDivElement>(null);
	const glideFrom = useRef<number | null>(null);

	const getCategoryLabel = useCallback(
		(category: string): string => {
			if (category === 'featured') return t('categories.featured', { default: 'Featured' });
			if (category === 'all') return t('categories.all');
			const categoryKey = category as keyof typeof SkillCategory;
			return t(`categories.${categoryKey}`, { default: category });
		},
		[t],
	);

	const categories = useMemo(() => {
		const uniqueCategories = new Set(skills.map((skill) => skill.category));
		return ['featured', 'all', ...Array.from(uniqueCategories)];
	}, []);

	const filteredSkills = useMemo(() => {
		if (activeCategory === 'featured') {
			return skills.filter((skill) => skill.featured);
		}
		return activeCategory === 'all' ? skills : skills.filter((skill) => skill.category === activeCategory);
	}, [activeCategory]);

	const handleCategoryChange = useCallback((category: string) => {
		setClicked(true);
		const el = wrap.current;
		if (el) {
			glideFrom.current = el.offsetHeight;
			el.style.height = `${el.offsetHeight}px`;
			el.style.overflow = 'hidden';
		}
		setActiveCategory(category);
	}, []);

	// After the new grid renders: animate the wrapper from the old height to the grid's own.
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs on each filter change
	useLayoutEffect(() => {
		const el = wrap.current;
		const grid = el?.firstElementChild as HTMLElement | null;
		if (!el || !grid || glideFrom.current === null) return;
		glideFrom.current = null;
		void el.offsetHeight; // flush the start height so the transition runs
		el.style.transition = 'height 0.25s ease-out';
		el.style.height = `${grid.offsetHeight}px`;
		const t = setTimeout(() => {
			el.style.removeProperty('height');
			el.style.removeProperty('overflow');
			el.style.removeProperty('transition');
		}, 260);
		return () => clearTimeout(t);
	}, [activeCategory]);

	return (
		<section id="skills" className="py-20 relative">
			<div className="container mx-auto px-4 relative z-10">
				<div className="io text-center mb-16 mt-10" style={io(0, 30)}>
					<div className="max-w-3xl mx-auto">
						<h2 className="text-4xl md:text-5xl font-bold mb-6 drop-shadow-lg">
							<span className="bg-gradient-to-r from-purple-300 via-pink-300 to-purple-400 bg-clip-text text-transparent [text-shadow:none]">
								{t('title')}
							</span>
						</h2>
						<p className="text-lg text-gray-500 leading-relaxed">{t('description')}</p>
					</div>
				</div>

				<div className="io mb-12" style={io(0, 20)}>
					<div className="flex flex-wrap justify-center gap-3" role="tablist">
						{categories.map((category) => (
							<CategoryButton
								key={category}
								category={category}
								label={getCategoryLabel(category)}
								isActive={activeCategory === category}
								onClick={handleCategoryChange}
							/>
						))}
					</div>
				</div>

				{/* Keyed by filter: changing it re-creates the grid so its entrance animation replays. */}
				<div ref={wrap}>
				<div
					key={activeCategory}
					className="enter grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
					// Starts opaque: a fade from transparent left one empty frame between grids.
					style={{ ...enter(0, 8, 1), '--enter-dur': '0.25s', '--enter-o': 1 } as React.CSSProperties}
					role="tabpanel"
				>
					{filteredSkills.map((skill) => (
						<SkillCard key={`${activeCategory}-${skill.id}`} skill={skill} shown={clicked} />
					))}
				</div>
				</div>

				<div className="io mt-20 grid grid-cols-1 md:grid-cols-2 gap-8" style={io(0, 30)}>
					<div className="glass text-center p-6 bg-white/5 rounded-xl border border-white/10">
						<div className="text-3xl font-bold text-blue-400 mb-2">{skills.length}+</div>
						<div className="text-gray-400">{t('stats.skills')}</div>
						<GlassLight />
					</div>

					<div className="glass text-center p-6 bg-white/5 rounded-xl border border-white/10">
						<div className="text-3xl font-bold text-purple-400 mb-2">3+</div>
						<div className="text-gray-400">{t('stats.years')}</div>
						<GlassLight />
					</div>
				</div>
			</div>
		</section>
	);
};

export default memo(SkillsSection);
export { SkillsSection };
