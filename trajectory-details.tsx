// The Trajectory pane's record inspector: the selected row's Summary, Payload, Result, Schema and Timing, each a tab;
// the whole entry is read from the session's worker when the inspector opens (one entry, never the whole page).

import { CopyButton } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useCallback, useState } from "react";
import { type Debug, useLoad } from "./loads.ts";
import { messages } from "./messages.ts";
import { kindLabel, type Row, type Words } from "./model.ts";
import type { ToolCatalog, ToolDeclaration } from "./own.ts";
import { type RawEntry, rawImagesOf, rawMessageOf, rawTextOf, rawThinkingOf, rawToolResultText } from "./raw.ts";
import styles from "./trajectory.module.css";

type Tab = "summary" | "payload" | "result" | "schema" | "timing";

/** What the inspector shows. */
export type RecordDetailsProps = {
	readonly row: Row;
	readonly conversation: ConversationKey;
	readonly debug: Debug;
	/** The conversation's tool declarations, once loaded. */
	readonly catalog: ToolCatalog | undefined;
	readonly catalogError: string | undefined;
	readonly onClose: () => void;
};

/** The record inspector for `row`. Mount it with `key={row.id}` so each row starts on its Summary. */
export function RecordDetails({ row, conversation, debug, catalog, catalogError, onClose }: RecordDetailsProps) {
	const { t } = useMessages(messages);
	const [tab, setTab] = useState<Tab>("summary");
	const load = useCallback(
		async (d: Debug, ctx: Context): Promise<RawEntry> =>
			(await d.entry({ conversation, entry: row.entry }, ctx)) as RawEntry,
		[conversation, row.entry],
	);
	const loaded = useLoad(debug, load, 0);
	const raw = loaded.value;
	const tabs = tabsFor(row);
	return (
		<aside className={styles.details} aria-label={t("detailsTitle")}>
			<div className={styles.detailsHeader}>
				<div className={styles.detailsTitle}>
					<span className={styles.detailsDot} aria-hidden="true" />
					<span className={styles.detailsName}>{kindLabel(row.kind, t)}</span>
					<span className={styles.detailsLocation}>{t("recordLocation", row.turn, row.entry)}</span>
				</div>
				<button
					type="button"
					className={styles.close}
					aria-label={t("closeDetails")}
					title={t("closeDetails")}
					onClick={onClose}
				>
					×
				</button>
			</div>
			<div className={styles.detailTabs} role="tablist" aria-label={t("detailsTitle")}>
				{tabs.map((each) => (
					<button
						key={each}
						type="button"
						role="tab"
						aria-selected={tab === each}
						className={tab === each ? `${styles.detailTab} ${styles.detailTabActive}` : styles.detailTab}
						onClick={() => setTab(each)}
					>
						{t(TAB_LABELS[each])}
					</button>
				))}
			</div>
			<div className={styles.detailBody} role="tabpanel">
				{tab === "summary" && <Summary row={row} raw={raw} rawError={loaded.error} />}
				{tab === "payload" && <Payload row={row} raw={raw} rawError={loaded.error} />}
				{tab === "result" && <Result row={row} raw={raw} rawError={loaded.error} />}
				{tab === "schema" && <Schema row={row} catalog={catalog} catalogError={catalogError} />}
				{tab === "timing" && <Timing row={row} />}
			</div>
		</aside>
	);
}

const TAB_LABELS: Record<Tab, "tabSummary" | "tabPayload" | "tabResult" | "tabSchema" | "tabTiming"> = {
	summary: "tabSummary",
	payload: "tabPayload",
	result: "tabResult",
	schema: "tabSchema",
	timing: "tabTiming",
};

/** The tabs a kind has. */
function tabsFor(row: Row): Tab[] {
	if (row.kind === "tool" || row.kind === "subtool") return ["summary", "payload", "result", "schema", "timing"];
	if (row.kind === "assistant") return ["summary", "payload", "timing"];
	return ["summary", "payload"];
}

/** An error in the negative colour. */
function errorNode(text: string): ReactNode {
	return <span className={styles.error}>{text}</span>;
}

/** Code text in the monospace face. */
function monoNode(text: string): ReactNode {
	return <span className={styles.mono}>{text}</span>;
}

/** Text as stored, with a Copy button. */
function textNode(text: string): ReactNode {
	return <TextBlock text={text} />;
}

/** A list of label and value pairs. */
function Pairs({ pairs }: { readonly pairs: readonly (readonly [string, ReactNode | null | undefined])[] }) {
	const shown = pairs.filter(
		(pair): pair is readonly [string, ReactNode] => pair[1] !== null && pair[1] !== undefined,
	);
	return (
		<dl className={styles.pairs}>
			{shown.map(([label, value]) => (
				<div className={styles.pair} key={label}>
					<dt className={styles.pairLabel}>{label}</dt>
					<dd className={styles.pairValue}>{value}</dd>
				</div>
			))}
		</dl>
	);
}

/** The Summary tab. */
function Summary({
	row,
	raw,
	rawError,
}: {
	readonly row: Row;
	readonly raw: RawEntry | undefined;
	readonly rawError: string | undefined;
}) {
	const { t } = useMessages(messages);
	return (
		<>
			<Pairs pairs={summaryPairs(row, raw, t)} />
			{rawError !== undefined && raw === undefined && <ErrorLine text={rawError} />}
		</>
	);
}

/** The Summary tab's pairs for a row. */
function summaryPairs(row: Row, raw: RawEntry | undefined, t: Words): (readonly [string, ReactNode | null])[] {
	const pairs: (readonly [string, ReactNode | null])[] = [];
	switch (row.kind) {
		case "assistant": {
			const message = row.message;
			const rawMessage = rawMessageOf(raw, row.messageIndex);
			pairs.push([t("status"), row.error ? errorNode(t("failed")) : t("ok")]);
			pairs.push([t("provider"), message.provider]);
			pairs.push([t("model"), message.model]);
			if (message.responseModel !== null && message.responseModel !== message.model)
				pairs.push([t("responseModel"), message.responseModel]);
			pairs.push([t("api"), message.api]);
			if (message.thinkingLevel !== null) pairs.push([t("thinkingLevel"), message.thinkingLevel]);
			pairs.push([t("stopReason"), message.stopReason]);
			if (message.durationMs !== null) pairs.push([t("durationLabel"), t("durationMs", message.durationMs)]);
			pairs.push([t("inputTokens"), t("count", message.usage.input)]);
			pairs.push([t("outputTokens"), t("count", message.usage.output)]);
			pairs.push([t("cacheRead"), t("count", message.usage.cacheRead)]);
			pairs.push([t("cacheWrite"), t("count", message.usage.cacheWrite)]);
			if (message.usage.reasoning !== null && message.usage.reasoning > 0)
				pairs.push([t("reasoningTokens"), t("count", message.usage.reasoning)]);
			if (message.usage.cost > 0) pairs.push([t("cost"), t("dollars", message.usage.cost)]);
			if (message.calls.length > 0) pairs.push([t("tool"), t("toolCallsCount", message.calls.length)]);
			if (message.errorMessage !== null) pairs.push([t("error"), errorNode(message.errorMessage)]);
			const text = rawTextOf(rawMessage) || message.preview;
			if (text !== "") pairs.push([t("text"), textNode(text)]);
			const thinking = rawThinkingOf(rawMessage) || message.thinking;
			if (thinking !== "") pairs.push([t("thinking"), textNode(thinking)]);
			return pairs;
		}
		case "user": {
			const message = row.message;
			const rawMessage = rawMessageOf(raw, row.messageIndex);
			pairs.push([t("time"), t("clock", message.at)]);
			pairs.push([t("chars"), t("charsCount", message.chars)]);
			if (message.images > 0) pairs.push([t("images"), t("count", message.images)]);
			const text = rawTextOf(rawMessage) || message.preview;
			if (text !== "") pairs.push([t("text"), textNode(text)]);
			return pairs;
		}
		case "tool": {
			const call = row.call;
			const message = row.message;
			pairs.push([t("status"), row.running ? t("pending") : row.error ? errorNode(t("failed")) : t("ok")]);
			pairs.push([t("tool"), call?.name ?? message?.tool ?? "—"]);
			if (call !== null) pairs.push([t("callId"), monoNode(call.id)]);
			if (message?.durationMs !== null && message?.durationMs !== undefined)
				pairs.push([t("durationLabel"), t("durationMs", message.durationMs)]);
			if (message !== null) {
				pairs.push([t("chars"), t("charsCount", message.chars)]);
				if (message.images > 0) pairs.push([t("images"), t("count", message.images)]);
			}
			if (call !== null) pairs.push([t("arguments"), textNode(prettyArgs(call.args))]);
			if (message !== null) pairs.push([t("result"), textNode(message.preview)]);
			return pairs;
		}
		case "subtool": {
			const call = row.call;
			pairs.push([
				t("status"),
				call.status === "ok" ? t("ok") : call.status === "error" ? errorNode(t("failed")) : t("pending"),
			]);
			pairs.push([t("tool"), call.name]);
			if (call.durationMs !== null) pairs.push([t("durationLabel"), t("durationMs", call.durationMs)]);
			if (call.args !== null) pairs.push([t("arguments"), textNode(prettyArgs(call.args))]);
			if (call.error !== null) pairs.push([t("error"), errorNode(call.error)]);
			return pairs;
		}
		case "system": {
			const message = row.message;
			if (row.initial) pairs.push([t("role"), t("initialSystemPrompt")]);
			pairs.push([t("time"), t("clock", message.at)]);
			if (message.sections.length > 0) pairs.push([t("sections"), message.sections.join(", ")]);
			if (message.removed.length > 0) pairs.push([t("removed"), message.removed.join(", ")]);
			if (message.toolsAdded.length > 0) pairs.push([t("toolsAdded"), message.toolsAdded.join(", ")]);
			if (message.toolsRemoved.length > 0) pairs.push([t("toolsRemoved"), message.toolsRemoved.join(", ")]);
			pairs.push([t("contentChars"), t("charsCount", message.contentChars)]);
			if (message.preview !== "") pairs.push([t("text"), textNode(message.preview)]);
			return pairs;
		}
		case "compacted": {
			pairs.push([t("status"), row.marker === "compaction" ? t("compacted") : t("reset")]);
			if (row.at !== null) pairs.push([t("time"), t("clock", row.at)]);
			return pairs;
		}
		case "context": {
			pairs.push([t("entryKind"), monoNode(row.entryKind)]);
			return pairs;
		}
	}
}

/** The Payload tab. */
function Payload({
	row,
	raw,
	rawError,
}: {
	readonly row: Row;
	readonly raw: RawEntry | undefined;
	readonly rawError: string | undefined;
}) {
	const { t } = useMessages(messages);
	if (row.kind === "subtool") return <JsonBlock value={row.call} />;
	if (raw === undefined)
		return rawError === undefined ? <p className={styles.note}>{t("loading")}</p> : <ErrorLine text={rawError} />;
	const message = rawMessageOf(raw, row.messageIndex);
	return <JsonBlock value={message ?? raw} />;
}

/** The Result tab. */
function Result({
	row,
	raw,
	rawError,
}: {
	readonly row: Row;
	readonly raw: RawEntry | undefined;
	readonly rawError: string | undefined;
}) {
	const { t } = useMessages(messages);
	if (row.kind === "subtool") return <p className={styles.note}>{t("subcallNoResult")}</p>;
	if (row.kind !== "tool") return <p className={styles.note}>{t("noResult")}</p>;
	if (row.running || row.message === null) return <p className={styles.note}>{t("running")}</p>;
	if (raw === undefined)
		return rawError === undefined ? <p className={styles.note}>{t("loading")}</p> : <ErrorLine text={rawError} />;
	const text = rawToolResultText(raw, row.call?.id ?? null) ?? row.message.preview;
	const images = rawImagesOf(rawMessageOf(raw, row.messageIndex));
	if (text === "" && images === 0) return <p className={styles.note}>{t("noResult")}</p>;
	return (
		<>
			{text !== "" && textNode(text)}
			{images > 0 && (
				<p className={styles.note}>
					{t("images")}: {t("count", images)}
				</p>
			)}
		</>
	);
}

/** The Schema tab. */
function Schema({
	row,
	catalog,
	catalogError,
}: {
	readonly row: Row;
	readonly catalog: ToolCatalog | undefined;
	readonly catalogError: string | undefined;
}) {
	const { t } = useMessages(messages);
	const name =
		row.kind === "tool" ? (row.call?.name ?? row.message?.tool ?? "") : row.kind === "subtool" ? row.call.name : "";
	if (catalog === undefined)
		return catalogError === undefined ? (
			<p className={styles.note}>{t("loading")}</p>
		) : (
			<ErrorLine text={catalogError} />
		);
	const tool: ToolDeclaration | undefined = catalog.tools.find((each) => each.name === name);
	if (tool === undefined) return <p className={styles.note}>{t("noSchema")}</p>;
	return (
		<div className={styles.schema}>
			<h3 className={styles.schemaHeading}>{tool.name}</h3>
			{tool.description !== "" && <p className={styles.schemaDescription}>{tool.description}</p>}
			<h4 className={styles.schemaSubheading}>{t("schemaParameters")}</h4>
			<JsonBlock value={tool.parameters} />
		</div>
	);
}

/** The Timing tab. */
function Timing({ row }: { readonly row: Row }) {
	const { t } = useMessages(messages);
	if (row.at === null) return <p className={styles.note}>{t("noTimingData")}</p>;
	const pairs: (readonly [string, ReactNode | null])[] = [];
	pairs.push([t("started"), t("moment", row.at)]);
	if (row.end !== null) pairs.push([t("ended"), t("moment", row.end)]);
	pairs.push([t("durationLabel"), row.durationMs === null ? t("none") : t("durationMs", row.durationMs)]);
	if (row.kind === "assistant" && row.durationMs !== null && row.durationMs > 0)
		pairs.push([t("tokensPerSecond"), t("rate", row.message.usage.output / (row.durationMs / 1000))]);
	return <Pairs pairs={pairs} />;
}

/** Text as stored, with a Copy button. */
function TextBlock({ text }: { readonly text: string }) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.preBlock}>
			<div className={styles.preBar}>
				<CopyButton aria-label={t("copy")} copiedLabel={t("copied")} density="compact" value={text} />
			</div>
			<pre className={styles.pre} data-selectable="">
				{text}
			</pre>
		</div>
	);
}

/** A JSON value, pretty-printed, with a Copy button. */
function JsonBlock({ value }: { readonly value: unknown }) {
	return <TextBlock text={JSON.stringify(value, null, 2) ?? "undefined"} />;
}

/** Tool arguments pretty-printed when they are JSON, as stored otherwise. */
function prettyArgs(args: string): string {
	try {
		return JSON.stringify(JSON.parse(args), null, 2) ?? args;
	} catch {
		return args;
	}
}
