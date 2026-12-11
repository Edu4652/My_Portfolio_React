/**
 * Luz del cristal (`.glass`), igual que en la versión Rust: reflejo y canto en capas
 * CSS que la luz desplaza con `transform` (respaldo sin WebGL2) y un `<canvas>` donde el
 * bisel WebGL de `@/lib/glass` dibuja canto, bisel curvado y brillo. Va como último hijo
 * de cada card de cristal.
 */
export function GlassLight() {
	return (
		<>
			<span className="glass-sheen" aria-hidden="true">
				<i />
			</span>
			<span className="glass-light" aria-hidden="true">
				<i />
			</span>
			<canvas className="glass-canvas" />
		</>
	);
}
