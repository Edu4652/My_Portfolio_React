import React, { memo } from 'react';
import { GlassLightFollow } from '@/components/atoms/GlassLightFollow';

interface MainLayoutProps {
	readonly children: React.ReactNode;
}

const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
	return (
		<>
			<div className="fixed inset-0 bg-slate-900 footer-blur-target" />
			<main className="min-h-screen relative z-10">
				<GlassLightFollow />
				{children}
			</main>
		</>
	);
};

export default memo(MainLayout);
export { MainLayout };
