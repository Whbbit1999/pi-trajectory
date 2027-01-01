// The Trajectory pane's ledger: a turn-aware table of the conversation's records — system prompts, user inputs, model
// requests and tool calls (with the subcalls under them) — with folded turns, calls and subcalls as summary rows, and
// rows outside the timeline's selection or the search dimmed.

import { ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type KeyboardEvent, useEffect, useRef } from "react";
import { messages } from "./messages.ts";
import { type DisplayItem, inRange, itemSearch, kindLabel, type Row, type RowKind, rowText } from "./model.ts";
import styles from "./trajectory.module.css";

/** What the ledger shows and how it reports the person's actions. */
export type TrajectoryTableProps = {
	readonly items: readonly DisplayItem[];
	readonly selectedId: string | null;
	readonly onSelect: (rowId: string) => void;
	/** The search query, lowercased and trimmed (empty: no search). */
	readonly query: string;
	/** The timeline's selected interval, `null` for none. */
	readonly range: { readonly start: number; readonly end: number } | null;
	/** Whether older entries exist to load. */
	readonly more: boolean;
	readonly loadingEarlier: boolean;
	readonly earlierError: string | undefined;
	readonly onLoadEarlier: () => void;
	readonly onExpandTurn: (turn: number) => void;
	readonly onExpandCalls: (request: number) => void;
	readonly onExpandSubcalls: (rowId: string) => void;
};

/** The ledger. */
export function TrajectoryTable({
	items,
	selectedId,
	onSelect,
	query,
	range,
	more,
	loadingEarlier,
	earlierError,
	onLoadEarlier,
	onExpandTurn,
	onExpandCalls,
	onExpandSubcalls,
}: TrajectoryTableProps) {
	const { t } = useMessages(messages);
	const paneRef = useRef<HTMLDivElement>(null);
	// A row selected from the timeline (or a summary's expansion) scrolls into view when it is not already on screen.
	useEffect(() => {
		if (selectedId === null) return;
		const pane = paneRef.current;
		if (pane === null) return;
		for (const row of pane.querySelectorAll<HTMLTableRowElement>("tr[data-row-id]")) {
			if (row.dataset.rowId === selectedId) {
				row.scrollIntoView({ block: "nearest" });
				return;
			}
		}
	}, [selectedId]);
	const activate = (event: KeyboardEvent<HTMLTableRowElement>, action: () => void): void => {
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			action();
		}
	};
	return (
		<div className={styles.tablePane} ref={paneRef}>
			<table className={styles.table} aria-label={t("title")}>
				<colgroup>
					<col className={styles.eventColumn} />
					<col />
				</colgroup>
				<thead>
					<tr>
						<th className={styles.eventHeader} scope="col">
							{t("colEvent")}
						</th>
						<th scope="col">{t("colContent")}</th>
					</tr>
				</thead>
				<tbody>
					{more && (
						<tr className={styles.loadRow}>
							<td colSpan={2}>
								<button
									type="button"
									className={styles.loadEarlier}
									disabled={loadingEarlier}
									onClick={onLoadEarlier}
								>
									{loadingEarlier ? t("loading") : t("loadEarlier")}
								</button>
								<ErrorLine text={earlierError} />
							</td>
						</tr>
					)}
					{items.map((item) => {
						if (item.type === "turnSummary") {
							const first = item.turn.rows[0];
							const kind = first?.kind ?? "context";
							const preview = first === undefined ? "" : rowText(first, t);
							const duration =
								item.turn.start !== null && item.turn.end !== null
									? t("durationMs", item.turn.end - item.turn.start)
									: "—";
							const summary = `${t("turnSummary", item.turn.rows.length, duration)}${preview === "" ? "" : ` · ${preview}`}`;
							const dim =
								(query !== "" && !itemSearch(item).includes(query)) ||
								(range !== null && !item.turn.rows.some((row) => inRange(row, range)));
							const expand = (): void => onExpandTurn(item.turn.number);
							return (
								<tr
									key={`turn:${item.turn.number}`}
									className={styles.summaryRow}
									data-collapsed-summary="turn"
									data-dim={dim || undefined}
									data-error={item.turn.error || undefined}
									tabIndex={0}
									onClick={expand}
									onKeyDown={(event) => activate(event, expand)}
								>
									<td className={styles.eventCell}>
										<span className={styles.turnRail} aria-hidden="true" />
										<span className={styles.turnLabel}>{t("turnShort", item.turn.number)}</span>
										<span className={styles.eventInner}>
											<span className={`${styles.kindTag} ${tagClass(kind)}`}>{kindLabel(kind, t)}</span>
										</span>
									</td>
									<td className={styles.contentCell}>
										<span className={styles.collapsedTurnContent}>
											<span className={styles.collapsedTurnEllipsis}>…</span>
											<span className={styles.contentText} data-selectable="">
												{summary}
											</span>
										</span>
									</td>
								</tr>
							);
						}
						if (item.type === "callsSummary") {
							const dim =
								(query !== "" && !itemSearch(item).includes(query)) ||
								(range !== null && !inRange(item.row, range));
							const expand = (): void => onExpandCalls(item.row.request);
							return (
								<tr
									key={`calls:${item.row.id}`}
									className={styles.summaryRow}
									data-collapsed-summary="assistant"
									data-dim={dim || undefined}
									tabIndex={0}
									onClick={expand}
									onKeyDown={(event) => activate(event, expand)}
								>
									<td className={styles.eventCell}>
										<span className={styles.turnRail} aria-hidden="true" />
										<span className={styles.eventInner}>
											<span className={`${styles.kindTag} ${styles.tagTool}`}>{kindLabel("tool", t)}</span>
										</span>
									</td>
									<td className={styles.contentCell}>
										<span className={styles.contentText} data-selectable="">
											▸ {t("toolCallsCount", item.count)}
										</span>
									</td>
								</tr>
							);
						}
						if (item.type === "subcallsSummary") {
							const dim =
								(query !== "" && !itemSearch(item).includes(query)) ||
								(range !== null && !inRange(item.row, range));
							const expand = (): void => onExpandSubcalls(item.row.id);
							return (
								<tr
									key={`subcalls:${item.row.id}`}
									className={styles.summaryRow}
									data-collapsed-summary="tool"
									data-dim={dim || undefined}
									tabIndex={0}
									onClick={expand}
									onKeyDown={(event) => activate(event, expand)}
								>
									<td className={styles.eventCell}>
										<span className={styles.turnRail} aria-hidden="true" />
										<span className={styles.eventInner}>
											<span className={`${styles.kindTag} ${styles.tagSubtool}`}>
												{kindLabel("subtool", t)}
											</span>
										</span>
									</td>
									<td className={styles.contentCell}>
										<span className={styles.contentText} data-selectable="">
											▸ {t("subCallsCount", item.count)}
										</span>
									</td>
								</tr>
							);
						}
						const row = item.row;
						const selected = row.id === selectedId;
						const dim =
							(query !== "" && !itemSearch(item).includes(query)) || (range !== null && !inRange(row, range));
						const select = (): void => onSelect(row.id);
						return (
							<tr
								key={row.id}
								className={styles.row}
								data-row-id={row.id}
								data-kind={row.kind}
								data-selected={selected || undefined}
								data-error={row.error || undefined}
								data-turn-start={item.turnStart || undefined}
								data-turn-end={item.turnEnd || undefined}
								data-dim={dim || undefined}
								tabIndex={0}
								onClick={select}
								onKeyDown={(event) => activate(event, select)}
							>
								<td className={styles.eventCell}>
									<span className={styles.turnRail} aria-hidden="true" />
									{selected && <span className={styles.selectionRail} aria-hidden="true" />}
									{item.turnStart && <span className={styles.turnLabel}>{t("turnShort", row.turn)}</span>}
									<span className={styles.eventInner}>
										{row.kind === "assistant" && (
											<button
												type="button"
												className={styles.requestButton}
												onClick={(event) => {
													event.stopPropagation();
													select();
												}}
											>
												{t("request", row.request)}
											</button>
										)}
										<span className={`${styles.kindTag} ${tagClass(row.kind)}`}>
											{kindLabel(row.kind, t)}
										</span>
									</span>
								</td>
								<td className={styles.contentCell}>
									{row.kind === "tool" || row.kind === "subtool" ? (
										<ToolText row={row} />
									) : (
										<span className={styles.contentText} data-selectable="">
											{rowText(row, t)}
										</span>
									)}
								</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);
}

/** A tool or subcall row's content: the call's name and arguments, an arrow, and the result or status. */
function ToolText({ row }: { readonly row: Row & { readonly kind: "tool" | "subtool" } }) {
	const { t } = useMessages(messages);
	if (row.kind === "subtool") {
		const status =
			row.call.status === "ok"
				? t("subCallStatusOk")
				: row.call.status === "error"
					? t("subCallStatusError", row.call.error)
					: t("subCallStatusUnfinished");
		return (
			<span className={styles.toolText} data-selectable="">
				<span className={styles.toolName}>{row.call.name}</span>
				{row.call.args !== null && row.call.args !== "{}" && (
					<span className={styles.toolArgs}>{row.call.args}</span>
				)}
				<span className={styles.arrow}> → </span>
				<span className={styles.resultPreview}>{status}</span>
			</span>
		);
	}
	const name = row.call?.name ?? row.message?.tool ?? t("kindTool");
	const args = row.call?.args ?? "";
	const result = row.running || row.message === null ? t("running") : row.message.preview;
	return (
		<span className={styles.toolText} data-selectable="">
			<span className={styles.toolName}>{name}</span>
			{args !== "" && args !== "{}" && <span className={styles.toolArgs}>{args}</span>}
			<span className={styles.arrow}> → </span>
			<span className={styles.resultPreview}>{result}</span>
		</span>
	);
}

/** The tag class of a kind. */
function tagClass(kind: RowKind): string {
	switch (kind) {
		case "user":
			return styles.tagUser;
		case "assistant":
			return styles.tagAssistant;
		case "tool":
			return styles.tagTool;
		case "subtool":
			return styles.tagSubtool;
		case "context":
			return styles.tagContext;
		case "system":
		case "compacted":
			return styles.tagSystem;
	}
}
