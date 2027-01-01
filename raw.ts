// A record's whole entry, as `TrajectoryRead.entry` sends it (plain JSON), read defensively for the record inspector:
// its model messages, the text and thinking of one, and a tool call's result text.

/** One content part of a model message. */
export type RawPart = {
	readonly type?: string;
	readonly text?: string;
	readonly thinking?: string;
	readonly id?: string;
	readonly name?: string;
	readonly arguments?: unknown;
	readonly mimeType?: string;
};

/** One model message of a raw entry. */
export type RawMessage = {
	readonly role?: string;
	readonly content?: string | readonly RawPart[];
	readonly toolCallId?: string;
	readonly toolName?: string;
	readonly isError?: boolean;
	readonly [key: string]: unknown;
};

/** A raw entry record as `TrajectoryRead.entry` sends it. */
export type RawEntry = {
	readonly id?: number;
	readonly kind?: string;
	readonly model?: readonly RawMessage[];
	readonly data?: unknown;
	readonly [key: string]: unknown;
};

/** The message at `index` of the entry's `model`, when there is one. */
export function rawMessageOf(entry: RawEntry | undefined, index: number | null): RawMessage | undefined {
	if (entry === undefined || index === null) return undefined;
	return entry.model?.[index];
}

/** The text of a message's text parts. */
export function rawTextOf(message: RawMessage | undefined): string {
	if (message === undefined) return "";
	const content = message.content;
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content.map((part) => (part.type === "text" ? (part.text ?? "") : "")).join("");
}

/** The thinking of a message's thinking parts. */
export function rawThinkingOf(message: RawMessage | undefined): string {
	if (message === undefined || typeof message.content === "string" || !Array.isArray(message.content)) return "";
	return message.content.map((part) => (part.type === "thinking" ? (part.thinking ?? "") : "")).join("");
}

/** How many image parts a message has. */
export function rawImagesOf(message: RawMessage | undefined): number {
	if (message === undefined || typeof message.content === "string" || !Array.isArray(message.content)) return 0;
	return message.content.filter((part) => part.type === "image").length;
}

/** The text of the tool result for `callId` in the entry's model messages, `null` when none is there. */
export function rawToolResultText(entry: RawEntry | undefined, callId: string | null): string | null {
	if (entry === undefined || callId === null) return null;
	for (const message of entry.model ?? []) {
		if (message.role === "toolResult" && message.toolCallId === callId) return rawTextOf(message);
	}
	return null;
}
