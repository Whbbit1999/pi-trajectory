// The Trajectory pane's sticky toolbar: the duration toggle, the whole-list fold controls, search, refresh and the
// conversation picker.

import { IconButton } from "@earendil-works/elanor-react";
import { RefreshIcon, SearchIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { messages } from "./messages.ts";
import styles from "./trajectory.module.css";

/** The toolbar's props. */
export type TrajectoryToolbarProps = {
	/** Whether timeline blocks use recorded durations instead of equal widths. */
	readonly actualDuration: boolean;
	readonly onActualDuration: (actualDuration: boolean) => void;
	readonly allTurnsCollapsed: boolean;
	readonly onToggleTurns: () => void;
	readonly allCallsCollapsed: boolean;
	readonly onToggleCalls: () => void;
	readonly allSubcallsCollapsed: boolean;
	readonly onToggleSubcalls: () => void;
	readonly query: string;
	readonly onQuery: (query: string) => void;
	readonly onRefresh: () => void;
	/** The conversation picker (and anything else at the toolbar's end). */
	readonly children?: ReactNode;
};

/** The sticky trajectory toolbar. */
export function TrajectoryToolbar({
	actualDuration,
	onActualDuration,
	allTurnsCollapsed,
	onToggleTurns,
	allCallsCollapsed,
	onToggleCalls,
	allSubcallsCollapsed,
	onToggleSubcalls,
	query,
	onQuery,
	onRefresh,
	children,
}: TrajectoryToolbarProps) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.toolbar} role="toolbar" aria-label={t("toolbarAria")}>
			<div className={styles.toolbarActions}>
				<button
					type="button"
					className={styles.toggle}
					aria-label={t("useActualDuration")}
					aria-pressed={actualDuration}
					title={actualDuration ? t("useEqualWidth") : t("useActualDuration")}
					onClick={() => onActualDuration(!actualDuration)}
				>
					<svg className={styles.toggleIcon} viewBox="0 0 16 16" fill="none" aria-hidden="true">
						<circle cx="8" cy="8" r="5.25" />
						<path d="M8 4.75V8l2.25 1.5" />
					</svg>
					{t("duration")}
				</button>
				<button
					type="button"
					className={styles.action}
					aria-label={allTurnsCollapsed ? t("expandTurns") : t("collapseTurns")}
					aria-pressed={allTurnsCollapsed}
					title={allTurnsCollapsed ? t("expandTurns") : t("collapseTurns")}
					onClick={onToggleTurns}
				>
					<span className={styles.actionIcon} aria-hidden="true">
						{allTurnsCollapsed ? "⊞" : "⊟"}
					</span>
					{t("turns")}
				</button>
				<button
					type="button"
					className={styles.action}
					aria-label={allCallsCollapsed ? t("expandCalls") : t("collapseCalls")}
					aria-pressed={allCallsCollapsed}
					title={allCallsCollapsed ? t("expandCalls") : t("collapseCalls")}
					onClick={onToggleCalls}
				>
					<span className={styles.actionIcon} aria-hidden="true">
						{allCallsCollapsed ? "⊞" : "⊟"}
					</span>
					{t("calls")}
				</button>
				<button
					type="button"
					className={styles.action}
					aria-label={allSubcallsCollapsed ? t("expandSubCalls") : t("collapseSubCalls")}
					aria-pressed={allSubcallsCollapsed}
					title={allSubcallsCollapsed ? t("expandSubCalls") : t("collapseSubCalls")}
					onClick={onToggleSubcalls}
				>
					<span className={styles.actionIcon} aria-hidden="true">
						{allSubcallsCollapsed ? "⊞" : "⊟"}
					</span>
					{t("subCalls")}
				</button>
			</div>
			<div className={styles.toolbarEnd}>
				<label className={styles.search}>
					<SearchIcon className={styles.searchIcon} />
					<input
						type="search"
						className={styles.searchInput}
						aria-label={t("search")}
						placeholder={t("searchPlaceholder")}
						value={query}
						onChange={(event) => onQuery(event.currentTarget.value)}
					/>
				</label>
				<IconButton aria-label={t("refresh")} density="compact" hierarchy="tertiary" onClick={onRefresh}>
					<RefreshIcon />
				</IconButton>
				{children}
			</div>
		</div>
	);
}
