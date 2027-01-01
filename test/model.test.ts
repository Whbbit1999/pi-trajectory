// The trajectory model: steps become turns and rows; folding turns, calls and subcalls summarizes them; the timeline
// projects the visible rows by sequence or by recorded time; search and row text read the rows.

import assert from "node:assert/strict";
import { it } from "node:test";
import { messages } from "../messages.ts";
import { displayOf, inRange, ledgerOf, matchesQuery, rowText, timelineOf, visibleRows } from "../model.ts";
import type { Step, StepCall } from "../own.ts";

// Outside a render there is no current language: the first catalog (English) renders.
const t = messages;

/** A step with one user message. */
function userStep(entry: number, at: number, text: string): Step {
	return {
		entry,
		kind: "pi.message",
		task: null,
		head: null,
		dataBytes: 0,
		messages: [{ role: "user", at, chars: text.length, images: 0, preview: text }],
	};
}

/** A step with one assistant message. */
function assistantStep(entry: number, at: number, durationMs: number, calls: readonly StepCall[] = []): Step {
	return {
		entry,
		kind: "pi.message",
		task: null,
		head: null,
		dataBytes: 0,
		messages: [
			{
				role: "assistant",
				at,
				durationMs,
				provider: "test",
				model: "test-model",
				responseModel: null,
				api: "test",
				thinkingLevel: null,
				stopReason: calls.length > 0 ? "toolUse" : "stop",
				errorMessage: null,
				usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, reasoning: null, cost: 0.01 },
				textChars: 2,
				thinkingChars: 0,
				preview: "hi",
				thinking: "",
				calls,
			},
		],
	};
}

const call = { id: "c1", name: "bash", args: '{"command":"ls"}', bytes: 16 };

it("builds turns, rows, subcalls and totals from steps", () => {
	const steps: Step[] = [
		{
			entry: 1,
			kind: "pi.system",
			task: null,
			head: null,
			dataBytes: 0,
			messages: [
				{
					role: "system",
					at: 100,
					sections: ["base"],
					removed: [],
					toolsAdded: ["bash"],
					toolsRemoved: [],
					contentChars: 10,
					preview: "You are Pi",
				},
			],
		},
		userStep(2, 110, "list files"),
		assistantStep(3, 120, 50, [call]),
		{
			entry: 4,
			kind: "pi.message",
			task: null,
			head: null,
			dataBytes: 0,
			messages: [
				{
					role: "toolResult",
					at: 200,
					durationMs: 30,
					call: "c1",
					tool: "bash",
					isError: false,
					chars: 4,
					images: 0,
					nested: [
						{ name: "read", args: '{"path":"a"}', status: "ok", durationMs: 10, error: null },
						{ name: "grep", args: null, status: "error", durationMs: 5, error: "boom" },
					],
					nestedComplete: true,
					preview: "done",
				},
			],
		},
		userStep(5, 300, "thanks"),
	];
	const ledger = ledgerOf(steps);
	assert.equal(ledger.turns.length, 2, "two turns");
	assert.equal(ledger.rows.length, 7, "system, user, assistant, tool, two subcalls, user");
	assert.equal(ledger.totals.modelCalls, 1);
	assert.equal(ledger.totals.toolCalls, 1);
	assert.equal(ledger.totals.input, 10);
	assert.equal(ledger.totals.output, 5);
	assert.equal(ledger.turns[0]!.rows[0]!.kind, "system");
	assert.equal(rowText(ledger.turns[0]!.rows[0]!, t), "Initial System Prompt");
	assert.equal(rowText(ledger.rows[3]!, t), 'bash{"command":"ls"} → done');
	const tool = ledger.rows[3]!;
	assert.equal(tool.kind, "tool");
	if (tool.kind === "tool") {
		assert.equal(tool.at, 170, "tool starts durationMs before its result");
		assert.equal(tool.end, 200);
	}
	const subcall = ledger.rows[4]!;
	assert.equal(subcall.kind, "subtool");
	assert.equal(subcall.at, 170);
	assert.equal(subcall.end, 180);
	assert.equal(subcall.error, false);
	const failedSubcall = ledger.rows[5]!;
	assert.equal(failedSubcall.error, true);
	assert.match(rowText(failedSubcall, t), /error: boom/);
	assert.equal(ledger.rows[6]!.turn, 2, "the second user input starts turn 2");
});

it("folds turns, calls and subcalls into summaries and keeps them searchable", () => {
	const steps: Step[] = [
		userStep(1, 10, "first"),
		assistantStep(2, 20, 5, [call]),
		{
			entry: 3,
			kind: "pi.message",
			task: null,
			head: null,
			dataBytes: 0,
			messages: [
				{
					role: "toolResult",
					at: 40,
					durationMs: 10,
					call: "c1",
					tool: "bash",
					isError: false,
					chars: 2,
					images: 0,
					nested: [{ name: "read", args: null, status: "ok", durationMs: 4, error: null }],
					nestedComplete: true,
					preview: "ok",
				},
			],
		},
	];
	const ledger = ledgerOf(steps);
	const callsFolded = displayOf(ledger, { turns: new Set(), calls: new Set([1]), subcalls: new Set() });
	assert.deepEqual(
		callsFolded.map((item) => item.type),
		["row", "row", "callsSummary"],
		"the tool and its subcall fold under the assistant",
	);
	const callsSummary = callsFolded[2]!;
	if (callsSummary.type === "callsSummary") assert.equal(callsSummary.count, 1);

	const subcallsFolded = displayOf(ledger, { turns: new Set(), calls: new Set(), subcalls: new Set(["3:0"]) });
	assert.deepEqual(
		subcallsFolded.map((item) => item.type),
		["row", "row", "row", "subcallsSummary"],
	);
	assert.equal(visibleRows(subcallsFolded).length, 3, "the folded subcall is not visible");

	const turnsFolded = displayOf(ledger, { turns: new Set([1]), calls: new Set(), subcalls: new Set() });
	assert.deepEqual(
		turnsFolded.map((item) => item.type),
		["turnSummary"],
	);
	assert.equal(visibleRows(turnsFolded).length, 0);
});

it("keeps an unanswered tool call as a running row", () => {
	const ledger = ledgerOf([userStep(1, 10, "go"), assistantStep(2, 20, 5, [call])]);
	const running = ledger.rows.at(-1)!;
	assert.equal(running.kind, "tool");
	if (running.kind === "tool") {
		assert.equal(running.running, true);
		assert.equal(running.message, null);
		assert.equal(running.at, 25, "it starts when the model response ended");
	}
	assert.equal(rowText(running, t), 'bash{"command":"ls"} → Running…');
});

it("projects the visible rows on the timeline by sequence and by recorded time", () => {
	const steps: Step[] = [
		userStep(1, 100, "first"),
		assistantStep(2, 150, 50, [call]),
		{
			entry: 3,
			kind: "pi.message",
			task: null,
			head: null,
			dataBytes: 0,
			messages: [
				{
					role: "toolResult",
					at: 260,
					durationMs: 40,
					call: "c1",
					tool: "bash",
					isError: false,
					chars: 2,
					images: 0,
					nested: [],
					nestedComplete: true,
					preview: "ok",
				},
			],
		},
	];
	const ledger = ledgerOf(steps);
	const items = displayOf(ledger, { turns: new Set(), calls: new Set(), subcalls: new Set() });
	const sequence = timelineOf(items, false);
	assert.ok(sequence !== null);
	assert.equal(sequence.timed, false);
	assert.equal(sequence.start, 0);
	assert.equal(sequence.end, 3);
	assert.deepEqual(
		sequence.spans.map((span) => span.lane),
		[0, 1, 2],
	);
	const timed = timelineOf(items, true);
	assert.ok(timed !== null);
	assert.equal(timed.timed, true);
	assert.equal(timed.start, 100);
	assert.equal(timed.end, 260);
	assert.equal(timed.spans[1]!.start, 150);
	assert.equal(timed.spans[1]!.end, 200);
	assert.equal(timed.spans[2]!.start, 220);
	assert.equal(timed.spans[2]!.end, 260);
	const tool = ledger.rows[2]!;
	assert.equal(inRange(tool, { start: 210, end: 230 }), true);
	assert.equal(inRange(tool, { start: 100, end: 150 }), false);
});

it("matches a search query against a row's kind, tool and preview", () => {
	const ledger = ledgerOf([userStep(1, 10, "Hello World"), assistantStep(2, 20, 5, [call])]);
	assert.equal(matchesQuery(ledger.rows[0]!, "hello"), true);
	assert.equal(matchesQuery(ledger.rows[0]!, "bash"), false);
	assert.equal(matchesQuery(ledger.rows[1]!, "bash"), true);
	assert.equal(matchesQuery(ledger.rows[1]!, ""), true);
});

it("describes prompt changes, call-only responses, compactions and context entries", () => {
	const steps: Step[] = [
		{
			entry: 1,
			kind: "pi.system",
			task: null,
			head: null,
			dataBytes: 0,
			messages: [
				{
					role: "system",
					at: 10,
					sections: ["base"],
					removed: [],
					toolsAdded: ["bash"],
					toolsRemoved: [],
					contentChars: 0,
					preview: "",
				},
			],
		},
		{
			entry: 2,
			kind: "pi.system",
			task: null,
			head: null,
			dataBytes: 0,
			messages: [
				{
					role: "system",
					at: 20,
					sections: ["skills"],
					removed: ["old"],
					toolsAdded: ["read", "grep"],
					toolsRemoved: ["bash"],
					contentChars: 0,
					preview: "",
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
					role: "assistant",
					at: 30,
					durationMs: 5,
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
					calls: [call],
				},
			],
		},
		{ entry: 4, kind: "pi.compaction", task: null, head: null, dataBytes: 0, messages: [] },
		{ entry: 5, kind: "pi.custom", task: null, head: null, dataBytes: 0, messages: [] },
		{
			entry: 6,
			kind: "pi.message",
			task: null,
			head: null,
			dataBytes: 0,
			messages: [{ role: "user", at: 40, chars: 0, images: 1, preview: "" }],
		},
	];
	const ledger = ledgerOf(steps);
	const [initial, changed, assistant, compacted, context, imageOnly] = ledger.rows;
	assert.equal(rowText(initial!, t), "Initial System Prompt");
	assert.equal(rowText(changed!, t), "Prompt changed: set skills; removed old; 2 tools added; 1 tool removed");
	assert.equal(rowText(assistant!, t), 'bash{"command":"ls"}');
	assert.equal(rowText(compacted!, t), "Context compacted");
	assert.equal(rowText(context!, t), "pi.custom");
	assert.equal(rowText(imageOnly!, t), "(image)");
});

it("folds a tool call's rows even when the result arrives after a later assistant response", () => {
	const steps: Step[] = [
		userStep(1, 10, "go"),
		assistantStep(2, 20, 5, [call]),
		assistantStep(3, 30, 5),
		{
			entry: 4,
			kind: "pi.message",
			task: null,
			head: null,
			dataBytes: 0,
			messages: [
				{
					role: "toolResult",
					at: 50,
					durationMs: 10,
					call: "c1",
					tool: "bash",
					isError: false,
					chars: 2,
					images: 0,
					nested: [],
					nestedComplete: true,
					preview: "ok",
				},
			],
		},
	];
	const ledger = ledgerOf(steps);
	const items = displayOf(ledger, { turns: new Set(), calls: new Set([1]), subcalls: new Set() });
	assert.deepEqual(
		items.map((item) => item.type),
		["row", "row", "callsSummary", "row"],
		"the tool row hides even after the second assistant row",
	);
	assert.equal(
		visibleRows(items).some((row) => row.kind === "tool"),
		false,
	);
});

it("has no recorded-time timeline without timed rows, and leaves untimed rows out of a range", () => {
	const ledger = ledgerOf([{ entry: 1, kind: "pi.custom", task: null, head: null, dataBytes: 0, messages: [] }]);
	const items = displayOf(ledger, { turns: new Set(), calls: new Set(), subcalls: new Set() });
	assert.notEqual(timelineOf(items, false), null);
	assert.equal(timelineOf(items, true), null);
	assert.equal(inRange(ledger.rows[0]!, { start: 0, end: 100 }), false);
});
