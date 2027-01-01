// The Trajectory pane's timeline overview: a fixed three-lane chart above the ledger projecting the visible rows left
// to right — by sequence (each row one unit) or by recorded time (each row from its start for its duration). Hovering
// shows a span's figures, a drag selects an interval that focuses the ledger, the wheel zooms, a right-button drag
// pans, a right-button click clears the selection and a double click resets the view.

import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { messages } from "./messages.ts";
import { kindLabel, rowText, type TimelineModel, type TimelineSpan } from "./model.ts";
import styles from "./trajectory.module.css";

/** A stretch of the timeline's domain. */
export type Domain = { readonly start: number; readonly end: number };

/** What the timeline shows and how it reports the person's actions. */
export type TrajectoryTimelineProps = {
	readonly timeline: TimelineModel | null;
	/** The zoomed window, `null` for the whole domain. */
	readonly view: Domain | null;
	/** The selected interval, `null` for none. */
	readonly selection: Domain | null;
	readonly query: string;
	readonly selectedId: string | null;
	readonly onView: (view: Domain | null) => void;
	readonly onSelection: (selection: Domain | null) => void;
	readonly onSelect: (rowId: string) => void;
};

type Hover = {
	readonly span: TimelineSpan;
	readonly x: number;
	readonly y: number;
	readonly width: number;
};

type Drag =
	| {
			readonly mode: "select";
			readonly startX: number;
			readonly startValue: number;
			readonly currentValue: number;
			readonly moved: boolean;
	  }
	| {
			readonly mode: "pan";
			readonly startX: number;
			readonly viewStart: number;
			readonly span: number;
			readonly moved: boolean;
	  };

/** The timeline overview; `timeline` null (recorded time asked for, none recorded) shows its empty note. */
export function TrajectoryTimeline(props: TrajectoryTimelineProps) {
	const { t } = useMessages(messages);
	const timeline = props.timeline;
	if (timeline === null) {
		return (
			<section className={styles.timeline} aria-label={t("timelineAria")}>
				<div className={styles.timelineEmpty}>{t("noTimingData")}</div>
			</section>
		);
	}
	return <TimelinePlot {...props} timeline={timeline} />;
}

/** The plot itself, `timeline` present. */
function TimelinePlot({
	timeline,
	view,
	selection,
	query,
	selectedId,
	onView,
	onSelection,
	onSelect,
}: Omit<TrajectoryTimelineProps, "timeline"> & { readonly timeline: TimelineModel }) {
	const { t } = useMessages(messages);
	const trackRef = useRef<HTMLDivElement>(null);
	const [hover, setHover] = useState<Hover | null>(null);
	const [cursorValue, setCursorValue] = useState<number | null>(null);
	const [drag, setDrag] = useState<Drag | null>(null);
	const full: Domain = { start: timeline.start, end: timeline.end };
	const shown = clampView(view, full);
	const vStart = shown.start;
	const vEnd = shown.end;
	const vSpan = vEnd - vStart || 1;
	const pct = (value: number): number => ((value - vStart) / vSpan) * 100;
	const visibleSpans = timeline.spans.filter((span) => span.end >= vStart && span.start <= vEnd);
	const viewRef = useRef({ vStart, vSpan, start: timeline.start, end: timeline.end });
	viewRef.current = { vStart, vSpan, start: timeline.start, end: timeline.end };

	const valueAt = (clientX: number): number => {
		const el = trackRef.current;
		if (el === null) return vStart;
		const rect = el.getBoundingClientRect();
		const ratio = rect.width === 0 ? 0 : (clientX - rect.left) / rect.width;
		return vStart + Math.max(0, Math.min(1, ratio)) * vSpan;
	};

	// Zero-length spans (a user input, a prompt change: one moment, no duration) get a small hit area either side so
	// they can be hovered and clicked in the recorded-time projection.
	const spansUnder = (value: number, lane: number): TimelineSpan | null => {
		const tolerance = vSpan / 120;
		let fallback: TimelineSpan | null = null;
		let nearest: { span: TimelineSpan; distance: number } | null = null;
		for (const span of visibleSpans) {
			const zero = span.start === span.end;
			const distance = zero ? Math.abs(value - span.start) : 0;
			if (span.start <= value && value <= span.end) {
				if (span.lane === lane) return span;
				fallback ??= span;
			} else if (zero && distance <= tolerance * 2 && (nearest === null || distance < nearest.distance)) {
				nearest = { span, distance };
			}
		}
		return fallback ?? nearest?.span ?? null;
	};

	const laneAt = (clientY: number): number => {
		const el = trackRef.current;
		if (el === null) return 0;
		const rect = el.getBoundingClientRect();
		const y = clientY - rect.top;
		return Math.max(0, Math.min(2, Math.floor((y - 7) / 14)));
	};

	const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
		const el = trackRef.current;
		if (el === null) return;
		if (event.button === 2) {
			event.preventDefault();
			el.setPointerCapture(event.pointerId);
			setDrag({ mode: "pan", startX: event.clientX, viewStart: vStart, span: vSpan, moved: false });
			return;
		}
		if (event.button !== 0) return;
		el.setPointerCapture(event.pointerId);
		const value = valueAt(event.clientX);
		setDrag({ mode: "select", startX: event.clientX, startValue: value, currentValue: value, moved: false });
		setHover(null);
	};

	const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
		const el = trackRef.current;
		if (el === null) return;
		const rect = el.getBoundingClientRect();
		const value = valueAt(event.clientX);
		const x = event.clientX - rect.left;
		const y = event.clientY - rect.top;
		setCursorValue(value);
		if (drag !== null) {
			const moved = drag.moved || Math.abs(event.clientX - drag.startX) > 3;
			if (drag.mode === "pan") {
				if (moved) {
					const delta = ((event.clientX - drag.startX) / rect.width) * drag.span;
					const start = Math.max(timeline.start, Math.min(timeline.end - drag.span, drag.viewStart - delta));
					onView({ start, end: start + drag.span });
				}
				setDrag({ ...drag, moved });
			} else {
				setDrag({ ...drag, currentValue: value, moved });
			}
			return;
		}
		const under = spansUnder(value, laneAt(event.clientY));
		setHover(under === null ? null : { span: under, x, y, width: rect.width });
	};

	const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
		const el = trackRef.current;
		const current = drag;
		setDrag(null);
		if (el === null || current === null) return;
		if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
		if (current.mode === "pan") {
			if (!current.moved) onSelection(null);
			return;
		}
		if (!current.moved) {
			const under = spansUnder(valueAt(event.clientX), laneAt(event.clientY));
			if (under !== null) onSelect(under.rowId);
			else onSelection(null);
			return;
		}
		onSelection({
			start: Math.min(current.startValue, current.currentValue),
			end: Math.max(current.startValue, current.currentValue),
		});
	};

	const onPointerLeave = (): void => {
		if (drag === null) {
			setHover(null);
			setCursorValue(null);
		}
	};

	// Wheel zoom: a native listener so the page does not scroll while zooming.
	useEffect(() => {
		const el = trackRef.current;
		if (el === null) return;
		const onWheel = (event: WheelEvent): void => {
			event.preventDefault();
			const { vStart: start, vSpan: span, start: domainStart, end: domainEnd } = viewRef.current;
			const fullSpan = domainEnd - domainStart;
			const rect = el.getBoundingClientRect();
			const ratio = rect.width === 0 ? 0 : Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
			const anchor = start + ratio * span;
			const nextSpan = Math.max(fullSpan / 200, Math.min(fullSpan, span * Math.exp(event.deltaY * 0.0015)));
			if (nextSpan >= fullSpan * 0.999) {
				onView(null);
				return;
			}
			const nextStart = Math.max(domainStart, Math.min(domainEnd - nextSpan, anchor - ratio * nextSpan));
			onView({ start: nextStart, end: nextStart + nextSpan });
		};
		el.addEventListener("wheel", onWheel, { passive: false });
		return () => el.removeEventListener("wheel", onWheel);
	}, [onView]);

	const dragSelection: Domain | null =
		drag !== null && drag.mode === "select" && drag.moved
			? { start: Math.min(drag.startValue, drag.currentValue), end: Math.max(drag.startValue, drag.currentValue) }
			: null;
	const band = dragSelection ?? selection;
	const tooltipSpan = hover?.span ?? null;

	return (
		<section className={styles.timeline} aria-label={t("timelineAria")}>
			<div className={styles.timelinePlot}>
				<div className={styles.timelineLabels} aria-hidden="true">
					<span>{t("laneInput")}</span>
					<span>{t("laneModel")}</span>
					<span>{t("laneTool")}</span>
				</div>
				<div
					ref={trackRef}
					className={styles.track}
					role="img"
					aria-label={t("timelineOverviewAria")}
					onPointerDown={onPointerDown}
					onPointerMove={onPointerMove}
					onPointerUp={onPointerUp}
					onPointerCancel={() => setDrag(null)}
					onPointerLeave={onPointerLeave}
					onContextMenu={(event) => event.preventDefault()}
					onDoubleClick={() => onView(null)}
				>
					{timeline.boundaries
						.filter((boundary) => boundary.at >= vStart && boundary.at <= vEnd)
						.map((boundary) => (
							<span
								key={boundary.turn}
								className={styles.turnBoundary}
								style={{ left: `${pct(boundary.at)}%` }}
							/>
						))}
					<div className={styles.lanes}>
						{visibleSpans.map((span) => {
							const left = Math.max(0, pct(span.start));
							const right = Math.min(100, pct(span.end));
							const match = query === "" || span.row.search.includes(query);
							const outside =
								selection !== null && !(span.start <= selection.end && span.end >= selection.start);
							return (
								<span
									key={span.rowId}
									className={styles.span}
									data-timeline-span={span.kind}
									data-lane={span.lane}
									data-error={span.error || undefined}
									data-selected={span.rowId === selectedId || undefined}
									data-current={hover?.span.rowId === span.rowId || undefined}
									data-search-match={!match || undefined}
									data-outside={outside || undefined}
									style={{ left: `${left}%`, width: `${Math.max(0, right - left)}%` }}
								/>
							);
						})}
					</div>
					{band !== null && (
						<>
							<span
								className={styles.selection}
								data-dragging={dragSelection !== null || undefined}
								style={{
									left: `${pct(Math.max(vStart, band.start))}%`,
									width: `${Math.max(0, pct(Math.min(vEnd, band.end)) - pct(Math.max(vStart, band.start)))}%`,
								}}
							/>
							<span
								className={styles.selectionEdges}
								style={{
									left: `${pct(Math.max(vStart, band.start))}%`,
									width: `${Math.max(0, pct(Math.min(vEnd, band.end)) - pct(Math.max(vStart, band.start)))}%`,
								}}
							/>
						</>
					)}
					{cursorValue !== null && drag === null && (
						<span className={styles.hoverLine} style={{ left: `${pct(cursorValue)}%` }} />
					)}
					{tooltipSpan !== null && hover !== null && (
						<div
							className={styles.tooltip}
							role="tooltip"
							style={
								hover.x > hover.width / 2
									? { right: `${hover.width - hover.x + 10}px`, top: `${Math.max(0, hover.y - 38)}px` }
									: { left: `${hover.x + 10}px`, top: `${Math.max(0, hover.y - 38)}px` }
							}
						>
							<span className={styles.tooltipTitle}>
								{kindLabel(tooltipSpan.kind, t)} · {rowText(tooltipSpan.row, t)}
							</span>
							<span className={styles.tooltipLine}>
								{tooltipSpan.row.at === null
									? t("noTimingData")
									: [
											t("timelineStarted", t("clock", tooltipSpan.row.at)),
											tooltipSpan.row.durationMs === null
												? null
												: t("timelineTotal", t("durationMs", tooltipSpan.row.durationMs)),
										]
											.filter((part) => part !== null)
											.join(" · ")}
							</span>
						</div>
					)}
				</div>
			</div>
		</section>
	);
}

/** `view` clamped to `full`, with at least a thousandth of the domain. */
function clampView(view: Domain | null, full: Domain): Domain {
	const fullSpan = full.end - full.start;
	if (view === null || fullSpan <= 0) return full;
	const span = Math.min(fullSpan, Math.max(view.end - view.start, fullSpan / 1000));
	const start = Math.max(full.start, Math.min(full.end - span, view.start));
	return { start, end: start + span };
}
