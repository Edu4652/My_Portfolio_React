'use client';

import { animated, useSpring, useTrail } from '@react-spring/web';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';

export function ConstellationNetwork({ className = '' }: { className?: string }) {
	const [nodes, setNodes] = useState<
		Array<{
			x: number;
			y: number;
			id: number;
			baseX: number;
			baseY: number;
			radiusX: number;
			radiusY: number;
			speed: number;
			phase: number;
		}>
	>([]);

	// Links are picked once so the network stays stable while nodes drift.
	const [connectionsCache, setConnectionsCache] = useState<
		Array<{
			i: number;
			j: number;
			shouldConnect: boolean;
			opacity1: number;
			opacity2: number;
		}>
	>([]);

	useEffect(() => {
		const screenWidth = window.innerWidth;
		const screenHeight = window.innerHeight;
		const screenArea = screenWidth * screenHeight;

		// One node per 50,000 px² of screen, clamped to 15–30.
		const nodeCount = Math.min(Math.max(15, Math.floor(screenArea / 50000)), 30);

		// Shorter and fewer links on mobile to keep the network sparse.
		const maxDistance = screenWidth < 768 ? 150 : 250;
		const maxConnectionsPerNode = screenWidth < 768 ? 3 : 4;

		const newNodes = Array.from({ length: nodeCount }, (_, i) => {
			const baseX = Math.random() * screenWidth;
			const baseY = Math.random() * screenHeight;
			const phase = Math.random() * Math.PI * 2;
			const radiusX = 15 + Math.random() * 25;
			const radiusY = 15 + Math.random() * 25;

			return {
				id: i,
				baseX,
				baseY,
				x: baseX + Math.sin(phase) * radiusX,
				y: baseY + Math.cos(phase * 0.7) * radiusY,
				radiusX: 15 + Math.random() * 25,
				radiusY: 15 + Math.random() * 25,
				speed: 0.00008 + Math.random() * 0.0005,
				phase,
			};
		});
		setNodes(newNodes);

		const connections: Array<{
			i: number;
			j: number;
			shouldConnect: boolean;
			opacity1: number;
			opacity2: number;
		}> = [];

		for (let i = 0; i < newNodes.length; i++) {
			const candidates = [];
			for (let j = 0; j < newNodes.length; j++) {
				if (i !== j) {
					const distance = Math.sqrt(
						(newNodes[i].x - newNodes[j].x) ** 2 + (newNodes[i].y - newNodes[j].y) ** 2,
					);
					candidates.push({ j, distance });
				}
			}

			candidates.sort((a, b) => a.distance - b.distance);
			const selectedConnections = candidates.slice(0, maxConnectionsPerNode);

			selectedConnections.forEach(({ j, distance }) => {
				// i < j so each pair is considered once.
				if (i < j) {
					const shouldConnect = distance < maxDistance && Math.random() < 0.8;
					const opacity1 = 0.1 + Math.random() * 0.2;
					const opacity2 = 0.2 + Math.random() * 0.3;
					connections.push({ i, j, shouldConnect, opacity1, opacity2 });
				}
			});
		}

		setConnectionsCache(connections);
	}, []);

	// Nodes and links are only built on mount, so reload if the resize changes the node count.
	useEffect(() => {
		const handleResize = () => {
			const screenArea = window.innerWidth * window.innerHeight;
			const nodeCount = Math.min(Math.max(15, Math.floor(screenArea / 50000)), 30);
			if (nodeCount !== nodes.length) {
				window.location.reload();
			}
		};

		window.addEventListener('resize', handleResize);
		return () => window.removeEventListener('resize', handleResize);
	}, [nodes.length]);

	useEffect(() => {
		let animationFrame: number;

		const animateNodes = () => {
			const currentTime = Date.now();

			setNodes((prevNodes) =>
				prevNodes.map((node) => {
					// Overlapping sine waves give a slow, non-repeating drift.
					const time = currentTime * node.speed;
					const slowWave1 = Math.sin(time + node.phase) * 0.6;
					const slowWave2 = Math.sin(time * 0.7 + node.phase * 1.3) * 0.4;
					const slowWave3 = Math.cos(time * 0.5 + node.phase * 0.8) * 0.3;
					const slowWave4 = Math.cos(time * 1.1 + node.phase * 0.6) * 0.3;

					return {
						...node,
						x: node.baseX + (slowWave1 + slowWave2) * node.radiusX,
						y: node.baseY + (slowWave3 + slowWave4) * node.radiusY,
					};
				}),
			);

			animationFrame = requestAnimationFrame(animateNodes);
		};

		if (nodes.length > 0) {
			animationFrame = requestAnimationFrame(animateNodes);
		}

		return () => {
			if (animationFrame) {
				cancelAnimationFrame(animationFrame);
			}
		};
	}, [nodes.length]);

	const trail = useTrail(nodes.length, {
		from: { opacity: 0, scale: 0 },
		to: { opacity: 1, scale: 1 },
		config: { tension: 300, friction: 30 },
	});

	return (
		<div
			className={`fixed inset-0 pointer-events-none z-10 constellation-blur-target ${className}`}
			style={{ touchAction: 'none' }}
		>
			<svg className="w-full h-full" style={{ touchAction: 'none' }}>
				{connectionsCache.map(({ i, j, shouldConnect, opacity1, opacity2 }) => {
					const node = nodes[i];
					const otherNode = nodes[j];

					if (!node || !otherNode) return null;

					if (shouldConnect) {
						return (
							<g key={`${i}-${j}`}>
								{/* Wide faint line as glow under the main line. */}
								<motion.line
									x1={node.x}
									y1={node.y}
									x2={otherNode.x}
									y2={otherNode.y}
									stroke="rgba(99, 102, 241, 0.15)"
									strokeWidth="2"
									initial={{ pathLength: 0, opacity: 0 }}
									animate={{
										pathLength: 1,
										opacity: opacity1 * 0.6,
									}}
									transition={{ duration: 1.5, delay: i * 0.02 }}
								/>
								<motion.line
									x1={node.x}
									y1={node.y}
									x2={otherNode.x}
									y2={otherNode.y}
									stroke="rgba(99, 102, 241, 0.4)"
									strokeWidth="1.2"
									initial={{ pathLength: 0, opacity: 0 }}
									animate={{
										pathLength: 1,
										opacity: opacity2 * 0.7,
									}}
									transition={{ duration: 1.5, delay: i * 0.02 }}
								/>
							</g>
						);
					}
					return null;
				})}

				{trail.map((style, i) => (
					<g key={nodes[i]?.id}>
						<animated.circle
							cx={nodes[i]?.x}
							cy={nodes[i]?.y}
							r="4"
							fill="rgba(99, 102, 241, 0.1)"
							style={style}
						/>
						<animated.circle
							cx={nodes[i]?.x}
							cy={nodes[i]?.y}
							r="2.5"
							fill="rgba(99, 102, 241, 0.5)"
							style={style}
						/>
						<animated.circle
							cx={nodes[i]?.x}
							cy={nodes[i]?.y}
							r="1"
							fill="rgba(147, 197, 253, 0.6)"
							style={style}
						/>
					</g>
				))}
			</svg>
		</div>
	);
}

export function LiquidBlob({
	size = 200,
	color = 'rgba(59, 130, 246, 0.1)',
	className = '',
}: {
	size?: number;
	color?: string;
	className?: string;
}) {
	const blobAnimation = useSpring({
		from: {
			borderRadius: '30% 70% 70% 30% / 30% 30% 70% 70%',
			transform: 'rotate(0deg) scale(1)',
		},
		to: async (next) => {
			while (true) {
				await next({
					borderRadius: '70% 30% 30% 70% / 70% 70% 30% 30%',
					transform: 'rotate(60deg) scale(1.1)',
				});
				await next({
					borderRadius: '50% 50% 50% 50% / 60% 40% 60% 40%',
					transform: 'rotate(120deg) scale(0.9)',
				});
				await next({
					borderRadius: '40% 60% 60% 40% / 40% 60% 40% 60%',
					transform: 'rotate(180deg) scale(1.05)',
				});
				await next({
					borderRadius: '60% 40% 40% 60% / 50% 50% 50% 50%',
					transform: 'rotate(240deg) scale(0.95)',
				});
				await next({
					borderRadius: '30% 70% 70% 30% / 30% 30% 70% 70%',
					transform: 'rotate(360deg) scale(1)',
				});
			}
		},
		config: { duration: 30000 },
	});

	return (
		<animated.div
			className={`absolute ${className}`}
			style={{
				width: size,
				height: size,
				background: color,
				...blobAnimation,
			}}
		/>
	);
}
