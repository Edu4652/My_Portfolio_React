'use client';

import { useEffect } from 'react';
import { lightFollow } from '@/lib/glass';

/** Activa la luz del cristal que sigue al ratón (ver `@/lib/glass`). No pinta nada. */
export function GlassLightFollow() {
	useEffect(() => lightFollow(), []);
	return null;
}
