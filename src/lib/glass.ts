/**
 * Cristal estilo iOS, igual que en la versión Rust (src/glass y motion::light_follow).
 *
 * Solo en escritorio con ratón. Un único contexto WebGL2 fuera de pantalla
 * (`OffscreenCanvas`) dibuja el bisel curvado y el brillo de cada card y se lo pasa sin
 * copiar (`transferToImageBitmap`) al `<canvas class="glass-canvas">` de esa card
 * (componente GlassLight): va dentro de la card, así que se desplaza con ella en el
 * scroll. Sin WebGL2/OffscreenCanvas queda la luz CSS (capas desplazadas con transform).
 * Se dibuja como mucho una vez por fotograma, solo en las cards visibles al alcance de
 * la luz, y solo cuando algo cambia (ratón, scroll, cards nuevas y sus animaciones).
 */

const VERT = `
attribute vec2 aPosition;
void main () { gl_Position = vec4(aPosition, 0.0, 1.0); }
`;

// Mismo shader que src/glass/glass.frag de la versión Rust.
const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uDpr;
uniform vec2 uMouse;
uniform float uN;
uniform vec4 uRect;
uniform float uRad;
uniform float uAlpha;
const float W = 12.0;

float sdf(vec2 lp, vec2 b, float r) {
    vec2 q = abs(lp) - b + r;
    if (q.x > 0.0 && q.y > 0.0) {
        float c = uN == 2.0 ? length(q) : pow(pow(q.x, uN) + pow(q.y, uN), 1.0 / uN);
        return c - r;
    }
    return max(q.x, q.y) - r;
}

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
    float dm = sdf(uMouse - (uRect.xy + b), b, r);
    float k = smoothstep(-48.0, 48.0, dm);
    float along = dot(g, toMouse / max(dist, 1e-4));
    float facing = mix(max(-along, 0.0), max(along, 0.0), k);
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

/** Ancho del bisel en px (igual que `W` en el shader). */
const BEVEL_PX = 12;
const MAX_DPR = 2;
/** Radio del foco de luz en px: más allá la card se ve igual esté donde esté el ratón. */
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
			['uRes', 'uDpr', 'uMouse', 'uN', 'uRect', 'uRad', 'uAlpha'].map((n) => [
				n,
				gl.getUniformLocation(program, n),
			]),
		);
		// Esquina continua de iOS donde se pinta (`corner-shape`, solo con ratón), si no redonda.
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
		// Quad a pantalla completa.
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

	/** Dibuja en `target` el bisel de una card de `w`×`h` px CSS con la luz en (mx, my). */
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
		// biome-ignore lint/correctness/useHookAtTopLevel: WebGL, no es un hook de React
		gl.useProgram(this.program);
		gl.uniform2f(loc.uRes, dw, dh);
		gl.uniform1f(loc.uDpr, dpr);
		gl.uniform2f(loc.uMouse, mx, my);
		gl.uniform1f(loc.uN, this.corner);
		gl.uniform4f(loc.uRect, 0, 0, w, h);
		gl.uniform1f(loc.uRad, radius);
		gl.uniform1f(loc.uAlpha, alpha);
		// Solo las cuatro tiras del borde (más la curva de las esquinas), sin solaparse.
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
			// Mismo redondeo en todos los límites: las tiras vecinas comparten borde exacto.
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

	/** Deja vacío el lienzo de una card (fuera del alcance de la luz). */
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

function radiusPx(el: Element): number {
	return Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
}

/** Opacidad visible de una card: la suya por la de su contenedor animado más cercano. */
function shown(el: HTMLElement): number {
	const own = Number.parseFloat(getComputedStyle(el).opacity) || 0;
	const parent = el.parentElement;
	const p = parent ? Number.parseFloat(getComputedStyle(parent).opacity) : 1;
	return own * (Number.isNaN(p) ? 1 : p);
}

/**
 * Activa la luz del cristal que sigue al ratón. Devuelve la función que la desactiva.
 * En táctil o con movimiento reducido no hace nada (quedan el canto y reflejo fijos).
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
	let until = 0; // hasta cuándo seguir recolocando (animaciones en curso)
	let frame = 0;

	/** Bisel WebGL de una card en su lienzo (o lo vacía si la luz no llega). */
	const placeGl = (gl: GlassGl, card: HTMLElement, r: DOMRect, x: number, y: number, near: boolean) => {
		const canvas = card.querySelector<HTMLCanvasElement>(':scope > canvas.glass-canvas');
		if (!canvas) return;
		if (near) {
			// Tamaño sin transformaciones (zoom del hover) y ratón en ese espacio.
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
	/** Respaldo sin WebGL: desplaza las capas CSS de luz de la card. */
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
	// Una actualización como mucho por fotograma (requestAnimationFrame: los temporizadores
	// se ralentizan dentro de iframes).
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
		pump(300); // zoom del hover con el ratón ya quieto
	};
	const onScroll = () => pump(700); // aparición al entrar en pantalla
	addEventListener('pointermove', onMove, { passive: true });
	addEventListener('scroll', onScroll, { passive: true });
	// Cards nuevas (filtro de skills, cambio de idioma): su luz parte del ratón.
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
