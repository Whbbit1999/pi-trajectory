// The trajectory view in a page of a real browser (`componentPage`): the timeline overview and the ledger draw a
// conversation's steps; folding calls summarizes them; search dims what does not match; the record inspector reads an
// entry's result, schema and timing.

import assert from "node:assert/strict";
import { it } from "node:test";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import type { Debug } from "../loads.ts";
import { displayOf, ledgerOf, timelineOf } from "../model.ts";
import type { Step, ToolCatalog } from "../own.ts";
import { RecordDetails } from "../trajectory-details.tsx";
import { TrajectoryTable } from "../trajectory-table.tsx";
import { TrajectoryTimeline } from "../trajectory-timeline.tsx";

const CALL = { id: "c1", name: "bash", args: '{"command":"ls"}', bytes: 16 };

/** A small conversation: a user input, a model request with one tool call, its result with one subcall. */
const STEPS: Step[] = [
	{
		entry: 1,
		kind: "pi.message",
		task: null,
		head: null,
		dataBytes: 0,
		messages: [{ role: "user", at: 1000, chars: 10, images: 0, preview: "list files" }],
	},
	{
		entry: 2,
		kind: "pi.message",
		task: null,
		head: null,
		dataBytes: 0,
		messages: [
			{
				role: "assistant",
				at: 2000,
				durationMs: 50,
				provider: "test",
				model: "test-model",
				responseModel: null,
				api: "test",
				thinkingLevel: null,
				stopReason: "toolUse",
				errorMessage: null,
				usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, reasoning: null, cost: 0.01 },
				textChars: 0,
				thinkingChars: 0,
				preview: "",
				thinking: "",
				calls: [CALL],
			},
		],
	},
	{
		entry: 3,
		kind: "pi.message",
		task: null,
		head: null,
		dataBytes: 0,
		messages: [
			{
				role: "toolResult",
				at: 2100,
				durationMs: 40,
				call: "c1",
				tool: "bash",
				isError: false,
				chars: 4,
				images: 0,
				nested: [{ name: "read", args: null, status: "ok", durationMs: 10, error: null }],
				nestedComplete: true,
				preview: "done",
			},
		],
	},
];

/** The timeline over the ledger for `items`. */
function View({ items, query = "" }: { readonly items: ReturnType<typeof displayOf>; readonly query?: string }) {
	return (
		<>
			<TrajectoryTimeline
				onSelect={() => {}}
				onSelection={() => {}}
				onView={() => {}}
				query={query}
				selectedId={null}
				selection={null}
				timeline={timelineOf(items, false)}
				view={null}
			/>
			<TrajectoryTable
				earlierError={undefined}
				items={items}
				loadingEarlier={false}
				more={false}
				onExpandCalls={() => {}}
				onExpandSubcalls={() => {}}
				onExpandTurn={() => {}}
				onLoadEarlier={() => {}}
				onSelect={() => {}}
				query={query}
				range={null}
				selectedId={null}
			/>
		</>
	);
}

it("draws the timeline and the ledger", async () => {
	const page = await componentPage({ as: "participant" });
	const items = displayOf(ledgerOf(STEPS), { turns: new Set(), calls: new Set(), subcalls: new Set() });
	page.render(<View items={items} />);
	await page.screen.findByText("list files");
	await page.screen.findByText("bash");
	await page.screen.findByText("SUBTOOL");
	assert.equal(document.querySelectorAll("[data-timeline-span]").length, 4, "four spans on the timeline");
});

it("folds calls into a summary row", async () => {
	const page = await componentPage({ as: "participant" });
	const folded = displayOf(ledgerOf(STEPS), { turns: new Set(), calls: new Set([1]), subcalls: new Set() });
	page.render(<View items={folded} />);
	await page.screen.findByText(/1 tool call/);
	assert.equal(document.querySelectorAll("[data-kind='tool']").length, 0, "no tool row while calls fold");
	assert.equal(page.screen.queryByText("SUBTOOL"), null, "no subcall row while calls fold");
});

it("dims rows that do not match the search", async () => {
	const page = await componentPage({ as: "participant" });
	const items = displayOf(ledgerOf(STEPS), { turns: new Set(), calls: new Set(), subcalls: new Set() });
	page.render(<View items={items} query="zzz" />);
	await page.screen.findByText("list files");
	const rows = [...document.querySelectorAll<HTMLTableRowElement>("tr[data-kind]")];
	assert.ok(rows.length > 0);
	assert.ok(
		rows.every((row) => row.getAttribute("data-dim") === "true"),
		"every row dims when nothing matches",
	);
});

it("opens the record inspector with result, schema and timing tabs", async () => {
	const page = await componentPage({ as: "participant" });
	const row = ledgerOf(STEPS).rows.find((each) => each.kind === "tool");
	assert.ok(row !== undefined);
	const raw = {
		id: 3,
		kind: "pi.message",
		model: [
			{
				role: "toolResult",
				toolCallId: "c1",
				toolName: "bash",
				content: [{ type: "text", text: "README.md src docs" }],
			},
		],
	};
	const debug = { entry: async () => raw } as unknown as Debug;
	const catalog: ToolCatalog = {
		tools: [
			{
				name: "bash",
				description: "Run a shell command",
				parameters: { type: "object", properties: { command: { type: "string" } } },
			},
		],
	};
	page.render(
		<RecordDetails
			catalog={catalog}
			catalogError={undefined}
			conversation={"1" as ConversationKey}
			debug={debug}
			onClose={() => {}}
			row={row}
		/>,
	);
	await page.screen.findByText("Arguments");
	await page.user.click(await page.screen.findByRole("tab", { name: "Result" }));
	await page.screen.findByText("README.md src docs");
	await page.user.click(await page.screen.findByRole("tab", { name: "Schema" }));
	await page.screen.findByText("Run a shell command");
	await page.user.click(await page.screen.findByRole("tab", { name: "Timing" }));
	await page.screen.findByText("40 ms");
});
