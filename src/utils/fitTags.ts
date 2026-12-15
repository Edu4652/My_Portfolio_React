/**
 * Reveals as many hidden tags (`data-extra`) per project card as fit in its free space
 * without growing it; the `.tech-more` chip (+N) counts the rest. Cards in a row share the
 * tallest card's height, so shorter cards use the spare room while the tallest keeps its +N.
 * Mirrors `fit_tags` in the Rust version.
 */
export function fitTags(): void {
	const MARGIN = 24; // mb-6 on the tag container
	const boxes = [...document.querySelectorAll<HTMLElement>('.tech-tags')];
	const setMore = (more: HTMLElement | null, left: number) => {
		if (!more) return;
		more.textContent = `+${left}`;
		more.hidden = left === 0;
	};
	// Reset every card first so none stays stretched by a previous pass.
	const state = boxes.map((box) => {
		const extras = [...box.querySelectorAll<HTMLElement>('[data-extra]')];
		const more = box.querySelector<HTMLElement>('.tech-more');
		for (const e of extras) e.hidden = true;
		setMore(more, extras.length);
		return { box, extras, more };
	});
	// Then, only in cards with spare room, reveal tags one by one while they fit above the buttons.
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
