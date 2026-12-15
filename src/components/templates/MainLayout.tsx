import React, { memo } from 'react';
import { GlassLightFollow } from '@/components/atoms/GlassLightFollow';
import { RevealOnScroll } from '@/components/atoms/RevealOnScroll';

interface MainLayoutProps {
	readonly children: React.ReactNode;
}

const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
	return (
		<>
			<div className="fixed inset-0 bg-slate-900 footer-blur-target" />
			<main className="min-h-screen relative z-10">
				<GlassLightFollow />
				<RevealOnScroll />
				{children}
			</main>
		</>
	);
};

export default memo(MainLayout);
export { MainLayout };
