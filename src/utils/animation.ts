import { Variants } from 'framer-motion';
import { ANIMATION_DURATIONS } from '@/constants/animations';

export const createSlideUpVariant = (
	delay: number = 0,
	duration: number = ANIMATION_DURATIONS.normal,
	distance: number = 30,
): Variants => ({
	hidden: { opacity: 0, y: distance },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration, delay },
	},
});
