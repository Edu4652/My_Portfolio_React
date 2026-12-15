'use client';

import { type ReactNode, useEffect, useState } from 'react';

// Mounts its children only after the `load` event, as the Rust version starts its WASM:
// background effects then never compete with the first paint or hydration.
export function AfterLoad({ children }: { children: ReactNode }) {
	const [ready, setReady] = useState(false);

	useEffect(() => {
		if (document.readyState === 'complete') {
			setReady(true);
			return;
		}
		const onLoad = () => setReady(true);
		addEventListener('load', onLoad, { once: true });
		return () => removeEventListener('load', onLoad);
	}, []);

	return ready ? children : null;
}
