// The Trajectory pane, a side entry of a session view: one conversation's runs as a timeline overview over a
// turn-aware ledger, with a record inspector. It holds the session's `TrajectoryRead` on its worker (holding it starts
// the worker, as opening the session does) and reads a page of steps at a time, again whenever Durable's live task
// graph settles after a change, so a running agent's trajectory grows as it works.

import { Dropdown, Text } from "@earendil-works/elanor-react";
import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ErrorLine, NotAvailable, useAction, useHeld, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Debug, type Loaded, pageOf, useLoad, useTick } from "./loads.ts";
import { messages } from "./messages.ts";
import { type Collapse, type DisplayItem, displayOf, type Ledger, ledgerOf, type Row, timelineOf } from "./model.ts";
import { type Step, type StepsPage, type ToolCatalog, TrajectoryRead } from "./own.ts";
import styles from "./trajectory.module.css";
import { RecordDetails } from "./trajectory-details.tsx";
import { TrajectoryTable } from "./trajectory-table.tsx";
import { type Domain, TrajectoryTimeline } from "./trajectory-timeline.tsx";
import { TrajectoryToolbar } from "./trajectory-toolbar.tsx";

/** The Trajectory pane for session `session`, bound to `conversation`; keyed by the session. */
export function TrajectoryPaneView({ session, conversation }: SidePartProps<undefined>) {
	return <TrajectoryBound key={session} session={session} bound={conversation} />;
}

/** What the pane reads of the session's worker: the live task graph, which moves its tick. */
const READ = ["tasks"] as const;

/** The pane of one session: its `TrajectoryRead`, or why it can't be held. */
function TrajectoryBound({ session, bound }: { readonly session: SessionId; readonly bound: ConversationKey }) {
	const { t } = useMessages(messages);
	const hold = useHeld(TrajectoryRead, { session }, READ);
	switch (hold.kind) {
		case "loading":
			return <Text className={styles.faded}>{t("loading")}</Text>;
		case "unavailable":
			return (
				<div className={styles.pane} data-trajectory-refused="">
					<div className={styles.empty}>
						<NotAvailable />
						<p className={styles.note}>{hold.why ?? t("noAccess")}</p>
					</div>
				</div>
			);
		case "failed":
			return <ErrorLine text={hold.error} />;
		case "ready": {
			const debug = hold.held.can.configure;
			if (debug === undefined) return <p className={styles.note}>{t("noAccess")}</p>;
			return <Trajectory bound={bound} debug={debug} session={session} tasks={hold.held.data.tasks} />;
		}
	}
}

/** The pane's tick and the conversation it shows (the one picked, else the one the view is bound to). */
function Trajectory({
	session,
	bound,
	debug,
	tasks,
}: {
	readonly session: SessionId;
	readonly bound: ConversationKey;
	readonly debug: Debug;
	readonly tasks: unknown;
}) {
	const [refresh, setRefresh] = useState(0);
	const tick = useTick(tasks, refresh);
	// The conversation picked in the toolbar, kept only while the view is still bound to the same one.
	const [picked, setPicked] = useState<{ bound: ConversationKey; conversation: ConversationKey } | undefined>(
		undefined,
	);
	const conversation = picked !== undefined && picked.bound === bound ? picked.conversation : bound;
	return (
		<ConversationTrajectory
			conversation={conversation}
			debug={debug}
			key={conversation}
			onPick={(next) => setPicked({ bound, conversation: next })}
			onRefresh={() => setRefresh((n) => n + 1)}
			session={session}
			tick={tick}
		/>
	);
}

/** A page of steps loaded for the conversation. */
type Steps = { readonly steps: readonly Step[]; readonly more: boolean };

const EMPTY_STEPS: readonly Step[] = [];
const EMPTY_NUMBERS: ReadonlySet<number> = new Set();
const EMPTY_STRINGS: ReadonlySet<string> = new Set();

/** One conversation's trajectory: its steps, its ledger, its timeline and its inspector. */
function ConversationTrajectory({
	session,
	conversation,
	onPick,
	debug,
	tick,
	onRefresh,
}: {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly onPick: (conversation: ConversationKey) => void;
	readonly debug: Debug;
	readonly tick: number;
	readonly onRefresh: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(debug);
	const earlier = useAction(debug);
	const [loaded, setLoaded] = useState<Loaded<Steps> | undefined>(undefined);
	const [loadingEarlier, setLoadingEarlier] = useState(false);
	// What the next refresh merges into, read when it lands (a refresh and an earlier page may be out together).
	const known = useRef<Loaded<Steps> | undefined>(undefined);
	// Stable: it writes a ref and a state setter only, so the effect below need not depend on it.
	const keep = useCallback((next: Loaded<Steps>) => {
		known.current = next;
		setLoaded(next);
	}, []);
	useEffect(() => {
		let current = true;
		// `tick` reloads: read so the effect depends on it.
		void tick;
		void action
			.overlap((ctx) => newestSince(debug, conversation, known.current?.value?.steps.at(-1)?.entry ?? 0, ctx))
			.then((answer) => {
				if (current && answer.kind === "done")
					keep({ value: merged(known.current?.value, answer.value), error: undefined });
			});
		return () => {
			current = false;
		};
	}, [debug, conversation, tick, action.overlap, keep]);
	const loadEarlier = async (): Promise<void> => {
		const first = known.current?.value?.steps[0]?.entry;
		setLoadingEarlier(true);
		try {
			const answer = await earlier.run((ctx) => pageOf(debug, conversation, first, ctx));
			if (answer.kind === "done" && known.current?.value !== undefined)
				keep({
					value: { steps: [...answer.value.steps, ...known.current.value.steps], more: answer.value.more },
					error: undefined,
				});
		} finally {
			setLoadingEarlier(false);
		}
	};
	const loadCatalog = useCallback(
		async (d: Debug, ctx: Context): Promise<ToolCatalog> => (await d.tools({ conversation }, ctx)) as ToolCatalog,
		[conversation],
	);
	const catalog = useLoad(debug, loadCatalog, tick);

	// The view's own state.
	const [actualDuration, setActualDuration] = useState(false);
	const [collapsedTurns, setCollapsedTurns] = useState<ReadonlySet<number>>(EMPTY_NUMBERS);
	const [collapsedCalls, setCollapsedCalls] = useState<ReadonlySet<number>>(EMPTY_NUMBERS);
	const [collapsedSubcalls, setCollapsedSubcalls] = useState<ReadonlySet<string>>(EMPTY_STRINGS);
	const [query, setQuery] = useState("");
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [range, setRange] = useState<Domain | null>(null);
	const [view, setView] = useState<Domain | null>(null);

	const steps = loaded?.value?.steps ?? EMPTY_STEPS;
	const ledger: Ledger = useMemo(() => ledgerOf(steps), [steps]);
	const collapse = useMemo<Collapse>(
		() => ({ turns: collapsedTurns, calls: collapsedCalls, subcalls: collapsedSubcalls }),
		[collapsedTurns, collapsedCalls, collapsedSubcalls],
	);
	const items: DisplayItem[] = useMemo(() => displayOf(ledger, collapse), [ledger, collapse]);
	const timeline = useMemo(() => timelineOf(items, actualDuration), [items, actualDuration]);
	const queryNorm = query.trim().toLowerCase();
	const selectedRow: Row | null = useMemo(
		() => ledger.rows.find((row) => row.id === selectedId) ?? null,
		[ledger, selectedId],
	);
	const requestsWithCalls = useMemo(
		() =>
			ledger.rows.flatMap((row) => (row.kind === "assistant" && row.message.calls.length > 0 ? [row.request] : [])),
		[ledger],
	);
	const toolsWithSubcalls = useMemo(
		() => ledger.rows.flatMap((row) => (row.kind === "tool" && row.subcalls.length > 0 ? [row.id] : [])),
		[ledger],
	);
	const allTurnsCollapsed = ledger.turns.length > 0 && ledger.turns.every((turn) => collapsedTurns.has(turn.number));
	const allCallsCollapsed =
		requestsWithCalls.length > 0 && requestsWithCalls.every((request) => collapsedCalls.has(request));
	const allSubcallsCollapsed =
		toolsWithSubcalls.length > 0 && toolsWithSubcalls.every((id) => collapsedSubcalls.has(id));

	const toggleTurns = useCallback(() => {
		setCollapsedTurns((before) =>
			ledger.turns.length > 0 && ledger.turns.every((turn) => before.has(turn.number))
				? new Set()
				: new Set(ledger.turns.map((turn) => turn.number)),
		);
	}, [ledger]);
	const toggleCalls = useCallback(() => {
		setCollapsedCalls((before) =>
			requestsWithCalls.length > 0 && requestsWithCalls.every((request) => before.has(request))
				? new Set()
				: new Set(requestsWithCalls),
		);
	}, [requestsWithCalls]);
	const toggleSubcalls = useCallback(() => {
		setCollapsedSubcalls((before) =>
			toolsWithSubcalls.length > 0 && toolsWithSubcalls.every((id) => before.has(id))
				? new Set()
				: new Set(toolsWithSubcalls),
		);
	}, [toolsWithSubcalls]);
	const expandTurn = useCallback((turn: number) => {
		setCollapsedTurns((before) => {
			const next = new Set(before);
			next.delete(turn);
			return next;
		});
	}, []);
	const expandCalls = useCallback((request: number) => {
		setCollapsedCalls((before) => {
			const next = new Set(before);
			next.delete(request);
			return next;
		});
	}, []);
	const expandSubcalls = useCallback((id: string) => {
		setCollapsedSubcalls((before) => {
			const next = new Set(before);
			next.delete(id);
			return next;
		});
	}, []);
	const onView = useCallback((next: Domain | null) => setView(next), []);
	const onSelection = useCallback((next: Domain | null) => setRange(next), []);
	const onSelect = useCallback((id: string) => setSelectedId(id), []);
	const onDuration = useCallback((next: boolean) => {
		setActualDuration(next);
		setRange(null);
		setView(null);
	}, []);

	if (loaded === undefined) {
		return (
			<div className={styles.pane} data-trajectory-pane="">
				{action.error === undefined ? (
					<Text className={styles.faded}>{t("loading")}</Text>
				) : (
					<ErrorLine text={action.error} />
				)}
			</div>
		);
	}
	return (
		<div className={styles.pane} data-trajectory-pane="">
			<TrajectoryToolbar
				actualDuration={actualDuration}
				allCallsCollapsed={allCallsCollapsed}
				allSubcallsCollapsed={allSubcallsCollapsed}
				allTurnsCollapsed={allTurnsCollapsed}
				onActualDuration={onDuration}
				onQuery={setQuery}
				onRefresh={onRefresh}
				onToggleCalls={toggleCalls}
				onToggleSubcalls={toggleSubcalls}
				onToggleTurns={toggleTurns}
				query={query}
			>
				<ConversationPicker onPick={onPick} session={session} value={conversation} />
			</TrajectoryToolbar>
			{action.error !== undefined && (
				<div className={styles.errorBar}>
					<ErrorLine text={action.error} />
				</div>
			)}
			{items.length === 0 ? (
				<p className={styles.note}>{t("noEntries")}</p>
			) : (
				<>
					<TrajectoryTimeline
						onSelect={onSelect}
						onSelection={onSelection}
						onView={onView}
						query={queryNorm}
						selectedId={selectedId}
						selection={range}
						timeline={timeline}
						view={view}
					/>
					<div className={styles.split}>
						<TrajectoryTable
							earlierError={earlier.error}
							items={items}
							loadingEarlier={loadingEarlier}
							more={loaded.value?.more ?? false}
							onExpandCalls={expandCalls}
							onExpandSubcalls={expandSubcalls}
							onExpandTurn={expandTurn}
							onLoadEarlier={() => void loadEarlier()}
							onSelect={onSelect}
							query={queryNorm}
							range={range}
							selectedId={selectedId}
						/>
						{selectedRow !== null && (
							<RecordDetails
								catalog={catalog.value}
								catalogError={catalog.error}
								conversation={conversation}
								debug={debug}
								key={selectedRow.id}
								onClose={() => setSelectedId(null)}
								row={selectedRow}
							/>
						)}
					</div>
				</>
			)}
		</div>
	);
}

/** The newest steps after entry `after`, every page back to it (all of them for `0`'s first page only). */
async function newestSince(
	debug: Debug,
	conversation: ConversationKey,
	after: number,
	context: Context,
): Promise<Steps> {
	let steps: Step[] = [];
	let before: number | undefined;
	for (;;) {
		const page: StepsPage = await pageOf(debug, conversation, before, context);
		steps = [...page.steps, ...steps];
		const oldest = page.steps[0]?.entry;
		if (after === 0 || !page.more || oldest === undefined || oldest <= after + 1) return { steps, more: page.more };
		before = oldest;
	}
}

/** `fresh` (the newest steps) after the steps of `known` older than them. */
function merged(known: Steps | undefined, fresh: Steps): Steps {
	if (known === undefined || known.steps.length === 0) return fresh;
	const from = fresh.steps[0]?.entry ?? Number.POSITIVE_INFINITY;
	return { steps: [...known.steps.filter((step) => step.entry < from), ...fresh.steps], more: known.more };
}

/** What the picker reads of the session's agent thing: its conversations, as the worker reported them. */
const AGENT_READ = ["main", "conversations"] as const;

/** The conversation picker: the session's conversations as its agent thing lists them, the main one first. */
function ConversationPicker({
	session,
	value,
	onPick,
}: {
	readonly session: SessionId;
	readonly value: ConversationKey;
	readonly onPick: (conversation: ConversationKey) => void;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const agent = useSessionAgent(session, AGENT_READ);
	const rows = agent.kind === "ready" ? agent.held.data.conversations.rows : [];
	const main = agent.kind === "ready" ? agent.held.data.main : undefined;
	const items = rows
		.map((row) => ({
			value: row.conversation,
			label: t("conversationName", row.conversation === main ? t("main") : row.name, row.conversation),
		}))
		.sort((a, b) => (a.value === main ? -1 : b.value === main ? 1 : 0));
	if (!items.some((item) => item.value === value)) items.push({ value, label: value });
	return (
		<Dropdown.Root<string>
			items={items}
			onOpenChange={popup.onOpenChange}
			onValueChange={(next) => {
				if (next !== null && next !== value) onPick(next as ConversationKey);
			}}
			open={popup.open}
			value={value}
		>
			<Dropdown.Trigger aria-label={t("conversation")} data-trajectory-conversation="">
				<Dropdown.Value />
				<Dropdown.Icon />
			</Dropdown.Trigger>
			<Dropdown.Portal>
				<Dropdown.Positioner>
					<Dropdown.Popup>
						<Dropdown.List>
							{items.map((item) => (
								<Dropdown.Item key={item.value} value={item.value}>
									<Dropdown.ItemText>{item.label}</Dropdown.ItemText>
									<Dropdown.ItemIndicator />
								</Dropdown.Item>
							))}
						</Dropdown.List>
					</Dropdown.Popup>
				</Dropdown.Positioner>
			</Dropdown.Portal>
		</Dropdown.Root>
	);
}
