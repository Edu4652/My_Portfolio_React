'use client';

import { useLocale, useTranslations } from 'next-intl';
import React, { memo } from 'react';
import { Badge } from '@/components/atoms/Badge';
import { Icon } from '@/components/atoms/Icon';
import { enter, io } from '@/components/atoms/RevealOnScroll';
import { Experience } from '@/types';
import { cn, formatDate } from '@/utils';

interface ExperienceCardProps {
	readonly experience: Experience;
	readonly index?: number;
	readonly className?: string;
}

const DescriptionItem = memo<{ readonly item: string; readonly delay: number }>(({ item, delay }) => (
	<li
		className="enter flex items-start gap-3 text-gray-300"
		style={{ ...enter(delay, 0, 1), '--enter-dur': '0.3s' } as React.CSSProperties}
	>
		<div className="w-1.5 h-1.5 bg-blue-400 rounded-full mt-2 flex-shrink-0" />
		<span className="text-sm leading-relaxed">{item}</span>
	</li>
));

DescriptionItem.displayName = 'DescriptionItem';

const TechnologyBadge = memo<{ readonly tech: string; readonly delay: number }>(({ tech, delay }) => (
	<div className="enter" style={{ ...enter(delay, 0, 0.8), '--enter-dur': '0.3s' } as React.CSSProperties}>
		<Badge variant="glass" size="sm" animated style={enter(0, 0, 0.8)}>
			{tech}
		</Badge>
	</div>
));

TechnologyBadge.displayName = 'TechnologyBadge';

const ExperienceCard: React.FC<ExperienceCardProps> = ({ experience, index = 0, className }) => {
	const t = useTranslations('experience');
	const tItems = useTranslations('experience.items');
	const currentLocale = useLocale();

	const localeMap: Record<string, string> = {
		en: 'en-US',
		es: 'es-ES',
		fr: 'fr-FR',
		pt: 'pt-PT',
		ca: 'ca-ES',
	};

	const locale = localeMap[currentLocale] || 'es-ES';

	const getCompanyName = (experienceId: string): string => {
		const key = experienceId.replace(/-/g, '');
		return tItems(`${key}.company`);
	};

	const getPosition = (experienceId: string): string => {
		const key = experienceId.replace(/-/g, '');
		return tItems(`${key}.position`);
	};

	const getDescription = (experienceId: string): string[] => {
		const key = experienceId.replace(/-/g, '');
		return tItems.raw(`${key}.description`) as string[];
	};
	return (
		<div
			className={cn(
				'io relative pl-8 pb-8 border-l-2 border-blue-500/30',
				'before:absolute before:left-[-8px] before:top-0 before:w-4 before:h-4 before:bg-blue-500 before:rounded-full',
				'after:absolute after:left-[-2px] after:top-4 after:w-1 after:h-full after:bg-gradient-to-b after:from-blue-500/50 after:to-transparent',
				className,
			)}
			style={{ ...io(index * 100, 0), '--io-x': '-20px', '--io-dur': '0.5s' } as React.CSSProperties}
		>
			<div className="mb-4">
				<div className="flex items-center gap-3 mb-2">
					<h3 className="text-xl font-bold text-white">{getPosition(experience.id)}</h3>
					{experience.current && (
						<Badge variant="success" animated style={enter(0, 0, 0.8)}>
							<Icon name="heart" size={12} className="mr-1" />
							{t('current')}
						</Badge>
					)}
				</div>

				<div className="flex items-center gap-2 text-blue-300 mb-2">
					<Icon name="code" size={16} />
					<span className="font-semibold">{getCompanyName(experience.id)}</span>
				</div>

				<div className="flex items-center gap-2 text-gray-400 text-sm">
					<Icon name="mapPin" size={14} />
					<span>
						{formatDate(experience.startDate, locale)} -{' '}
						{experience.endDate && experience.endDate !== 'present'
							? formatDate(experience.endDate, locale)
							: t('present')}
					</span>
				</div>
			</div>

			<div className="mb-6">
				<ul className="space-y-2">
					{getDescription(experience.id).map((item, itemIndex) => (
						<DescriptionItem key={itemIndex} item={item} delay={index * 100 + itemIndex * 100} />
					))}
				</ul>
			</div>

			<div>
				<div className="flex flex-wrap gap-2">
					{experience.technologies.map((tech, techIndex) => (
						<TechnologyBadge key={tech} tech={tech} delay={index * 100 + techIndex * 50} />
					))}
				</div>
			</div>
		</div>
	);
};

export default memo(ExperienceCard);
export { ExperienceCard };
export type { ExperienceCardProps };
