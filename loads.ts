// How the Trajectory pane reads the worker: its loads go through `TrajectoryRead`'s methods, again whenever the pane's
// tick moves (Durable's task graph changed, which every generation, tool call and compaction does, or the person
// pressed Refresh), keeping what it showed while the next answer loads.

import type { Context } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { type Access, useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import { STEPS_PAGE_MAX, type StepsPage, type TrajectoryRead } from "./own.ts";

/** What a reader with Configure may call on the session's `TrajectoryRead`. */
export type Debug = Access<typeof TrajectoryRead, "configure">;

/** A load's answer (kept while the next loads), and the last failure's words. */
export type Loaded<T> = { readonly value: T | undefined; readonly error: string | undefined };

/**
 * `load` answered through `debug`, loaded again whenever `debug`, `load` or `tick` changes (memoize `load` over what
 * it asks); a load overtaken by a newer one is dropped.
 */
export function useLoad<T>(
	debug: Debug,
	load: (debug: Debug, context: Context) => Promise<T>,
	tick: number,
): Loaded<T> {
	const action = useAction(debug);
	const [value, setValue] = useState<T | undefined>(undefined);
	useEffect(() => {
		let current = true;
		// `tick` reloads: read so the effect depends on it.
		void tick;
		void action
			.overlap((ctx) => load(debug, ctx))
			.then((answer) => {
				if (current && answer.kind === "done") setValue(answer.value);
			});
		return () => {
			current = false;
		};
	}, [debug, load, tick, action.overlap]);
	return { value, error: action.error };
}

/** How long the pane waits after the task graph's last change before it loads again: a run's steps come in bursts. */
const SETTLE_MS = 600;

/**
 * The pane's tick: moves `SETTLE_MS` after `tasks` (the live task graph) last changed, and at once at each `refresh`
 * (a counter the Refresh button raises).
 */
export function useTick(tasks: unknown, refresh: number): number {
	const [tick, setTick] = useState(0);
	const first = useRef(true);
	useEffect(() => {
		// The graph's first value is what the sections' first loads already read.
		void tasks;
		if (first.current) {
			first.current = false;
			return;
		}
		const timer = setTimeout(() => setTick((n) => n + 1), SETTLE_MS);
		return () => clearTimeout(timer);
	}, [tasks]);
	return tick + refresh;
}

/** A page of steps before entry `before` (none: the newest). */
export async function pageOf(
	debug: Debug,
	conversation: ConversationKey,
	before: number | undefined,
	context: Context,
): Promise<StepsPage> {
	// Cast: `steps` answers a `StepsPage`, `unknown` on the wire.
	return (await debug.steps(
		{ conversation, limit: STEPS_PAGE_MAX, ...(before === undefined ? {} : { before }) },
		context,
	)) as StepsPage;
}
