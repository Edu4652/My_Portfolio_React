/**
 * Muestra en cada card de proyecto tantas etiquetas ocultas (`data-extra`) como quepan en
 * su hueco libre sin agrandarla; el chip `.tech-more` (+N) cuenta solo las que no caben.
 * Las cards de una fila miden lo mismo (la más larga manda), así que las de texto corto
 * aprovechan el espacio sobrante; la que marca la altura se queda con su +N.
 * Igual que `fit_tags` en la versión Rust.
 */
export function fitTags(): void {
	const MARGIN = 24; // mb-6 del contenedor de etiquetas
	const boxes = [...document.querySelectorAll<HTMLElement>('.tech-tags')];
	const setMore = (more: HTMLElement | null, left: number) => {
		if (!more) return;
		more.textContent = `+${left}`;
		more.hidden = left === 0;
	};
	// 1) Todas a su estado inicial (así ninguna card queda estirada por la anterior).
	const state = boxes.map((box) => {
		const extras = [...box.querySelectorAll<HTMLElement>('[data-extra]')];
		const more = box.querySelector<HTMLElement>('.tech-more');
		for (const e of extras) e.hidden = true;
		setMore(more, extras.length);
		return { box, extras, more };
	});
	// 2) Solo en cards con hueco sobrante, una a una mientras quepan antes de los botones.
	for (const { box, extras, more } of state) {
		const buttons = box.nextElementSibling;
		if (!buttons) continue;
		const gap = () => buttons.getBoundingClientRect().top - box.getBoundingClientRect().bottom;
		if (gap() < MARGIN + 1) continue;
		for (const [shown, e] of extras.entries()) {
			e.hidden = false;
			setMore(more, extras.length - shown - 1);
			if (gap() < MARGIN - 0.5) {
				e.hidden = true;
				setMore(more, extras.length - shown);
				break;
			}
		}
	}
}
