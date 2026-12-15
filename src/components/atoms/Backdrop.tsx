'use client';

import { useEffect, useRef } from 'react';

// Particles and constellation on one canvas with one rAF loop (port of the Rust
// `backdrop.rs`).

const PARTICLES = 50;
const MOUSE_RADIUS = 200;
const INTRO_MS = 1500;
const PARTICLE = 'rgb(129, 140, 248)';
const INDIGO = 'rgb(99, 102, 241)';
const CORE = 'rgb(147, 197, 253)';
// Beyond 2x the gain isn't visible but the pixel count keeps growing.
const MAX_DPR = 2;
const TAU = Math.PI * 2;

type Point = [number, number];
type Particle = { x: number; y: number; size: number; opacity: number };
type Node = { base: Point; radius: Point; speed: number; phase: number; pos: Point };
type Link = { i: number; j: number; glow: number; line: number };
type Scene = { size: Point; particles: Particle[]; nodes: Node[]; links: Link[]; mouse: Point; start: number | null };

const randIn = (min: number, span: number) => min + Math.random() * span;
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Moves the node around its base point along four slow overlapping waves.
function updateNode(n: Node, t: number) {
	const time = t * n.speed;
	const p = n.phase;
	const dx = Math.sin(time + p) * 0.6 + Math.sin(time * 0.7 + p * 1.3) * 0.4;
	const dy = Math.cos(time * 0.5 + p * 0.8) * 0.3 + Math.cos(time * 1.1 + p * 0.6) * 0.3;
	n.pos = [n.base[0] + dx * n.radius[0], n.base[1] + dy * n.radius[1]];
}

function createScene(w: number, h: number): Scene {
	const particles = Array.from({ length: PARTICLES }, () => ({
		x: Math.random() * w,
		y: Math.random() * h,
		size: randIn(1, 4),
		opacity: randIn(0.1, 0.5),
	}));
	const count = Math.min(Math.max(Math.floor((w * h) / 50_000), 15), 30);
	const nodes: Node[] = Array.from({ length: count }, () => ({
		base: [Math.random() * w, Math.random() * h],
		radius: [randIn(15, 25), randIn(15, 25)],
		speed: randIn(0.000_08, 0.0005),
		phase: Math.random() * TAU,
		pos: [0, 0],
	}));
	for (const n of nodes) updateNode(n, 0);

	// Each node links to its nearest neighbors (3 on mobile, 4 on desktop) within the max
	// distance, each with 80% probability.
	const [maxDist, maxLinks] = w < 768 ? [150, 3] : [250, 4];
	const links: Link[] = [];
	for (let i = 0; i < count; i++) {
		const near = nodes
			.map((n, j) => [j, dist(nodes[i].pos, n.pos)] as const)
			.filter(([j]) => j !== i)
			.sort((a, b) => a[1] - b[1])
			.slice(0, maxLinks);
		for (const [j, d] of near) {
			if (i < j && d < maxDist && Math.random() < 0.8) {
				links.push({ i, j, glow: randIn(0.1, 0.2), line: randIn(0.2, 0.3) });
			}
		}
	}
	return { size: [w, h], particles, nodes, links, mouse: [-1e4, -1e4], start: null };
}

function circle(ctx: CanvasRenderingContext2D, [x, y]: Point, r: number, color: string, alpha: number) {
	ctx.globalAlpha = alpha;
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.arc(x, y, Math.max(r, 0), 0, TAU);
	ctx.fill();
}

function line(ctx: CanvasRenderingContext2D, a: Point, b: Point, width: number, color: string, alpha: number) {
	ctx.globalAlpha = alpha;
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.beginPath();
	ctx.moveTo(a[0], a[1]);
	ctx.lineTo(b[0], b[1]);
	ctx.stroke();
}

function draw(s: Scene, ctx: CanvasRenderingContext2D, now: number) {
	s.start ??= now;
	const elapsed = now - s.start;
	const intro = Math.min(elapsed / INTRO_MS, 1);
	ctx.clearRect(0, 0, s.size[0], s.size[1]);

	// Particles get bigger and brighter near the mouse.
	for (const p of s.particles) {
		const influence = Math.max(1 - dist([p.x, p.y], s.mouse) / MOUSE_RADIUS, 0);
		const alpha = intro * p.opacity * 0.3 * (1 + influence * 0.3) * 0.2;
		circle(ctx, [p.x, p.y], p.size * 1.5 * intro * (1 + influence * 0.2), PARTICLE, alpha);
	}

	// Constellation lines draw in progressively during the intro.
	for (const n of s.nodes) updateNode(n, now);
	for (const l of s.links) {
		const progress = Math.min(Math.max((elapsed - l.i * 20) / INTRO_MS, 0), 1);
		if (progress === 0) continue;
		const a = s.nodes[l.i].pos;
		const b = s.nodes[l.j].pos;
		const end: Point = [a[0] + (b[0] - a[0]) * progress, a[1] + (b[1] - a[1]) * progress];
		line(ctx, a, end, 2, INDIGO, 0.15 * l.glow * 0.6 * progress);
		line(ctx, a, end, 1.2, INDIGO, 0.4 * l.line * 0.7 * progress);
	}
	for (const n of s.nodes) {
		circle(ctx, n.pos, 4 * intro, INDIGO, 0.1 * intro);
		circle(ctx, n.pos, 2.5 * intro, INDIGO, 0.5 * intro);
		circle(ctx, n.pos, intro, CORE, 0.6 * intro);
	}
}

// Sizes the canvas to the viewport (sharp on HiDPI) and returns its CSS size.
function fitCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): Point {
	const dpr = Math.min(window.devicePixelRatio, MAX_DPR);
	const w = window.innerWidth;
	const h = window.innerHeight;
	canvas.width = w * dpr;
	canvas.height = h * dpr;
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	return [w, h];
}

export function Backdrop() {
	const ref = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = ref.current;
		const ctx = canvas?.getContext('2d');
		if (!canvas || !ctx) return;
		const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let scene = createScene(...fitCanvas(canvas, ctx));
		const still = () => {
			draw(scene, ctx, 0);
			draw(scene, ctx, INTRO_MS * 2);
		};

		const onResize = () => {
			// On mobile the address bar changes the height while scrolling: keep the
			// constellation unless the width changed (rotation, window resize).
			const [w, h] = fitCanvas(canvas, ctx);
			if (Math.abs(w - scene.size[0]) > 1) scene = createScene(w, h);
			else scene.size = [w, h];
			if (reduced) still();
		};
		const onMove = (e: MouseEvent) => {
			scene.mouse = [e.clientX, e.clientY];
		};
		addEventListener('resize', onResize);

		let raf = 0;
		if (reduced) {
			still();
		} else {
			addEventListener('mousemove', onMove, { passive: true });
			const frame = (now: number) => {
				draw(scene, ctx, now);
				raf = requestAnimationFrame(frame);
			};
			raf = requestAnimationFrame(frame);
		}
		return () => {
			cancelAnimationFrame(raf);
			removeEventListener('resize', onResize);
			removeEventListener('mousemove', onMove);
		};
	}, []);

	return (
		// biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas isn't focusable; this one is decorative
		<canvas ref={ref} className="pointer-events-none fixed inset-0 z-10 w-full h-full" aria-hidden="true" />
	);
}
