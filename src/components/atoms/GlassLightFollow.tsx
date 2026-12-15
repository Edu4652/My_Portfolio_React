'use client';

import { useEffect } from 'react';
import { lightFollow } from '@/lib/glass';

/** Starts the mouse-following glass light from `@/lib/glass`. Renders nothing. */
export function GlassLightFollow() {
	useEffect(() => lightFollow(), []);
	return null;
}
