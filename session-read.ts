// `TrajectoryRead` served on a session's worker: reads of the open harness's Durable for the trajectory view, each
// opening the harness for its call (a worker just started: the call waits for it as long as its caller's context
// lets it). The task graph is followed once per worker however many people read it, across the harnesses the worker
// opens.

import {
	type Context,
	type FacetHost,
	invalid,
	type PiRoamPrincipal,
	unknown,
	until,
} from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationId } from "@earendil-works/pi-roam/v1/harness";
import {
	admitBySessionAccess,
	type ContextView,
	type Conversation,
	type EntryId,
} from "@earendil-works/pi-roam/v1/worker";
import { type OpenHarness, SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { type StepsPage, type ToolCatalog, type ToolDeclaration, TrajectoryRead } from "./own.ts";
import { trajectoryPlugin } from "./plugin.ts";
import { rawJson } from "./raw-json.ts";
import { stepOf } from "./steps.ts";

/** Durable's task graph, followed once for every reader of it. */
const FollowedTasks = trajectoryPlugin.local("followed-tasks", {
	version: 1,
	params: {},
	members: { graph: unknown() },
});

/** Serves `TrajectoryRead` on `host`, and the one follow of the task graph behind it. */
export function serveTrajectoryRead(host: FacetHost<PiRoamPrincipal>): void {
	// No linger: a follower left after its last reader would keep the worker from its idle stop.
	host.serve(FollowedTasks, (_params, self) => {
		const harness = self.registry(SessionHarness);
		self.retryOn(harness);
		const graph = self.follow(harness, (open: OpenHarness, observer, ctx) =>
			open.durable.observeTaskGraph(observer, ctx),
		);
		return { graph };
	});
	host.serve(
		TrajectoryRead,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			// Defined: `until` answers the first value its test passes.
			const opened = async (ctx: Context): Promise<OpenHarness> =>
				(await until(harness, (found) => found !== undefined, ctx))!;
			const open = async (
				key: ConversationKey,
				ctx: Context,
			): Promise<{ harness: OpenHarness; conversation: Conversation }> => {
				const value = await opened(ctx);
				const found = await value.durable.conversation(conversationId(key), ctx);
				if (found === undefined) throw invalid("args", `trajectory: no conversation ${key} here`);
				return { harness: value, conversation: found };
			};
			const followed = self.get(FollowedTasks, {});
			return {
				tasks: () => followed.graph,
				steps: async ({ conversation, before, limit }, ctx): Promise<StepsPage> => {
					const { conversation: found } = await open(conversation, ctx);
					const page = await found.entries(
						// Cast: an entry id is Durable's branded number; the wire gives a plain one, checked by the schema.
						{ ...(before === undefined ? {} : { maxEntryId: (before - 1) as EntryId }), order: "descending" },
						limit,
						undefined,
						ctx,
					);
					return { steps: page.items.map(stepOf).reverse(), more: page.next !== undefined };
				},
				entry: async ({ conversation, entry }, ctx) => {
					const { conversation: found } = await open(conversation, ctx);
					// Cast: an entry id is Durable's branded number; the wire gives a plain one, checked by the schema.
					const id = entry as EntryId;
					const page = await found.entries({ minEntryId: id, maxEntryId: id }, 1, undefined, ctx);
					const record = page.items[0];
					if (record === undefined)
						throw invalid("args", `trajectory: no entry ${entry} in conversation ${conversation}`);
					return rawJson(record);
				},
				tools: async ({ conversation: key }, ctx): Promise<ToolCatalog> => {
					const { conversation: found } = await open(key, ctx);
					return toolsInEffect(await found.context(ctx));
				},
			};
		},
		{ admit: admitBySessionAccess(TrajectoryRead) },
	);
}

/**
 * The tool declarations the conversation's model has now: its context's system messages replayed in order, as pi-ai's
 * `getCurrentSystemMessage` does (tools removed, then added).
 */
function toolsInEffect(view: ContextView): ToolCatalog {
	const tools = new Map<string, ToolDeclaration>();
	view.entries.forEach((_entry, at) => {
		const system = (view.contributions[at] ?? []).filter((message) => message.role === "system");
		for (const message of system) {
			for (const tool of message.toolsRemoved ?? []) tools.delete(tool.name);
			for (const tool of message.toolsAdded ?? [])
				tools.set(tool.name, {
					name: tool.name,
					description: tool.description,
					parameters: rawJson(tool.parameters),
				});
		}
	});
	return { tools: [...tools.values()] };
}
