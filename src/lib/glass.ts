/**
 * iOS-style glass light; port of the Rust version's src/glass and motion::light_follow.
 *
 * Desktop with a mouse only. One offscreen WebGL2 context (`OffscreenCanvas`) draws each
 * card's curved bevel and glare and hands it over without copying (`transferToImageBitmap`)
 * to that card's `<canvas class="glass-canvas">` (GlassLight). The canvas lives inside the
 * card, so it scrolls with it. Without WebGL2/OffscreenCanvas the CSS light layers are moved
 * with transform instead. Draws at most once per frame, only for visible cards within the
 * light's reach, and only when something changes (mouse, scroll, new cards animating in).
 */

const VERT = `
attribute vec2 aPosition;
void main () { gl_Position = vec4(aPosition, 0.0, 1.0); }
`;

// Same shader as src/glass/glass.frag in the Rust version.
const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uDpr;
uniform vec2 uMouse;
uniform float uN;
uniform vec4 uRect;
uniform float uRad;
uniform float uAlpha;
// Per card, from the mouse (lightInputs): k is 1 well outside the contour and 0 well
// inside; the two light points are the mouse pushed off the edge, outward and inward.
uniform float uK;
uniform vec2 uLightOut;
uniform vec2 uLightIn;
const float W = 12.0;

void main() {
    vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
    vec2 b = uRect.zw * 0.5;
    vec2 lp = p - (uRect.xy + b);
    float r = min(uRad, min(b.x, b.y));
    vec2 q = abs(lp) - b + r;
    vec2 sgn = sign(lp);
    float d;
    vec2 g;
    if (q.x > 0.0 && q.y > 0.0) {
        if (uN == 2.0) { d = length(q) - r; g = normalize(q); }
        else { d = pow(pow(q.x, uN) + pow(q.y, uN), 1.0 / uN) - r; g = normalize(pow(q, vec2(uN - 1.0))); }
        g *= sgn;
    } else {
        d = max(q.x, q.y) - r;
        g = q.x > q.y ? vec2(sgn.x, 0.0) : vec2(0.0, sgn.y);
    }
    if (d > 1.0 || d < -W) discard;
    float t = max(-d, 0.0);
    float s = clamp(1.0 - t / W, 0.0, 1.0);
    vec2 toMouse = uMouse - p;
    float dist = length(toMouse);
    float att = 1.0 / (1.0 + (dist / 380.0) * (dist / 380.0));
    float k = uK;
    vec2 toOut = uLightOut - p;
    vec2 toIn = uLightIn - p;
    float alongOut = dot(g, toOut / max(length(toOut), 1e-4));
    float alongIn = dot(g, toIn / max(length(toIn), 1e-4));
    // Blend of the outside and inside lighting, renormalized so it doesn't halve where the
    // mouse crosses the edge (k = 0.5).
    float facing = max(max(-alongIn, 0.0) * (1.0 - k), max(alongOut, 0.0) * k) / max(k, 1.0 - k);
    float edge = smoothstep(1.6, 0.0, t) * (0.12 + 0.5 * facing) * att * (0.35 + 0.65 * k);
    float off = t - mix(0.55, 0.18, k) * W;
    float band = exp(-(off * off) / 8.0) * smoothstep(W, W - 3.0, t);
    float spec = band * (0.1 + 0.9 * facing) * 0.42 * att;
    float shade = (1.0 - facing) * s * s * 0.07 * (0.4 + 0.6 * att);
    float vis = uAlpha * clamp(0.5 - d, 0.0, 1.0);
    float light = (edge + spec) * vis;
    gl_FragColor = vec4(vec3(0.92, 0.95, 1.0) * light, clamp(light + shade * vis, 0.0, 1.0));
}
`;

/** Bevel width in px; must match `W` in the shader. */
const BEVEL_PX = 12;
const MAX_DPR = 2;
/** Light radius in px; beyond it a card looks the same wherever the mouse is. */
const LIGHT_REACH_PX = 40 * 16;

class GlassGl {
	private readonly canvas: OffscreenCanvas;
	private readonly gl: WebGL2RenderingContext;
	private readonly program: WebGLProgram;
	private readonly loc: Record<string, WebGLUniformLocation | null>;
	private readonly corner: number;

	private constructor(canvas: OffscreenCanvas, gl: WebGL2RenderingContext, program: WebGLProgram) {
		this.canvas = canvas;
		this.gl = gl;
		this.program = program;
		this.loc = Object.fromEntries(
			['uRes', 'uDpr', 'uMouse', 'uN', 'uRect', 'uRad', 'uAlpha', 'uK', 'uLightOut', 'uLightIn'].map((n) => [
				n,
				gl.getUniformLocation(program, n),
			]),
		);
		// Match the CSS corner: iOS continuous corner where `corner-shape` applies (mouse only), else round.
		const continuous = CSS.supports('corner-shape', 'superellipse(1.82)') && matchMedia('(pointer: fine)').matches;
		this.corner = continuous ? 3.53 : 2;
	}

	static create(): GlassGl | null {
		if (typeof OffscreenCanvas === 'undefined') return null;
		const canvas = new OffscreenCanvas(1, 1);
		const gl = canvas.getContext('webgl2', { alpha: true, depth: false, antialias: false });
		if (!gl) return null;
		const compile = (type: number, src: string) => {
			const sh = gl.createShader(type);
			if (!sh) return null;
			gl.shaderSource(sh, src);
			gl.compileShader(sh);
			return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
		};
		const vs = compile(gl.VERTEX_SHADER, VERT);
		const fs = compile(gl.FRAGMENT_SHADER, FRAG);
		const program = gl.createProgram();
		if (!vs || !fs || !program) return null;
		gl.attachShader(program, vs);
		gl.attachShader(program, fs);
		gl.bindAttribLocation(program, 0, 'aPosition');
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
		// Full-screen quad.
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
		gl.enableVertexAttribArray(0);
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		return new GlassGl(canvas, gl, program);
	}

	/** Draws the bevel of a `w`×`h` CSS px card into `target`, lit from (mx, my). */
	draw(target: HTMLCanvasElement, w: number, h: number, mx: number, my: number, radius: number, alpha: number) {
		const dpr = Math.min(devicePixelRatio, MAX_DPR);
		const dw = Math.round(w * dpr);
		const dh = Math.round(h * dpr);
		if (!dw || !dh) return;
		if (this.canvas.width !== dw || this.canvas.height !== dh) {
			this.canvas.width = dw;
			this.canvas.height = dh;
		}
		const { gl } = this;
		const loc = this.loc;
		gl.viewport(0, 0, dw, dh);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		// biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
		gl.useProgram(this.program);
		gl.uniform2f(loc.uRes, dw, dh);
		gl.uniform1f(loc.uDpr, dpr);
		gl.uniform2f(loc.uMouse, mx, my);
		gl.uniform1f(loc.uN, this.corner);
		gl.uniform4f(loc.uRect, 0, 0, w, h);
		gl.uniform1f(loc.uRad, radius);
		gl.uniform1f(loc.uAlpha, alpha);
		const light = lightInputs(this.corner, w, h, mx, my, radius);
		gl.uniform1f(loc.uK, light.k);
		gl.uniform2f(loc.uLightOut, light.out[0], light.out[1]);
		gl.uniform2f(loc.uLightIn, light.inward[0], light.inward[1]);
		// Only draw the four non-overlapping edge strips (plus the corner curves).
		gl.enable(gl.SCISSOR_TEST);
		const band = BEVEL_PX + 2 + 0.3 * radius;
		const bh = Math.min(band, h / 2);
		const bw = Math.min(band, w / 2);
		const strips: [number, number, number, number][] = [
			[0, 0, w, bh],
			[0, h - bh, w, bh],
			[0, bh, bw, h - 2 * bh],
			[w - bw, bh, bw, h - 2 * bh],
		];
		for (const [sx, sy, sw, sh] of strips) {
			// Round every bound the same way so neighboring strips share an exact edge.
			const x0 = Math.round(sx * dpr);
			const x1 = Math.round((sx + sw) * dpr);
			const y0 = Math.round(sy * dpr);
			const y1 = Math.round((sy + sh) * dpr);
			if (x1 <= x0 || y1 <= y0) continue;
			gl.scissor(x0, dh - y1, x1 - x0, y1 - y0);
			gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
		}
		gl.disable(gl.SCISSOR_TEST);
		this.transfer(target, dw, dh);
	}

	/** Clears a card's canvas once it is out of the light's reach. */
	clear(target: HTMLCanvasElement) {
		this.canvas.width = 1;
		this.canvas.height = 1;
		this.gl.clearColor(0, 0, 0, 0);
		this.gl.clear(this.gl.COLOR_BUFFER_BIT);
		this.transfer(target, target.width, target.height);
	}

	private transfer(target: HTMLCanvasElement, dw: number, dh: number) {
		if (target.width !== dw || target.height !== dh) {
			target.width = dw;
			target.height = dh;
		}
		target.getContext('bitmaprenderer')?.transferFromImageBitmap(this.canvas.transferToImageBitmap());
	}
}

// Width of the zone around the edge where the light blends between outside and inside.
const BLEND_PX = 48;
// Near the edge the mouse sits in the bevel's plane, so light from it would graze the edge
// and leave a tiny spot: there it comes from a point pushed this far off the edge. Inward
// it's capped at a quarter of the card's short side, or it would light a spot on the
// opposite edge.
const SPREAD_PX = 90;

const smoothstep = (e0: number, e1: number, x: number) => {
	const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
	return t * t * (3 - 2 * t);
};

// Signed distance from (x, y), relative to the card's center, to a contour of half-size
// (bx, by) with corners of radius r and superellipse exponent n; negative inside. Same as
// the shader's.
function contourDistance(n: number, bx: number, by: number, r: number, x: number, y: number): number {
	const qx = Math.abs(x) - bx + r;
	const qy = Math.abs(y) - by + r;
	if (qx > 0 && qy > 0) return (n === 2 ? Math.hypot(qx, qy) : (qx ** n + qy ** n) ** (1 / n)) - r;
	return Math.max(qx, qy) - r;
}

// Per-card lighting inputs that depend only on the mouse, computed once per draw instead of
// per pixel in the shader.
function lightInputs(n: number, w: number, h: number, mx: number, my: number, radius: number) {
	const [bx, by] = [w / 2, h / 2];
	const r = Math.min(radius, bx, by);
	const [x, y] = [mx - bx, my - by];
	const d = (px: number, py: number) => contourDistance(n, bx, by, r, px, py);
	const dm = d(x, y);
	const gx = d(x + 1, y) - d(x - 1, y);
	const gy = d(x, y + 1) - d(x, y - 1);
	const len = Math.max(Math.hypot(gx, gy), 1e-6);
	const near = 1 - smoothstep(0, BLEND_PX, Math.abs(dm));
	const pushOut = SPREAD_PX * near;
	const pushIn = Math.min(SPREAD_PX, 0.25 * Math.min(w, h)) * near;
	return {
		k: smoothstep(-BLEND_PX, BLEND_PX, dm),
		out: [mx + (gx / len) * pushOut, my + (gy / len) * pushOut],
		inward: [mx - (gx / len) * pushIn, my - (gy / len) * pushIn],
	};
}

function radiusPx(el: Element): number {
	return Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
}

/** Returns a card's visible opacity: its own times its nearest (animated) parent's. */
function shown(el: HTMLElement): number {
	const own = Number.parseFloat(getComputedStyle(el).opacity) || 0;
	const parent = el.parentElement;
	const p = parent ? Number.parseFloat(getComputedStyle(parent).opacity) : 1;
	return own * (Number.isNaN(p) ? 1 : p);
}

/**
 * Starts the mouse-following glass light and returns a function that stops it.
 * Does nothing on touch or with reduced motion; the static CSS edge and sheen remain.
 */
export function lightFollow(): () => void {
	if (!matchMedia('(pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) {
		return () => {};
	}
	const html = document.documentElement;
	html.classList.add('mouse-light');
	const glass = GlassGl.create();
	if (glass) html.classList.add('glass-gl');

	let mouse: [number, number] | null = null;
	let queued = false;
	let until = 0; // keep re-placing until then, while animations run
	let frame = 0;

	const placeGl = (gl: GlassGl, card: HTMLElement, r: DOMRect, x: number, y: number, near: boolean) => {
		const canvas = card.querySelector<HTMLCanvasElement>(':scope > canvas.glass-canvas');
		if (!canvas) return;
		if (near) {
			// Untransformed size (ignores the hover zoom), with the mouse mapped into that space.
			const w = card.offsetWidth;
			const h = card.offsetHeight;
			gl.draw(
				canvas,
				w,
				h,
				(x - r.left) * (w / r.width),
				(y - r.top) * (h / r.height),
				radiusPx(card),
				shown(card),
			);
			canvas.dataset.lit = '';
		} else if ('lit' in canvas.dataset) {
			gl.clear(canvas);
			delete canvas.dataset.lit;
		}
	};
	// Fallback without WebGL: move the card's CSS light layers.
	const placeCss = (card: HTMLElement, r: DOMRect, x: number, y: number, near: boolean) => {
		const [lx, ly] = near ? [x - r.left, y - r.top] : [-9999, -9999];
		const transform = `translate(${lx.toFixed(0)}px, ${ly.toFixed(0)}px) translate(-2.5rem, -2.5rem) scale(16)`;
		for (const layer of card.querySelectorAll<HTMLElement>(':scope > span > i')) {
			if (layer.style.transform !== transform) layer.style.transform = transform;
		}
	};
	const place = () => {
		if (!mouse) return;
		const [x, y] = mouse;
		for (const card of document.querySelectorAll<HTMLElement>('.glass')) {
			const r = card.getBoundingClientRect();
			if (r.bottom < 0 || r.top > innerHeight || r.width === 0) continue;
			const dx = Math.max(r.left - x, x - r.right, 0);
			const dy = Math.max(r.top - y, y - r.bottom, 0);
			const near = Math.hypot(dx, dy) < LIGHT_REACH_PX;
			if (glass) placeGl(glass, card, r, x, y, near);
			else placeCss(card, r, x, y, near);
		}
	};

	const tick = () => {
		queued = false;
		place();
		if (performance.now() < until) schedule();
	};
	// At most one update per frame; requestAnimationFrame because timers are throttled in iframes.
	const schedule = () => {
		if (queued) return;
		queued = true;
		frame = requestAnimationFrame(tick);
	};
	const pump = (ms: number) => {
		until = Math.max(until, performance.now() + ms);
		schedule();
	};

	const onMove = (e: PointerEvent) => {
		mouse = [e.clientX, e.clientY];
		pump(300); // hover zoom keeps animating after the mouse stops
	};
	const onScroll = () => pump(700); // cards fade in as they enter the viewport
	addEventListener('pointermove', onMove, { passive: true });
	addEventListener('scroll', onScroll, { passive: true });
	// New cards (skills filter, locale change) need light placed as they animate in.
	const observer = new MutationObserver((records) => {
		const added = records.some((r) =>
			[...r.addedNodes].some((n) => n instanceof Element && (n.matches('.glass') || n.querySelector('.glass'))),
		);
		if (added) pump(800);
	});
	observer.observe(document.body, { childList: true, subtree: true });

	return () => {
		removeEventListener('pointermove', onMove);
		removeEventListener('scroll', onScroll);
		observer.disconnect();
		cancelAnimationFrame(frame);
		html.classList.remove('mouse-light', 'glass-gl');
	};
}
