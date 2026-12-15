/**
 * Light layers for a `.glass` card; render it as the card's last child. The CSS sheen and
 * edge are moved with `transform` as a fallback without WebGL2; otherwise `@/lib/glass`
 * draws the edge, bevel and glare into the canvas.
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
