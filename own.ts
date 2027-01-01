// The trajectory plugin's own names, shared by its worker and page facets: `TrajectoryRead`, the session's worker read
// behind the Trajectory pane, and the shapes its methods answer. Durable's raw values travel as `unknown` and are
// typed here; the page casts each one once, where it reads it.

import { int, method, obj, opt, Session, SessionId, unknown, whileFollowed } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { trajectoryPlugin } from "./plugin.ts";

/** How many entries one `steps` page holds at most. */
export const STEPS_PAGE_MAX = 200;

/** A page of a conversation's entries as steps: the newest before `before` (none: the newest), `limit` of them. */
export const StepsQuery = obj({
	conversation: ConversationKey,
	before: opt(int({ min: 1 })),
	limit: int({ min: 1, max: STEPS_PAGE_MAX }),
});

/** One entry of a conversation, whole. */
export const EntryQuery = obj({ conversation: ConversationKey, entry: int({ min: 1 }) });

/** The conversation whose tool declarations are asked for. */
export const ToolsQuery = obj({ conversation: ConversationKey });

/**
 * A session's worker read for the trajectory view (`wangmou.trajectory.read`, on the session's worker): what Durable
 * stores for a conversation, summarized for the ledger. Configure on the session's agent thing (Editor) gives all of
 * it: the prompt and tool declarations it shows hold the agents' instructions and files read from where they work,
 * more than a transcript's reader sees.
 */
export const TrajectoryRead = trajectoryPlugin.remote("read", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {
		/** Durable's live task graph (`TaskGraph`), followed while read. */
		tasks: whileFollowed(unknown()),
	},
	methods: {
		/** A page of a conversation's entries as steps (`StepsPage`), newest last. */
		steps: method(StepsQuery, unknown()),
		/** One entry whole, its images' bytes left out (`EntryRecord`). */
		entry: method(EntryQuery, unknown()),
		/** The tool declarations the conversation's model has now (`ToolCatalog`), replayed from its system messages. */
		tools: method(ToolsQuery, unknown()),
	},
	ticks: {
		configure: { gives: ["tasks", "steps", "entry", "tools"] },
	},
});

/** A JSON value as the worker sends it (functions and images' bytes left out). */
export type JsonLike = null | boolean | number | string | readonly JsonLike[] | { readonly [key: string]: JsonLike };

/** A page of steps (`TrajectoryRead.steps`): newest last; `more` while older entries exist. */
export type StepsPage = { readonly steps: readonly Step[]; readonly more: boolean };

/** One entry of a conversation, summarized for the ledger: its kind and what its model messages say. */
export type Step = {
	readonly entry: number;
	readonly kind: string;
	/** The task that appended it. */
	readonly task: number | null;
	/** A head marker's first active entry (a compaction's, a reset's). */
	readonly head: number | null;
	/** UTF-8 bytes of its `data`, JSON (0: none). */
	readonly dataBytes: number;
	readonly messages: readonly StepMessage[];
};

/** One model message of a step, summarized. */
export type StepMessage =
	| {
			readonly role: "user";
			readonly at: number;
			readonly chars: number;
			readonly images: number;
			/** The start of its text on one line, cut for display. */
			readonly preview: string;
	  }
	| {
			readonly role: "assistant";
			readonly at: number;
			readonly durationMs: number | null;
			readonly provider: string;
			readonly model: string;
			readonly responseModel: string | null;
			readonly api: string;
			readonly thinkingLevel: string | null;
			readonly stopReason: string;
			readonly errorMessage: string | null;
			readonly usage: Usage;
			readonly textChars: number;
			readonly thinkingChars: number;
			/** Its text on one line, cut for display. */
			readonly preview: string;
			/** Its thinking on one line, cut for display. */
			readonly thinking: string;
			readonly calls: readonly StepCall[];
	  }
	| {
			readonly role: "toolResult";
			readonly at: number;
			readonly durationMs: number | null;
			readonly call: string;
			readonly tool: string;
			readonly isError: boolean;
			readonly chars: number;
			readonly images: number;
			readonly nested: readonly NestedCall[];
			/** False when the nested calls' record dropped some. */
			readonly nestedComplete: boolean;
			/** Its text on one line, cut for display. */
			readonly preview: string;
	  }
	| {
			readonly role: "system";
			readonly at: number;
			/** Sections set by this entry (new or changed). */
			readonly sections: readonly string[];
			readonly removed: readonly string[];
			readonly toolsAdded: readonly string[];
			readonly toolsRemoved: readonly string[];
			readonly contentChars: number;
			/** Its content on one line, cut for display. */
			readonly preview: string;
	  };

/** One tool call the model made, as its assistant message records it. */
export type StepCall = {
	readonly id: string;
	readonly name: string;
	/** Its arguments as compact JSON, cut for display. */
	readonly args: string;
	/** UTF-8 bytes of its arguments, JSON. */
	readonly bytes: number;
};

/** A call a tool made to another tool (code mode's script calls), as the tool's result records it. */
export type NestedCall = {
	readonly name: string;
	/** Its arguments as compact JSON, cut for display (`null`: not recorded). */
	readonly args: string | null;
	/** `unfinished`: still running when the calling tool finished, or cancelled. */
	readonly status: "ok" | "error" | "unfinished";
	readonly durationMs: number | null;
	readonly error: string | null;
};

/** The fields of pi-ai's usage the view shows, its cost summed. */
export type Usage = {
	readonly input: number;
	readonly output: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
	readonly reasoning: number | null;
	readonly cost: number;
};

/** A tool as the model sees it declared. */
export type ToolDeclaration = { readonly name: string; readonly description: string; readonly parameters: JsonLike };

/** The tool declarations in effect for a conversation (`TrajectoryRead.tools`). */
export type ToolCatalog = { readonly tools: readonly ToolDeclaration[] };
