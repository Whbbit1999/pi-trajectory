// A conversation's steps as a trajectory ledger: turns, rows (system prompts, user inputs, model requests, tool calls,
// subcalls, compaction markers), the timeline projection of the visible rows, and the folding and search the view
// applies. Built on the page from the steps the worker sends, so the ledger grows with each page of earlier entries
// loaded.

import type { MessagesOf, Translator } from "@earendil-works/pi-roam/v1";
import type { messages } from "./messages.ts";
import type { NestedCall, Step, StepCall, StepMessage, Usage } from "./own.ts";

/** The translator of the plugin's own texts. */
export type Words = Translator<"wangmou.trajectory", MessagesOf<typeof messages>>;

/** A user message's step. */
export type UserStep = Extract<StepMessage, { role: "user" }>;
/** A model response's step. */
export type AssistantStep = Extract<StepMessage, { role: "assistant" }>;
/** A tool result's step. */
export type ToolResultStep = Extract<StepMessage, { role: "toolResult" }>;
/** A system message's step. */
export type SystemStep = Extract<StepMessage, { role: "system" }>;

/** What a row stands for. */
export type RowKind = "system" | "user" | "assistant" | "tool" | "subtool" | "compacted" | "context";

/** Fields every row carries. */
type RowCommon = {
	readonly id: string;
	readonly entry: number;
	/** The message's index within its entry's `model`, when the row is one. */
	readonly messageIndex: number | null;
	/** The turn the row belongs to (1-based). */
	readonly turn: number;
	/** When it started (epoch ms), when known. */
	readonly at: number | null;
	/** When it ended (epoch ms), when known. */
	readonly end: number | null;
	readonly durationMs: number | null;
	readonly error: boolean;
	/** Its searchable text, lowercased. */
	readonly search: string;
};

/** One row of the ledger. */
export type Row =
	| (RowCommon & { readonly kind: "system"; readonly message: SystemStep; readonly initial: boolean })
	| (RowCommon & { readonly kind: "user"; readonly message: UserStep })
	| (RowCommon & { readonly kind: "assistant"; readonly message: AssistantStep; readonly request: number })
	| (RowCommon & {
			readonly kind: "tool";
			/** The result, or `null` while the call has none yet. */
			readonly message: ToolResultStep | null;
			readonly call: StepCall | null;
			readonly request: number;
			readonly running: boolean;
			readonly subcalls: readonly NestedCall[];
	  })
	| (RowCommon & {
			readonly kind: "subtool";
			readonly call: NestedCall;
			readonly parent: string;
			readonly request: number;
	  })
	| (RowCommon & { readonly kind: "compacted"; readonly marker: "compaction" | "reset" })
	| (RowCommon & { readonly kind: "context"; readonly entryKind: string });

/** Sums over a turn or the whole ledger. */
export type Totals = {
	readonly modelCalls: number;
	readonly toolCalls: number;
	readonly errors: number;
	readonly input: number;
	readonly output: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
	readonly reasoning: number;
	readonly cost: number;
};

/** Totals of nothing. */
export const NO_TOTALS: Totals = {
	modelCalls: 0,
	toolCalls: 0,
	errors: 0,
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
	reasoning: 0,
	cost: 0,
};

/** One turn: the rows from a user input (or the start) up to the next. */
export type Turn = {
	readonly number: number;
	readonly rows: readonly Row[];
	readonly start: number | null;
	readonly end: number | null;
	readonly error: boolean;
	readonly requests: readonly number[];
	readonly totals: Totals;
};

/** A conversation's whole ledger. */
export type Ledger = {
	readonly turns: readonly Turn[];
	readonly rows: readonly Row[];
	readonly totals: Totals;
};

/** Durable's entry kinds that move the context's head. */
const COMPACTION = "pi.compaction";
const RESET = "pi.reset";

/** `steps` (oldest first) as a ledger (see the file's head). */
export function ledgerOf(steps: readonly Step[]): Ledger {
	const rows: Row[] = [];
	const turnRows: Row[][] = [];
	let seenUser = false;
	let request = 0;
	let systemSeen = false;
	const callsById = new Map<string, StepCall>();
	const pending = new Map<string, { call: StepCall; entry: number; at: number; request: number; turn: number }>();
	const newTurn = (): number => {
		turnRows.push([]);
		return turnRows.length;
	};
	const currentTurn = (): number => (turnRows.length === 0 ? newTurn() : turnRows.length);
	const push = (row: Row): void => {
		rows.push(row);
		turnRows[row.turn - 1]!.push(row);
	};

	for (const step of steps) {
		if (step.kind === COMPACTION || step.kind === RESET) {
			const marker = step.kind === COMPACTION ? "compaction" : "reset";
			const at = step.messages[0]?.at ?? null;
			push({
				id: `${step.entry}`,
				kind: "compacted",
				entry: step.entry,
				messageIndex: null,
				turn: currentTurn(),
				at,
				end: at,
				durationMs: null,
				error: false,
				marker,
				search: `compacted ${marker}`,
			});
			continue;
		}
		if (step.messages.length === 0) {
			push({
				id: `${step.entry}`,
				kind: "context",
				entry: step.entry,
				messageIndex: null,
				turn: currentTurn(),
				at: null,
				end: null,
				durationMs: null,
				error: false,
				entryKind: step.kind,
				search: step.kind.toLowerCase(),
			});
			continue;
		}
		step.messages.forEach((message, index) => {
			const id = `${step.entry}:${index}`;
			switch (message.role) {
				case "system": {
					const initial = !systemSeen;
					systemSeen = true;
					push({
						id,
						kind: "system",
						entry: step.entry,
						messageIndex: index,
						turn: currentTurn(),
						at: message.at,
						end: message.at,
						durationMs: null,
						error: false,
						message,
						initial,
						search: [
							"system",
							initial ? "initial system prompt" : "",
							message.preview,
							...message.sections,
							...message.removed,
							...message.toolsAdded,
							...message.toolsRemoved,
						]
							.join(" ")
							.toLowerCase(),
					});
					return;
				}
				case "user": {
					if (seenUser) newTurn();
					seenUser = true;
					const turn = currentTurn();
					push({
						id,
						kind: "user",
						entry: step.entry,
						messageIndex: index,
						turn,
						at: message.at,
						end: message.at,
						durationMs: null,
						error: false,
						message,
						search: `user ${message.preview}`.toLowerCase(),
					});
					return;
				}
				case "assistant": {
					const turn = currentTurn();
					request += 1;
					const end = message.at + (message.durationMs ?? 0);
					const error = message.stopReason === "error" || message.errorMessage !== null;
					push({
						id,
						kind: "assistant",
						entry: step.entry,
						messageIndex: index,
						turn,
						at: message.at,
						end,
						durationMs: message.durationMs,
						error,
						message,
						request,
						search: [
							"assistant",
							message.preview,
							message.thinking,
							message.model,
							message.provider,
							message.errorMessage ?? "",
							...message.calls.map((call) => `${call.name} ${call.args}`),
						]
							.join(" ")
							.toLowerCase(),
					});
					for (const call of message.calls) {
						callsById.set(call.id, call);
						pending.set(call.id, { call, entry: step.entry, at: end, request, turn });
					}
					return;
				}
				case "toolResult": {
					const turn = currentTurn();
					const info = pending.get(message.call);
					pending.delete(message.call);
					const call = info?.call ?? callsById.get(message.call) ?? null;
					const end = message.at;
					const start = message.at - (message.durationMs ?? 0);
					const rowRequest = info?.request ?? request;
					push({
						id,
						kind: "tool",
						entry: step.entry,
						messageIndex: index,
						turn,
						at: start,
						end,
						durationMs: message.durationMs,
						error: message.isError,
						message,
						call,
						request: rowRequest,
						running: false,
						subcalls: message.nested,
						search: [
							"tool",
							message.tool,
							call?.args ?? "",
							message.preview,
							...message.nested.map((nested) => `${nested.name} ${nested.args ?? ""}`),
						]
							.join(" ")
							.toLowerCase(),
					});
					let from = start;
					message.nested.forEach((nested, sub) => {
						const nestedEnd = from + (nested.durationMs ?? 0);
						push({
							id: `${id}:n${sub}`,
							kind: "subtool",
							entry: step.entry,
							messageIndex: index,
							turn,
							at: from,
							end: nestedEnd,
							durationMs: nested.durationMs,
							error: nested.status === "error",
							call: nested,
							parent: id,
							request: rowRequest,
							search: `subtool ${nested.name} ${nested.args ?? ""} ${nested.error ?? ""}`.toLowerCase(),
						});
						from = nestedEnd;
					});
					return;
				}
			}
		});
	}
	// A call with no result yet: still running, or the run stopped before it answered.
	for (const info of pending.values()) {
		push({
			id: `pending:${info.call.id}`,
			kind: "tool",
			entry: info.entry,
			messageIndex: null,
			turn: info.turn,
			at: info.at,
			end: null,
			durationMs: null,
			error: false,
			message: null,
			call: info.call,
			request: info.request,
			running: true,
			subcalls: [],
			search: `tool ${info.call.name} ${info.call.args} running`.toLowerCase(),
		});
	}
	const turns: Turn[] = turnRows.map((list, index) => {
		let start: number | null = null;
		let end: number | null = null;
		let error = false;
		let totals = NO_TOTALS;
		const requests: number[] = [];
		for (const row of list) {
			if (row.at !== null && (start === null || row.at < start)) start = row.at;
			const rowEnd = row.end ?? row.at;
			if (rowEnd !== null && (end === null || rowEnd > end)) end = rowEnd;
			if (row.error) error = true;
			if (row.kind === "assistant") {
				requests.push(row.request);
				totals = plusModel(totals, row.message.usage, row.error);
			} else if (row.kind === "tool") {
				totals = { ...totals, toolCalls: totals.toolCalls + 1, errors: totals.errors + (row.error ? 1 : 0) };
			}
		}
		return { number: index + 1, rows: list, start, end, error, requests, totals };
	});
	const totals = turns.reduce<Totals>((sum, turn) => plusTotals(sum, turn.totals), NO_TOTALS);
	return { turns, rows, totals };
}

/** `totals` with one model call of `usage` added. */
function plusModel(totals: Totals, usage: Usage, error: boolean): Totals {
	return {
		...totals,
		modelCalls: totals.modelCalls + 1,
		errors: totals.errors + (error ? 1 : 0),
		input: totals.input + usage.input,
		output: totals.output + usage.output,
		cacheRead: totals.cacheRead + usage.cacheRead,
		cacheWrite: totals.cacheWrite + usage.cacheWrite,
		reasoning: totals.reasoning + (usage.reasoning ?? 0),
		cost: totals.cost + usage.cost,
	};
}

/** Two totals added. */
function plusTotals(a: Totals, b: Totals): Totals {
	return {
		modelCalls: a.modelCalls + b.modelCalls,
		toolCalls: a.toolCalls + b.toolCalls,
		errors: a.errors + b.errors,
		input: a.input + b.input,
		output: a.output + b.output,
		cacheRead: a.cacheRead + b.cacheRead,
		cacheWrite: a.cacheWrite + b.cacheWrite,
		reasoning: a.reasoning + b.reasoning,
		cost: a.cost + b.cost,
	};
}

/** Which rows the ledger folds away. */
export type Collapse = {
	/** Turns shown as one summary row. */
	readonly turns: ReadonlySet<number>;
	/** Requests whose tool calls fold under their assistant row. */
	readonly calls: ReadonlySet<number>;
	/** Tool rows whose subcalls fold under them. */
	readonly subcalls: ReadonlySet<string>;
};

/** One line of the ledger as drawn. */
export type DisplayItem =
	| { readonly type: "row"; readonly row: Row; readonly turnStart: boolean; readonly turnEnd: boolean }
	| { readonly type: "turnSummary"; readonly turn: Turn }
	| { readonly type: "callsSummary"; readonly row: Row & { kind: "assistant" }; readonly count: number }
	| { readonly type: "subcallsSummary"; readonly row: Row & { kind: "tool" }; readonly count: number };

/** The ledger's lines, with the folded ones summarized. */
export function displayOf(ledger: Ledger, collapse: Collapse): DisplayItem[] {
	const items: DisplayItem[] = [];
	for (const turn of ledger.turns) {
		if (collapse.turns.has(turn.number)) {
			items.push({ type: "turnSummary", turn });
			continue;
		}
		const raw: DisplayItem[] = [];
		// Requests of this turn whose calls are folded: only requests that made calls fold. Every tool row of a folded
		// request hides, also one whose result arrived after a later assistant response.
		const foldedRequests = new Set(
			turn.rows.flatMap((row) =>
				row.kind === "assistant" && row.message.calls.length > 0 && collapse.calls.has(row.request)
					? [row.request]
					: [],
			),
		);
		let foldedSubcalls: string | null = null;
		for (const row of turn.rows) {
			if (row.kind === "assistant") {
				raw.push({ type: "row", row, turnStart: false, turnEnd: false });
				if (foldedRequests.has(row.request))
					raw.push({ type: "callsSummary", row, count: row.message.calls.length });
				foldedSubcalls = null;
				continue;
			}
			if (row.kind === "tool") {
				if (foldedRequests.has(row.request)) continue;
				raw.push({ type: "row", row, turnStart: false, turnEnd: false });
				foldedSubcalls = collapse.subcalls.has(row.id) && row.subcalls.length > 0 ? row.id : null;
				if (foldedSubcalls !== null) raw.push({ type: "subcallsSummary", row, count: row.subcalls.length });
				continue;
			}
			if (row.kind === "subtool") {
				if (foldedRequests.has(row.request)) continue;
				if (foldedSubcalls !== null && row.parent === foldedSubcalls) continue;
				raw.push({ type: "row", row, turnStart: false, turnEnd: false });
				continue;
			}
			raw.push({ type: "row", row, turnStart: false, turnEnd: false });
		}
		const rowAt = raw.flatMap((item, index) => (item.type === "row" ? [index] : []));
		const first = rowAt[0];
		const last = rowAt[rowAt.length - 1];
		for (const [index, item] of raw.entries()) {
			if (item.type === "row") items.push({ ...item, turnStart: index === first, turnEnd: index === last });
			else items.push(item);
		}
	}
	return items;
}

/** The rows a display shows (the lines that are rows). */
export function visibleRows(items: readonly DisplayItem[]): Row[] {
	const rows: Row[] = [];
	for (const item of items) if (item.type === "row") rows.push(item.row);
	return rows;
}

/** The timeline's lanes: inputs and prompt changes, model responses, tools. */
export type Lane = 0 | 1 | 2;

/** One row placed on the timeline. */
export type TimelineSpan = {
	readonly rowId: string;
	readonly kind: RowKind;
	readonly error: boolean;
	readonly lane: Lane;
	readonly start: number;
	readonly end: number;
	readonly row: Row;
};

/** A turn's first place on the timeline. */
export type TimelineBoundary = { readonly turn: number; readonly at: number };

/** The timeline's domain and spans. */
export type TimelineModel = {
	readonly start: number;
	readonly end: number;
	readonly spans: readonly TimelineSpan[];
	readonly boundaries: readonly TimelineBoundary[];
	/** Whether the domain is recorded time (`true`) or sequence positions (`false`). */
	readonly timed: boolean;
};

/** The lane a kind stands on. */
export function laneOf(kind: RowKind): Lane {
	if (kind === "tool" || kind === "subtool") return 2;
	if (kind === "assistant") return 1;
	return 0;
}

/**
 * The visible rows as a timeline: sequence positions (each row one unit) by default, or recorded time (each row from
 * its start for its duration) when `actualDuration`.
 */
export function timelineOf(items: readonly DisplayItem[], actualDuration: boolean): TimelineModel | null {
	const rows = visibleRows(items);
	if (rows.length === 0) return null;
	if (!actualDuration) {
		const spans = rows.map((row, index) => ({
			rowId: row.id,
			kind: row.kind,
			error: row.error,
			lane: laneOf(row.kind),
			start: index,
			end: index + 1,
			row,
		}));
		const boundaries: TimelineBoundary[] = [];
		let previous = 0;
		rows.forEach((row, index) => {
			if (row.turn !== previous) {
				boundaries.push({ turn: row.turn, at: index });
				previous = row.turn;
			}
		});
		return { start: 0, end: rows.length, spans, boundaries, timed: false };
	}
	const timed = rows.filter((row) => row.at !== null);
	if (timed.length === 0) return null;
	let start = Number.POSITIVE_INFINITY;
	let end = Number.NEGATIVE_INFINITY;
	for (const row of timed) {
		const at = row.at!;
		const rowEnd = Math.max(row.end ?? at, at);
		if (at < start) start = at;
		if (rowEnd > end) end = rowEnd;
	}
	if (!(end > start)) end = start + 1;
	const spans = timed.map((row) => {
		const at = row.at!;
		return {
			rowId: row.id,
			kind: row.kind,
			error: row.error,
			lane: laneOf(row.kind),
			start: at,
			end: Math.max(row.end ?? at, at),
			row,
		};
	});
	const boundaries: TimelineBoundary[] = [];
	let previous = 0;
	for (const row of timed) {
		if (row.turn !== previous) {
			boundaries.push({ turn: row.turn, at: row.at! });
			previous = row.turn;
		}
	}
	return { start, end, spans, boundaries, timed: true };
}

/** A row's span of recorded time, when it has one. */
export function rowRange(row: Row): { readonly start: number; readonly end: number } | null {
	if (row.at === null) return null;
	return { start: row.at, end: Math.max(row.end ?? row.at, row.at) };
}

/** Whether a row's recorded time overlaps `range` (inclusive). */
export function inRange(row: Row, range: { readonly start: number; readonly end: number }): boolean {
	const span = rowRange(row);
	if (span === null) return false;
	return span.start <= range.end && span.end >= range.start;
}

/** The tag text of a row's kind. */
export function kindLabel(kind: RowKind, t: Words): string {
	switch (kind) {
		case "system":
			return t("kindSystem");
		case "user":
			return t("kindUser");
		case "assistant":
			return t("kindAssistant");
		case "tool":
			return t("kindTool");
		case "subtool":
			return t("kindSubtool");
		case "compacted":
			return t("kindCompacted");
		case "context":
			return t("kindContext");
	}
}

/** A row's preview text for the ledger's content cell. */
export function rowText(row: Row, t: Words): string {
	switch (row.kind) {
		case "system": {
			if (row.initial) return t("initialSystemPrompt");
			const { sections, removed, toolsAdded, toolsRemoved, preview } = row.message;
			if (sections.length > 0 || removed.length > 0 || toolsAdded.length > 0 || toolsRemoved.length > 0)
				return t("promptChanged", sections, removed, toolsAdded.length, toolsRemoved.length);
			return preview === "" ? t("promptChanged", [], [], 0, 0) : preview;
		}
		case "user":
			return row.message.preview === "" ? (row.message.images > 0 ? t("imageOnly") : "—") : row.message.preview;
		case "assistant": {
			if (row.message.preview !== "") return row.message.preview;
			if (row.message.calls.length > 0)
				return row.message.calls.map((call) => `${call.name}${call.args === "{}" ? "" : call.args}`).join(" · ");
			if (row.message.errorMessage !== null) return row.message.errorMessage;
			if (row.message.thinkingChars > 0) return t("thinkingOnly");
			return "—";
		}
		case "tool": {
			const head =
				row.call === null ? (row.message?.tool ?? t("kindTool")) : `${row.call.name}${compactArgs(row.call.args)}`;
			const result = row.running || row.message === null ? t("running") : row.message.preview;
			return `${head} → ${result}`;
		}
		case "subtool": {
			const status =
				row.call.status === "ok"
					? t("subCallStatusOk")
					: row.call.status === "error"
						? t("subCallStatusError", row.call.error)
						: t("subCallStatusUnfinished");
			return `${row.call.name}${row.call.args === null ? "" : compactArgs(row.call.args)} → ${status}`;
		}
		case "compacted":
			return row.marker === "compaction" ? t("compacted") : t("reset");
		case "context":
			return row.entryKind;
	}
}

/** Tool arguments as the ledger shows them: `{...}` kept, an empty object left out. */
function compactArgs(args: string): string {
	return args === "{}" || args === "" ? "" : args;
}

/** Whether a row's text or kind matches `query` (already lowercased and trimmed; empty matches everything). */
export function matchesQuery(row: Row, query: string): boolean {
	if (query === "") return true;
	return row.search.includes(query);
}

/** The searchable text of a display item. */
export function itemSearch(item: DisplayItem): string {
	switch (item.type) {
		case "row":
			return item.row.search;
		case "turnSummary":
			return item.turn.rows.map((row) => row.search).join(" ");
		case "callsSummary":
			return `${item.row.search} tool calls`;
		case "subcallsSummary":
			return `${item.row.search} subcalls`;
	}
}
