'use client';
import { useEffect, useRef, useState } from 'react';

/** After this long without input the ink is invisible, so the loop stops (0 % GPU). */
const IDLE_MS = 2000;
// Controls whose tap must respond before the ink.
const CONTROLS = 'a, button, input, textarea, select, label, [role=tab], [role=button]';
/** Held finger: random push per frame and the fraction of a stroke's color it emits. */
const HOLD_FORCE = 45;
const HOLD_COLOR = 0.25;

function FluidSimulation({
	SIM_RESOLUTION = 128,
	DYE_RESOLUTION = 1440,
	CAPTURE_RESOLUTION = 512,
	DENSITY_DISSIPATION = 3.5,
	VELOCITY_DISSIPATION = 2,
	PRESSURE = 0.1,
	PRESSURE_ITERATIONS = 20,
	CURL = 3,
	SPLAT_RADIUS = 0.2,
	SPLAT_FORCE = 6000,
	SHADING = true,
	COLOR_UPDATE_SPEED = 10,
	BACK_COLOR = { r: 0.5, g: 0, b: 0 },
	TRANSPARENT = true,
}) {
	const canvasRef = useRef(null);
	// Bumped to rebuild everything after a lost WebGL context is restored (mobile app switch).
	const [epoch, setEpoch] = useState(0);
	// No WebGL until the first move or touch, so page load doesn't pay for shader compilation.
	// The first touch is stored so it splats too.
	const [active, setActive] = useState(false);
	const firstTouch = useRef<{ x: number; y: number; lifted: boolean } | null>(null);

	useEffect(() => {
		if (active) return;
		const ac = new AbortController();
		const opts = { signal: ac.signal, passive: true, once: true };
		const go = () => setActive(true);
		addEventListener('pointermove', go, opts);
		addEventListener('pointerdown', go, opts);
		addEventListener(
			'touchstart',
			(e) => {
				const t = e.touches[0];
				if (t) firstTouch.current = { x: t.clientX, y: t.clientY, lifted: false };
				setActive(true);
			},
			opts,
		);
		// If the finger lifts before the ink starts, it must not stay "held".
		addEventListener(
			'touchend',
			() => {
				if (firstTouch.current) firstTouch.current.lifted = true;
			},
			{ signal: ac.signal, passive: true },
		);
		return () => ac.abort();
	}, [active]);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas || !active) return;
		// One controller removes every listener from this run on cleanup.
		const ac = new AbortController();
		const signal = ac.signal;
		let disposed = false;
		// Touch screens get lower dye resolution and DPR 1.
		const touchScreen = matchMedia('(pointer: coarse)').matches;

		interface Pointer {
			id: number;
			texcoordX: number;
			texcoordY: number;
			prevTexcoordX: number;
			prevTexcoordY: number;
			deltaX: number;
			deltaY: number;
			down: boolean;
			held: boolean;
			moved: boolean;
			color: number[];
		}

		function PointerPrototype(this: Pointer) {
			this.id = -1;
			this.texcoordX = 0;
			this.texcoordY = 0;
			this.prevTexcoordX = 0;
			this.prevTexcoordY = 0;
			this.deltaX = 0;
			this.deltaY = 0;
			this.down = false;
			this.held = false;
			this.moved = false;
			this.color = [0, 0, 0];
		}

		const config = {
			SIM_RESOLUTION,
			DYE_RESOLUTION,
			CAPTURE_RESOLUTION,
			DENSITY_DISSIPATION,
			VELOCITY_DISSIPATION,
			PRESSURE,
			PRESSURE_ITERATIONS,
			CURL,
			SPLAT_RADIUS,
			SPLAT_FORCE,
			SHADING,
			COLOR_UPDATE_SPEED,
			PAUSED: false,
			BACK_COLOR,
			TRANSPARENT,
		};

		if (touchScreen) config.DYE_RESOLUTION = Math.min(config.DYE_RESOLUTION, 512);

		const pointers = [new (PointerPrototype as any)()];

		const { gl, ext } = getWebGLContext(canvas);
		if (!gl || !ext.supportLinearFiltering) {
			config.DYE_RESOLUTION = 256;
			config.SHADING = false;
		}

		if (!gl) {
			return;
		}

		function getWebGLContext(canvas: HTMLCanvasElement) {
			const params = {
				alpha: true,
				depth: false,
				stencil: false,
				antialias: false,
				preserveDrawingBuffer: false,
			};
			let gl: WebGL2RenderingContext | WebGLRenderingContext | null = canvas.getContext(
				'webgl2',
				params,
			) as WebGL2RenderingContext | null;
			const isWebGL2 = !!gl;
			if (!isWebGL2)
				gl = (canvas.getContext('webgl', params) ||
					canvas.getContext('experimental-webgl', params)) as WebGLRenderingContext | null;

			if (!gl) {
				return { gl: null, ext: { supportLinearFiltering: false } };
			}

			let halfFloat: any = null;
			let supportLinearFiltering: any = null;
			if (isWebGL2) {
				gl.getExtension('EXT_color_buffer_float');
				supportLinearFiltering = gl.getExtension('OES_texture_float_linear');
			} else {
				halfFloat = gl.getExtension('OES_texture_half_float');
				supportLinearFiltering = gl.getExtension('OES_texture_half_float_linear');
			}
			gl.clearColor(0.0, 0.0, 0.0, 1.0);

			const halfFloatTexType = isWebGL2 ? (gl as WebGL2RenderingContext).HALF_FLOAT : halfFloat?.HALF_FLOAT_OES;
			let formatRGBA: any = null;
			let formatRG: any = null;
			let formatR: any = null;

			if (isWebGL2) {
				const gl2 = gl as WebGL2RenderingContext;
				formatRGBA = getSupportedFormat(gl2, gl2.RGBA16F, gl2.RGBA, halfFloatTexType || gl2.FLOAT);
				formatRG = getSupportedFormat(gl2, gl2.RG16F, gl2.RG, halfFloatTexType || gl2.FLOAT);
				formatR = getSupportedFormat(gl2, gl2.R16F, gl2.RED, halfFloatTexType || gl2.FLOAT);
			} else {
				const gl1 = gl as WebGLRenderingContext;
				formatRGBA = getSupportedFormat(gl1, gl1.RGBA, gl1.RGBA, halfFloatTexType || gl1.FLOAT);
				formatRG = getSupportedFormat(gl1, gl1.RGBA, gl1.RGBA, halfFloatTexType || gl1.FLOAT);
				formatR = getSupportedFormat(gl1, gl1.RGBA, gl1.RGBA, halfFloatTexType || gl1.FLOAT);
			}

			return {
				gl,
				ext: {
					formatRGBA,
					formatRG,
					formatR,
					halfFloatTexType,
					supportLinearFiltering,
				},
			};
		}

		function getSupportedFormat(
			gl: WebGL2RenderingContext | WebGLRenderingContext,
			internalFormat: number,
			format: number,
			type: number,
		) {
			if (!supportRenderTextureFormat(gl, internalFormat, format, type)) {
				const gl2 = gl as WebGL2RenderingContext;
				switch (internalFormat) {
					case gl2.R16F:
						return getSupportedFormat(gl, gl2.RG16F, gl2.RG, type);
					case gl2.RG16F:
						return getSupportedFormat(gl, gl2.RGBA16F, gl2.RGBA, type);
					default:
						return null;
				}
			}
			return { internalFormat, format };
		}

		function supportRenderTextureFormat(
			gl: WebGL2RenderingContext | WebGLRenderingContext,
			internalFormat: number,
			format: number,
			type: number,
		) {
			const texture = gl.createTexture();
			gl.bindTexture(gl.TEXTURE_2D, texture);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);
			const fbo = gl.createFramebuffer();
			gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
			gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
			const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
			return status === gl.FRAMEBUFFER_COMPLETE;
		}

		class Material {
			vertexShader: any;
			fragmentShaderSource: string;
			programs: any[];
			activeProgram: any;
			uniforms: any[];

			constructor(vertexShader: any, fragmentShaderSource: string) {
				this.vertexShader = vertexShader;
				this.fragmentShaderSource = fragmentShaderSource;
				this.programs = [];
				this.activeProgram = null;
				this.uniforms = [];
			}
			setKeywords(keywords: string[]) {
				if (!gl) return;
				let hash = 0;
				for (let i = 0; i < keywords.length; i++) hash += hashCode(keywords[i]);
				let program = this.programs[hash];
				if (program == null) {
					const fragmentShader = compileShader(gl.FRAGMENT_SHADER, this.fragmentShaderSource, keywords);
					program = createProgram(this.vertexShader, fragmentShader);
					this.programs[hash] = program;
				}
				if (program === this.activeProgram) return;
				this.uniforms = getUniforms(program);
				this.activeProgram = program;
			}
			bind() {
				gl?.useProgram(this.activeProgram);
			}
		}

		class Program {
			uniforms: any;
			program: any;

			constructor(vertexShader: any, fragmentShader: any) {
				this.uniforms = {};
				this.program = createProgram(vertexShader, fragmentShader);
				this.uniforms = getUniforms(this.program);
			}
			bind() {
				gl?.useProgram(this.program);
			}
		}

		function createProgram(vertexShader: any, fragmentShader: any) {
			if (!gl) return null;
			const program = gl.createProgram();
			if (!program || !vertexShader || !fragmentShader) return null;
			gl.attachShader(program, vertexShader);
			gl.attachShader(program, fragmentShader);
			gl.linkProgram(program);
			if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
				return null;
			}
			return program;
		}

		function getUniforms(program: any) {
			if (!gl || !program) return [];
			const uniforms: any = [];
			const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
			for (let i = 0; i < uniformCount; i++) {
				const uniformName = gl.getActiveUniform(program, i)?.name;
				if (uniformName) {
					uniforms[uniformName] = gl.getUniformLocation(program, uniformName);
				}
			}
			return uniforms;
		}

		function compileShader(type: number, source: string, keywords?: string[]) {
			if (!gl) return null;
			source = addKeywords(source, keywords);
			const shader = gl.createShader(type);
			if (!shader) return null;
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
				gl.deleteShader(shader);
				return null;
			}
			return shader;
		}

		function addKeywords(source: string, keywords?: string[]) {
			if (!keywords) return source;
			let keywordsString = '';
			keywords.forEach((keyword) => {
				keywordsString += `#define ${keyword}\n`;
			});
			return keywordsString + source;
		}

		const baseVertexShader = compileShader(
			gl.VERTEX_SHADER,
			`
      precision highp float;
      attribute vec2 aPosition;
      varying vec2 vUv;
      varying vec2 vL;
      varying vec2 vR;
      varying vec2 vT;
      varying vec2 vB;
      uniform vec2 texelSize;
      void main () {
          vUv = aPosition * 0.5 + 0.5;
          vL = vUv - vec2(texelSize.x, 0.0);
          vR = vUv + vec2(texelSize.x, 0.0);
          vT = vUv + vec2(0.0, texelSize.y);
          vB = vUv - vec2(0.0, texelSize.y);
          gl_Position = vec4(aPosition, 0.0, 1.0);
      }
    `,
		);

		const copyShader = compileShader(
			gl.FRAGMENT_SHADER,
			`
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      uniform sampler2D uTexture;
      void main () {
          gl_FragColor = texture2D(uTexture, vUv);
      }
    `,
		);

		const clearShader = compileShader(
			gl.FRAGMENT_SHADER,
			`
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      uniform sampler2D uTexture;
      uniform float value;
      void main () {
          gl_FragColor = value * texture2D(uTexture, vUv);
      }
    `,
		);

		const displayShaderSource = `
      precision highp float;
      precision highp sampler2D;
      varying vec2 vUv;
      varying vec2 vL;
      varying vec2 vR;
      varying vec2 vT;
      varying vec2 vB;
      uniform sampler2D uTexture;
      uniform sampler2D uDithering;
      uniform vec2 ditherScale;
      uniform vec2 texelSize;
      vec3 linearToGamma (vec3 color) {
          color = max(color, vec3(0));
          return max(1.055 * pow(color, vec3(0.416666667)) - 0.055, vec3(0));
      }
      void main () {
          vec3 c = texture2D(uTexture, vUv).rgb;
          #ifdef SHADING
              vec3 lc = texture2D(uTexture, vL).rgb;
              vec3 rc = texture2D(uTexture, vR).rgb;
              vec3 tc = texture2D(uTexture, vT).rgb;
              vec3 bc = texture2D(uTexture, vB).rgb;
              float dx = length(rc) - length(lc);
              float dy = length(tc) - length(bc);
              vec3 n = normalize(vec3(dx, dy, length(texelSize)));
              vec3 l = vec3(0.0, 0.0, 1.0);
              float diffuse = clamp(dot(n, l) + 0.7, 0.7, 1.0);
              c *= diffuse;
          #endif
          float a = max(c.r, max(c.g, c.b));
          gl_FragColor = vec4(c, a);
      }
    `;

		const splatShader = compileShader(
			gl.FRAGMENT_SHADER,
			`
      precision highp float;
      precision highp sampler2D;
      varying vec2 vUv;
      uniform sampler2D uTarget;
      uniform float aspectRatio;
      uniform vec3 color;
      uniform vec2 point;
      uniform float radius;
      void main () {
          vec2 p = vUv - point.xy;
          p.x *= aspectRatio;
          vec3 splat = exp(-dot(p, p) / radius) * color;
          vec3 base = texture2D(uTarget, vUv).xyz;
          gl_FragColor = vec4(base + splat, 1.0);
      }
    `,
		);

		const advectionShader = compileShader(
			gl.FRAGMENT_SHADER,
			`
      precision highp float;
      precision highp sampler2D;
      varying vec2 vUv;
      uniform sampler2D uVelocity;
      uniform sampler2D uSource;
      uniform vec2 texelSize;
      uniform vec2 dyeTexelSize;
      uniform float dt;
      uniform float dissipation;
      vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
          vec2 st = uv / tsize - 0.5;
          vec2 iuv = floor(st);
          vec2 fuv = fract(st);
          vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
          vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
          vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
          vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
          return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
      }
      void main () {
          #ifdef MANUAL_FILTERING
              vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
              vec4 result = bilerp(uSource, coord, dyeTexelSize);
          #else
              vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
              vec4 result = texture2D(uSource, coord);
          #endif
          float decay = 1.0 + dissipation * dt;
          gl_FragColor = result / decay;
      }
    `,
			ext.supportLinearFiltering ? undefined : ['MANUAL_FILTERING'],
		);

		const divergenceShader = compileShader(
			gl.FRAGMENT_SHADER,
			`
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      varying highp vec2 vL;
      varying highp vec2 vR;
      varying highp vec2 vT;
      varying highp vec2 vB;
      uniform sampler2D uVelocity;
      void main () {
          float L = texture2D(uVelocity, vL).x;
          float R = texture2D(uVelocity, vR).x;
          float T = texture2D(uVelocity, vT).y;
          float B = texture2D(uVelocity, vB).y;
          vec2 C = texture2D(uVelocity, vUv).xy;
          if (vL.x < 0.0) { L = -C.x; }
          if (vR.x > 1.0) { R = -C.x; }
          if (vT.y > 1.0) { T = -C.y; }
          if (vB.y < 0.0) { B = -C.y; }
          float div = 0.5 * (R - L + T - B);
          gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
      }
    `,
		);

		const curlShader = compileShader(
			gl.FRAGMENT_SHADER,
			`
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      varying highp vec2 vL;
      varying highp vec2 vR;
      varying highp vec2 vT;
      varying highp vec2 vB;
      uniform sampler2D uVelocity;
      void main () {
          float L = texture2D(uVelocity, vL).y;
          float R = texture2D(uVelocity, vR).y;
          float T = texture2D(uVelocity, vT).x;
          float B = texture2D(uVelocity, vB).x;
          float vorticity = R - L - T + B;
          gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
      }
    `,
		);

		const vorticityShader = compileShader(
			gl.FRAGMENT_SHADER,
			`
      precision highp float;
      precision highp sampler2D;
      varying vec2 vUv;
      varying vec2 vL;
      varying vec2 vR;
      varying vec2 vT;
      varying vec2 vB;
      uniform sampler2D uVelocity;
      uniform sampler2D uCurl;
      uniform float curl;
      uniform float dt;
      void main () {
          float L = texture2D(uCurl, vL).x;
          float R = texture2D(uCurl, vR).x;
          float T = texture2D(uCurl, vT).x;
          float B = texture2D(uCurl, vB).x;
          float C = texture2D(uCurl, vUv).x;
          vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
          force /= length(force) + 0.0001;
          force *= curl * C;
          force.y *= -1.0;
          vec2 velocity = texture2D(uVelocity, vUv).xy;
          velocity += force * dt;
          velocity = min(max(velocity, -1000.0), 1000.0);
          gl_FragColor = vec4(velocity, 0.0, 1.0);
      }
    `,
		);

		const pressureShader = compileShader(
			gl.FRAGMENT_SHADER,
			`
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      varying highp vec2 vL;
      varying highp vec2 vR;
      varying highp vec2 vT;
      varying highp vec2 vB;
      uniform sampler2D uPressure;
      uniform sampler2D uDivergence;
      void main () {
          float L = texture2D(uPressure, vL).x;
          float R = texture2D(uPressure, vR).x;
          float T = texture2D(uPressure, vT).x;
          float B = texture2D(uPressure, vB).x;
          float C = texture2D(uPressure, vUv).x;
          float divergence = texture2D(uDivergence, vUv).x;
          float pressure = (L + R + B + T - divergence) * 0.25;
          gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
      }
    `,
		);

		const gradientSubtractShader = compileShader(
			gl.FRAGMENT_SHADER,
			`
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      varying highp vec2 vL;
      varying highp vec2 vR;
      varying highp vec2 vT;
      varying highp vec2 vB;
      uniform sampler2D uPressure;
      uniform sampler2D uVelocity;
      void main () {
          float L = texture2D(uPressure, vL).x;
          float R = texture2D(uPressure, vR).x;
          float T = texture2D(uPressure, vT).x;
          float B = texture2D(uPressure, vB).x;
          vec2 velocity = texture2D(uVelocity, vUv).xy;
          velocity.xy -= vec2(R - L, T - B);
          gl_FragColor = vec4(velocity, 0.0, 1.0);
      }
    `,
		);

		const blit = (() => {
			gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
			gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
			gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
			gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
			gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
			gl.enableVertexAttribArray(0);
			return (target: any, clear = false) => {
				if (target == null) {
					gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
					gl.bindFramebuffer(gl.FRAMEBUFFER, null);
				} else {
					gl.viewport(0, 0, target.width, target.height);
					gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
				}
				if (clear) {
					gl.clearColor(0.0, 0.0, 0.0, 1.0);
					gl.clear(gl.COLOR_BUFFER_BIT);
				}
				gl?.drawElements(gl?.TRIANGLES, 6, gl?.UNSIGNED_SHORT, 0);
			};
		})();

		let dye: {
				texelSizeX: any;
				texelSizeY: any;
				read: any;
				write: any;
				swap: any;
				width?: any;
				height?: any;
			},
			velocity: {
				texelSizeX: any;
				texelSizeY: any;
				read: any;
				write: any;
				swap: any;
				width?: any;
				height?: any;
			},
			divergence: {
				texture: any;
				fbo: any;
				width: any;
				height: any;
				texelSizeX: any;
				texelSizeY: any;
				attach: (id: any) => any;
			},
			curl: {
				texture: any;
				fbo: any;
				width: any;
				height: any;
				texelSizeX: any;
				texelSizeY: any;
				attach: (id: any) => any;
			},
			pressure: {
				texelSizeX: any;
				texelSizeY: any;
				read: any;
				write: any;
				swap: any;
				width?: any;
				height?: any;
			};

		const copyProgram = new Program(baseVertexShader, copyShader);
		const clearProgram = new Program(baseVertexShader, clearShader);
		const splatProgram = new Program(baseVertexShader, splatShader);
		const advectionProgram = new Program(baseVertexShader, advectionShader);
		const divergenceProgram = new Program(baseVertexShader, divergenceShader);
		const curlProgram = new Program(baseVertexShader, curlShader);
		const vorticityProgram = new Program(baseVertexShader, vorticityShader);
		const pressureProgram = new Program(baseVertexShader, pressureShader);
		const gradienSubtractProgram = new Program(baseVertexShader, gradientSubtractShader);
		const displayMaterial = new Material(baseVertexShader, displayShaderSource);

		function initFramebuffers() {
			if (!gl) return;
			const simRes = getResolution(config.SIM_RESOLUTION);
			const dyeRes = getResolution(config.DYE_RESOLUTION);
			const texType = ext.halfFloatTexType;
			const rgba = ext.formatRGBA;
			const rg = ext.formatRG;
			const r = ext.formatR;
			const filtering = ext.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;
			gl.disable(gl.BLEND);

			if (!dye)
				dye = createDoubleFBO(
					dyeRes.width,
					dyeRes.height,
					rgba?.internalFormat,
					rgba?.format,
					texType!,
					filtering,
				);
			else
				dye = resizeDoubleFBO(
					dye,
					dyeRes.width,
					dyeRes.height,
					rgba?.internalFormat,
					rgba?.format,
					texType!,
					filtering,
				);

			if (!velocity)
				velocity = createDoubleFBO(
					simRes.width,
					simRes.height,
					rg?.internalFormat,
					rg?.format,
					texType!,
					filtering,
				);
			else
				velocity = resizeDoubleFBO(
					velocity,
					simRes.width,
					simRes.height,
					rg?.internalFormat,
					rg?.format,
					texType!,
					filtering,
				);

			divergence = createFBO(simRes.width, simRes.height, r?.internalFormat, r?.format, texType!, gl.NEAREST);
			curl = createFBO(simRes.width, simRes.height, r?.internalFormat, r?.format, texType!, gl.NEAREST);
			pressure = createDoubleFBO(simRes.width, simRes.height, r?.internalFormat, r?.format, texType!, gl.NEAREST);
		}

		function createFBO(w: number, h: number, internalFormat: number, format: number, type: number, param: number) {
			if (!gl) return null as any;
			gl.activeTexture(gl.TEXTURE0);
			const texture = gl.createTexture();
			gl.bindTexture(gl.TEXTURE_2D, texture);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);

			const fbo = gl.createFramebuffer();
			gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
			gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
			gl.viewport(0, 0, w, h);
			gl.clear(gl.COLOR_BUFFER_BIT);

			const texelSizeX = 1.0 / w;
			const texelSizeY = 1.0 / h;
			return {
				texture,
				fbo,
				width: w,
				height: h,
				texelSizeX,
				texelSizeY,
				attach(id: number) {
					if (!gl) return id;
					gl.activeTexture(gl.TEXTURE0 + id);
					gl.bindTexture(gl.TEXTURE_2D, texture);
					return id;
				},
			};
		}

		function createDoubleFBO(
			w: number,
			h: number,
			internalFormat: number,
			format: number,
			type: number,
			param: number,
		) {
			let fbo1 = createFBO(w, h, internalFormat, format, type, param);
			let fbo2 = createFBO(w, h, internalFormat, format, type, param);
			return {
				width: w,
				height: h,
				texelSizeX: fbo1.texelSizeX,
				texelSizeY: fbo1.texelSizeY,
				get read() {
					return fbo1;
				},
				set read(value) {
					fbo1 = value;
				},
				get write() {
					return fbo2;
				},
				set write(value) {
					fbo2 = value;
				},
				swap() {
					const temp = fbo1;
					fbo1 = fbo2;
					fbo2 = temp;
				},
			};
		}

		function resizeFBO(
			target: any,
			w: number,
			h: number,
			internalFormat: number,
			format: number,
			type: number,
			param: number,
		) {
			const newFBO = createFBO(w, h, internalFormat, format, type, param);
			copyProgram.bind();
			gl?.uniform1i(copyProgram.uniforms.uTexture, target.attach(0));
			blit(newFBO);
			return newFBO;
		}

		function resizeDoubleFBO(
			target: any,
			w: number,
			h: number,
			internalFormat: number,
			format: number,
			type: number,
			param: number,
		) {
			if (target.width === w && target.height === h) return target;
			target.read = resizeFBO(target.read, w, h, internalFormat, format, type, param);
			target.write = createFBO(w, h, internalFormat, format, type, param);
			target.width = w;
			target.height = h;
			target.texelSizeX = 1.0 / w;
			target.texelSizeY = 1.0 / h;
			return target;
		}

		function updateKeywords() {
			const displayKeywords = [];
			if (config.SHADING) displayKeywords.push('SHADING');
			displayMaterial.setKeywords(displayKeywords);
		}

		updateKeywords();
		initFramebuffers();
		let lastUpdateTime = Date.now();
		let colorUpdateTimer = 0.0;

		let lastInput = performance.now();
		let running = true;
		// While a tap on a control is pending, frames are skipped so its click isn't queued
		// behind a simulation step.
		let paused = false;

		/** Restarts the loop if it went idle. */
		function wake() {
			lastInput = performance.now();
			if (!running && !disposed) {
				running = true;
				lastUpdateTime = Date.now();
				requestAnimationFrame(updateFrame);
			}
		}

		function updateFrame() {
			if (disposed) return;
			if (paused) {
				requestAnimationFrame(updateFrame);
				return;
			}
			if (performance.now() - lastInput > IDLE_MS && !pointers[0].held) {
				// Idle: the ink is no longer visible, so clear the canvas and stop the loop.
				running = false;
				gl?.bindFramebuffer(gl.FRAMEBUFFER, null);
				gl?.clearColor(0, 0, 0, 0);
				gl?.clear(gl.COLOR_BUFFER_BIT);
				return;
			}
			const dt = calcDeltaTime();
			if (resizeCanvas()) initFramebuffers();
			updateColors(dt);
			applyInputs();
			step(dt);
			render(null);
			requestAnimationFrame(updateFrame);
		}

		function calcDeltaTime() {
			const now = Date.now();
			let dt = (now - lastUpdateTime) / 1000;
			dt = Math.min(dt, 0.016666);
			lastUpdateTime = now;
			return dt;
		}

		function resizeCanvas() {
			const width = scaleByPixelRatio((canvas as unknown as HTMLCanvasElement).clientWidth);
			const height = scaleByPixelRatio((canvas as unknown as HTMLCanvasElement).clientHeight);
			if (
				(canvas as unknown as HTMLCanvasElement).width !== width ||
				(canvas as unknown as HTMLCanvasElement).height !== height
			) {
				(canvas as unknown as HTMLCanvasElement).width = width;
				(canvas as unknown as HTMLCanvasElement).height = height;
				return true;
			}
			return false;
		}

		function updateColors(dt: number) {
			colorUpdateTimer += dt * config.COLOR_UPDATE_SPEED;
			if (colorUpdateTimer >= 1) {
				colorUpdateTimer = wrap(colorUpdateTimer, 0, 1);
				pointers.forEach((p) => {
					p.color = generateColor();
				});
			}
		}

		function applyInputs() {
			pointers.forEach((p) => {
				if (p.moved) {
					p.moved = false;
					splatPointer(p);
				} else if (p.held) {
					// Held finger: ink wells up in a gentle swirl.
					const angle = Math.random() * Math.PI * 2;
					const c = p.color;
					splat(p.texcoordX, p.texcoordY, Math.cos(angle) * HOLD_FORCE, Math.sin(angle) * HOLD_FORCE, {
						r: c.r * HOLD_COLOR,
						g: c.g * HOLD_COLOR,
						b: c.b * HOLD_COLOR,
					});
					lastInput = performance.now();
				}
			});
		}

		function step(dt: number) {
			gl?.disable(gl?.BLEND);
			curlProgram.bind();
			gl?.uniform2f(curlProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
			gl?.uniform1i(curlProgram.uniforms.uVelocity, velocity.read.attach(0));
			blit(curl);

			vorticityProgram.bind();
			gl?.uniform2f(vorticityProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
			gl?.uniform1i(vorticityProgram.uniforms.uVelocity, velocity.read.attach(0));
			gl?.uniform1i(vorticityProgram.uniforms.uCurl, curl.attach(1));
			gl?.uniform1f(vorticityProgram.uniforms.curl, config.CURL);
			gl?.uniform1f(vorticityProgram.uniforms.dt, dt);
			blit(velocity.write);
			velocity.swap();

			divergenceProgram.bind();
			gl?.uniform2f(divergenceProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
			gl?.uniform1i(divergenceProgram.uniforms.uVelocity, velocity.read.attach(0));
			blit(divergence);

			clearProgram.bind();
			gl?.uniform1i(clearProgram.uniforms.uTexture, pressure.read.attach(0));
			gl?.uniform1f(clearProgram.uniforms.value, config.PRESSURE);
			blit(pressure.write);
			pressure.swap();

			pressureProgram.bind();
			gl?.uniform2f(pressureProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
			gl?.uniform1i(pressureProgram.uniforms.uDivergence, divergence.attach(0));
			for (let i = 0; i < config.PRESSURE_ITERATIONS; i++) {
				gl?.uniform1i(pressureProgram.uniforms.uPressure, pressure.read.attach(1));
				blit(pressure.write);
				pressure.swap();
			}

			gradienSubtractProgram.bind();
			gl?.uniform2f(gradienSubtractProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
			gl?.uniform1i(gradienSubtractProgram.uniforms.uPressure, pressure.read.attach(0));
			gl?.uniform1i(gradienSubtractProgram.uniforms.uVelocity, velocity.read.attach(1));
			blit(velocity.write);
			velocity.swap();

			advectionProgram.bind();
			gl?.uniform2f(advectionProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
			if (!ext.supportLinearFiltering)
				gl?.uniform2f(advectionProgram.uniforms.dyeTexelSize, velocity.texelSizeX, velocity.texelSizeY);
			const velocityId = velocity.read.attach(0);
			gl?.uniform1i(advectionProgram.uniforms.uVelocity, velocityId);
			gl?.uniform1i(advectionProgram.uniforms.uSource, velocityId);
			gl?.uniform1f(advectionProgram.uniforms.dt, dt);
			gl?.uniform1f(advectionProgram.uniforms.dissipation, config.VELOCITY_DISSIPATION);
			blit(velocity.write);
			velocity.swap();

			if (!ext.supportLinearFiltering)
				gl?.uniform2f(advectionProgram.uniforms.dyeTexelSize, dye.texelSizeX, dye.texelSizeY);
			gl?.uniform1i(advectionProgram.uniforms.uVelocity, velocity.read.attach(0));
			gl?.uniform1i(advectionProgram.uniforms.uSource, dye.read.attach(1));
			gl?.uniform1f(advectionProgram.uniforms.dissipation, config.DENSITY_DISSIPATION);
			blit(dye.write);
			dye.swap();
		}

		function render(target: any) {
			gl?.blendFunc(gl?.ONE, gl?.ONE_MINUS_SRC_ALPHA);
			gl?.enable(gl?.BLEND);
			drawDisplay(target);
		}

		function drawDisplay(target: any) {
			if (!gl) return;
			const width = target == null ? gl.drawingBufferWidth : target.width;
			const height = target == null ? gl.drawingBufferHeight : target.height;
			displayMaterial.bind();
			if (config.SHADING) gl.uniform2f((displayMaterial.uniforms as any).texelSize, 1.0 / width, 1.0 / height);
			gl.uniform1i((displayMaterial.uniforms as any).uTexture, dye.read.attach(0));
			blit(target);
		}

		function splatPointer(pointer: any) {
			const dx = pointer.deltaX * config.SPLAT_FORCE;
			const dy = pointer.deltaY * config.SPLAT_FORCE;
			splat(pointer.texcoordX, pointer.texcoordY, dx, dy, pointer.color);
		}

		function clickSplat(pointer: any) {
			const color = generateColor();
			color.r *= 10.0;
			color.g *= 10.0;
			color.b *= 10.0;
			const dx = 10 * (Math.random() - 0.5);
			const dy = 30 * (Math.random() - 0.5);
			splat(pointer.texcoordX, pointer.texcoordY, dx, dy, color);
		}

		function splat(x: number, y: number, dx: number, dy: number, color: any) {
			splatProgram.bind();
			gl?.uniform1i(splatProgram.uniforms.uTarget, velocity.read.attach(0));
			gl?.uniform1f(
				splatProgram.uniforms.aspectRatio,
				(canvas as unknown as HTMLCanvasElement).width / (canvas as unknown as HTMLCanvasElement).height,
			);
			gl?.uniform2f(splatProgram.uniforms.point, x, y);
			gl?.uniform3f(splatProgram.uniforms.color, dx, dy, 0.0);
			gl?.uniform1f(splatProgram.uniforms.radius, correctRadius(config.SPLAT_RADIUS / 100.0));
			blit(velocity.write);
			velocity.swap();

			gl?.uniform1i(splatProgram.uniforms.uTarget, dye.read.attach(0));
			gl?.uniform3f(splatProgram.uniforms.color, color.r, color.g, color.b);
			blit(dye.write);
			dye.swap();
		}

		function correctRadius(radius: number) {
			const aspectRatio =
				(canvas as unknown as HTMLCanvasElement).width / (canvas as unknown as HTMLCanvasElement).height;
			if (aspectRatio > 1) radius *= aspectRatio;
			return radius;
		}

		function updatePointerDownData(pointer: any, id: number, posX: number, posY: number) {
			pointer.id = id;
			pointer.down = true;
			pointer.moved = false;
			pointer.texcoordX = posX / (canvas as unknown as HTMLCanvasElement).width;
			pointer.texcoordY = 1.0 - posY / (canvas as unknown as HTMLCanvasElement).height;
			pointer.prevTexcoordX = pointer.texcoordX;
			pointer.prevTexcoordY = pointer.texcoordY;
			pointer.deltaX = 0;
			pointer.deltaY = 0;
			pointer.color = generateColor();
		}

		function updatePointerMoveData(pointer: any, posX: number, posY: number, color: any) {
			pointer.prevTexcoordX = pointer.texcoordX;
			pointer.prevTexcoordY = pointer.texcoordY;
			pointer.texcoordX = posX / (canvas as unknown as HTMLCanvasElement).width;
			pointer.texcoordY = 1.0 - posY / (canvas as unknown as HTMLCanvasElement).height;
			pointer.deltaX = correctDeltaX(pointer.texcoordX - pointer.prevTexcoordX);
			pointer.deltaY = correctDeltaY(pointer.texcoordY - pointer.prevTexcoordY);
			pointer.moved = Math.abs(pointer.deltaX) > 0 || Math.abs(pointer.deltaY) > 0;
			pointer.color = color;
		}

		function correctDeltaX(delta: number) {
			const aspectRatio =
				(canvas as unknown as HTMLCanvasElement).width / (canvas as unknown as HTMLCanvasElement).height;
			if (aspectRatio < 1) delta *= aspectRatio;
			return delta;
		}

		function correctDeltaY(delta: number) {
			const aspectRatio =
				(canvas as unknown as HTMLCanvasElement).width / (canvas as unknown as HTMLCanvasElement).height;
			if (aspectRatio > 1) delta /= aspectRatio;
			return delta;
		}

		function generateColor(): { r: number; g: number; b: number } {
			const c = HSVtoRGB(Math.random(), 1.0, 1.0);
			// 0.2 matches the Rust version's ink intensity.
			c.r *= 0.2;
			c.g *= 0.2;
			c.b *= 0.2;
			return c;
		}

		function HSVtoRGB(h: number, s: number, v: number): { r: number; g: number; b: number } {
			let r = 0,
				g = 0,
				b = 0;
			const i = Math.floor(h * 6);
			const f = h * 6 - i;
			const p = v * (1 - s);
			const q = v * (1 - f * s);
			const t = v * (1 - (1 - f) * s);
			switch (i % 6) {
				case 0:
					r = v;
					g = t;
					b = p;
					break;
				case 1:
					r = q;
					g = v;
					b = p;
					break;
				case 2:
					r = p;
					g = v;
					b = t;
					break;
				case 3:
					r = p;
					g = q;
					b = v;
					break;
				case 4:
					r = t;
					g = p;
					b = v;
					break;
				case 5:
					r = v;
					g = p;
					b = q;
					break;
			}
			return { r, g, b };
		}

		function wrap(value: number, min: number, max: number): number {
			const range = max - min;
			if (range === 0) return min;
			return ((value - min) % range) + min;
		}

		function getResolution(resolution: number): {
			width: number;
			height: number;
		} {
			if (!gl) return { width: resolution, height: resolution };
			let aspectRatio = gl.drawingBufferWidth / gl.drawingBufferHeight;
			if (aspectRatio < 1) aspectRatio = 1.0 / aspectRatio;
			const min = Math.round(resolution);
			const max = Math.round(resolution * aspectRatio);
			if (gl.drawingBufferWidth > gl.drawingBufferHeight) return { width: max, height: min };
			else return { width: min, height: max };
		}

		function scaleByPixelRatio(input: number): number {
			// Above 2x is not noticeable and multiplies the pixels to simulate.
			const pixelRatio = touchScreen ? 1 : Math.min(window.devicePixelRatio || 1, 2);
			return Math.floor(input * pixelRatio);
		}

		function hashCode(s: string): number {
			if (s.length === 0) return 0;
			let hash = 0;
			for (let i = 0; i < s.length; i++) {
				hash = (hash << 5) - hash + s.charCodeAt(i);
				hash |= 0;
			}
			return hash;
		}

		// Mouse/pen use pointer events; fingers use touch events because the browser cancels
		// pointer events once scrolling starts, and the trail must keep following the finger.
		const mouse = (e: PointerEvent) => e.pointerType !== 'touch';
		const press = (x: number, y: number, id: number) => {
			const pointer = pointers[0];
			updatePointerDownData(pointer, id, scaleByPixelRatio(x), scaleByPixelRatio(y));
			clickSplat(pointer);
			wake();
		};
		// A tap on a control splats only after its click has been handled and painted, so the
		// UI responds first. Fallback timer for taps that never become a click (scroll).
		let pending: { x: number; y: number } | null = null;
		const resume = () => {
			paused = false;
			const p = pending;
			pending = null;
			if (p && !disposed) press(p.x, p.y, -1);
		};
		const defer = (x: number, y: number) => {
			paused = true;
			pending = { x, y };
			addEventListener('click', () => requestAnimationFrame(() => setTimeout(resume)), { once: true, signal });
			setTimeout(resume, 500);
		};
		const onControl = (t: EventTarget | null) => t instanceof Element && !!t.closest(CONTROLS);
		window.addEventListener(
			'pointerdown',
			(e) => {
				if (disposed || !mouse(e)) return;
				if (onControl(e.target)) defer(e.clientX, e.clientY);
				else press(e.clientX, e.clientY, -1);
			},
			{ signal },
		);
		window.addEventListener(
			'pointermove',
			(e) => {
				if (disposed || !mouse(e)) return;
				const pointer = pointers[0];
				updatePointerMoveData(pointer, scaleByPixelRatio(e.clientX), scaleByPixelRatio(e.clientY), pointer.color);
				wake();
			},
			{ signal, passive: true },
		);

		// Held finger: x and document point (y + scroll). While scrolling, the finger drags the
		// content so its document point stays put; derive the position from scroll because
		// touchmove arrives late with stale coordinates.
		let anchor: { x: number; pageY: number; at: number } | null = null;
		const moveTo = (x: number, y: number) => {
			const pointer = pointers[0];
			updatePointerMoveData(pointer, scaleByPixelRatio(x), scaleByPixelRatio(y), pointer.color);
			wake();
		};
		window.addEventListener(
			'touchstart',
			(e) => {
				const t = e.touches[0];
				if (disposed || !t) return;
				anchor = { x: t.clientX, pageY: t.clientY + scrollY, at: scrollY };
				if (onControl(e.target)) {
					defer(t.clientX, t.clientY);
					return;
				}
				// A tap splats like a click; holding keeps ink flowing.
				press(t.clientX, t.clientY, t.identifier);
				pointers[0].held = true;
			},
			{ signal, passive: true },
		);
		window.addEventListener(
			'touchmove',
			(e) => {
				const t = e.touches[0];
				if (disposed || !t) return;
				// Sliding off a control is a scroll, not a tap: the ink follows right away.
				if (paused) resume();
				const now = scrollY;
				const pageY = anchor && anchor.at !== now ? anchor.pageY : t.clientY + now;
				anchor = { x: t.clientX, pageY, at: now };
				moveTo(t.clientX, pageY - now);
			},
			{ signal, passive: true },
		);
		window.addEventListener(
			'scroll',
			() => {
				if (!disposed && anchor) moveTo(anchor.x, anchor.pageY - scrollY);
			},
			{ signal, passive: true },
		);
		// Release only when no finger is left, so momentum scrolling doesn't paint.
		const lift = (e: TouchEvent) => {
			if (e.touches.length === 0) {
				anchor = null;
				pointers[0].held = false;
			}
		};
		window.addEventListener('touchend', lift, { signal });
		window.addEventListener('touchcancel', lift, { signal });
		// Dragging a link or image stops move events, so block it.
		window.addEventListener('dragstart', (e) => e.preventDefault(), { signal });
		// Lost WebGL context (mobile app switch): rebuild once it is restored.
		(canvas as HTMLCanvasElement).addEventListener(
			'webglcontextlost',
			(e) => {
				e.preventDefault();
				disposed = true;
			},
			{ signal },
		);
		(canvas as HTMLCanvasElement).addEventListener('webglcontextrestored', () => setEpoch((n) => n + 1), {
			signal,
		});

		updateFrame();
		// The touch that started the ink splats too (and stays held if the finger is down).
		const first = firstTouch.current;
		firstTouch.current = null;
		if (first) {
			anchor = { x: first.x, pageY: first.y + scrollY, at: scrollY };
			const pointer = pointers[0];
			updatePointerDownData(pointer, 0, scaleByPixelRatio(first.x), scaleByPixelRatio(first.y));
			clickSplat(pointer);
			pointer.held = !first.lifted;
			if (first.lifted) anchor = null;
		}
		return () => {
			disposed = true;
			ac.abort();
		};
	}, [
		active,
		epoch,
		SIM_RESOLUTION,
		DYE_RESOLUTION,
		CAPTURE_RESOLUTION,
		DENSITY_DISSIPATION,
		VELOCITY_DISSIPATION,
		PRESSURE,
		PRESSURE_ITERATIONS,
		CURL,
		SPLAT_RADIUS,
		SPLAT_FORCE,
		SHADING,
		COLOR_UPDATE_SPEED,
		BACK_COLOR,
		TRANSPARENT,
	]);

	return (
		<div
			style={{
				position: 'fixed',
				top: 0,
				left: 0,
				zIndex: 1,
				pointerEvents: 'none',
				width: '100%',
				height: '100%',
			}}
		>
			<canvas
				ref={canvasRef}
				id="fluid"
				style={{
					width: '100vw',
					height: '100vh',
					display: 'block',
				}}
			/>
		</div>
	);
}

export default FluidSimulation;
export { FluidSimulation };
