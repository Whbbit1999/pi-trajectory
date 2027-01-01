// The trajectory plugin's texts people read: the pane's toolbar, ledger, timeline and record inspector.

import { formatBytes, formatNumber, formatTime } from "@earendil-works/pi-roam/v1";
import { trajectoryPlugin } from "./plugin.ts";

/** A moment with its date, to the second. */
const MOMENT: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "medium" };
/** A time of day to the second, 24-hour. */
const CLOCK: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" };
/** A count shortened (12.3K). */
const COMPACT: Intl.NumberFormatOptions = { notation: "compact", maximumFractionDigits: 1 };
/** A rate per second, one decimal at most. */
const RATE: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };
/** A cost in US dollars, small amounts to four places. */
const DOLLARS: Intl.NumberFormatOptions = { style: "currency", currency: "USD", maximumFractionDigits: 4 };

/** A span of milliseconds the way the view shows it: 840 ms, 2.4 s, 3 min 12 s. */
function duration(ms: number): string {
	if (ms < 1000) return `${formatNumber(Math.round(ms))} ms`;
	if (ms < 60_000) return `${formatNumber(Math.round(ms / 100) / 10)} s`;
	const minutes = Math.floor(ms / 60_000);
	return `${formatNumber(minutes)} min ${formatNumber(Math.round((ms % 60_000) / 1000))} s`;
}

/** The trajectory plugin's texts, by key. */
export const messages = trajectoryPlugin.messages({
	en: {
		title: "Trajectory",
		loading: "Loading…",
		refresh: "Refresh",
		noAccess: "Trajectory needs Editor on this session: it shows the agents' prompt and all the session stores.",
		conversation: "Conversation",
		conversationName: (name: string, key: string) => `${name} · ${key}`,
		main: "Main",
		loadEarlier: "Load earlier entries",
		noEntries: "Nothing here yet.",
		entry: (n: number) => `Entry ${formatNumber(n)}`,

		// Toolbar
		toolbarAria: "Trajectory toolbar",
		duration: "Duration",
		useActualDuration: "Use actual duration",
		useEqualWidth: "Use equal-width operations",
		turns: "Turns",
		expandTurns: "Expand turns",
		collapseTurns: "Collapse turns",
		calls: "Calls",
		expandCalls: "Expand calls",
		collapseCalls: "Collapse calls",
		subCalls: "Subcalls",
		expandSubCalls: "Expand subcalls",
		collapseSubCalls: "Collapse subcalls",
		search: "Search trajectory",
		searchPlaceholder: "Search",

		// Kinds
		kindSystem: "SYSTEM",
		kindUser: "USER",
		kindAssistant: "ASSISTANT",
		kindTool: "TOOL",
		kindSubtool: "SUBTOOL",
		kindCompacted: "COMPACTED",
		kindContext: "CONTEXT",

		// Timeline
		laneInput: "USER",
		laneModel: "MODEL",
		laneTool: "TOOL",
		timelineAria: "Trajectory timeline",
		timelineOverviewAria: "Timeline overview; drag horizontally to focus events",
		noTimingData: "No timing data",
		timelineTotal: (d: string) => `Total ${d}`,
		timelineStarted: (time: string) => `Started ${time}`,
		timelineRange: (from: string, to: string) => `Range ${from} – ${to}`,

		// Ledger
		colEvent: "Event",
		colContent: "Content",
		initialSystemPrompt: "Initial System Prompt",
		promptChanged: (set: readonly string[], removed: readonly string[], toolsAdded: number, toolsRemoved: number) => {
			const parts = [
				set.length > 0 ? `set ${set.join(", ")}` : undefined,
				removed.length > 0 ? `removed ${removed.join(", ")}` : undefined,
				toolsAdded > 0 ? `${formatNumber(toolsAdded)} ${toolsAdded === 1 ? "tool" : "tools"} added` : undefined,
				toolsRemoved > 0
					? `${formatNumber(toolsRemoved)} ${toolsRemoved === 1 ? "tool" : "tools"} removed`
					: undefined,
			].filter((part) => part !== undefined);
			return parts.length === 0 ? "Prompt changed" : `Prompt changed: ${parts.join("; ")}`;
		},
		compacted: "Context compacted",
		reset: "Context reset",
		running: "Running…",
		imageOnly: "(image)",
		thinkingOnly: "(thinking)",
		turn: (n: number) => `Turn ${n}`,
		turnShort: (n: number) => `T${n}`,
		turnSummary: (records: number, d: string) =>
			`${formatNumber(records)} ${records === 1 ? "record" : "records"} · ${d}`,
		request: (n: number) => `Request #${n}`,
		toolCallsCount: (n: number) => `${formatNumber(n)} ${n === 1 ? "tool call" : "tool calls"}`,
		subCallsCount: (n: number) => `${formatNumber(n)} ${n === 1 ? "subcall" : "subcalls"}`,
		subCallStatusOk: "ok",
		subCallStatusError: (error: string | null) => (error === null ? "error" : `error: ${error}`),
		subCallStatusUnfinished: "unfinished",

		// Inspector
		detailsTitle: "Event details",
		closeDetails: "Close details",
		recordLocation: (turn: number, entry: number) => `Turn ${turn} · Entry #${formatNumber(entry)}`,
		tabSummary: "Summary",
		tabPayload: "Payload",
		tabResult: "Result",
		tabSchema: "Schema",
		tabTiming: "Timing",
		status: "Status",
		ok: "OK",
		failed: "Failed",
		pending: "Pending",
		role: "Role",
		time: "Time",
		started: "Started",
		ended: "Ended",
		durationLabel: "Duration",
		model: "Model",
		provider: "Provider",
		responseModel: "Responded as",
		api: "API",
		stopReason: "Stop reason",
		thinkingLevel: "Thinking level",
		inputTokens: "Input tokens",
		outputTokens: "Output tokens",
		cacheRead: "Cache read",
		cacheWrite: "Cache write",
		reasoningTokens: "Reasoning tokens",
		cost: "Cost",
		text: "Text",
		thinking: "Thinking",
		tool: "Tool",
		callId: "Call",
		arguments: "Arguments",
		result: "Result",
		chars: "Characters",
		images: "Images",
		sections: "Sections set",
		removed: "Sections removed",
		toolsAdded: "Tools added",
		toolsRemoved: "Tools removed",
		contentChars: "Prompt characters",
		error: "Error",
		entryKind: "Entry kind",
		tokensPerSecond: "Output rate",
		none: "None",
		noResult: "No result recorded.",
		subcallNoResult: "Results of subcalls are not recorded.",
		noSchema: "No schema recorded for this tool.",
		nothingRecorded: "Nothing recorded.",
		rawEntry: "Entry",
		schemaDescription: "Description",
		schemaParameters: "Parameters",
		copy: "Copy",
		copied: "Copied",

		// Formatters
		count: (n: number) => formatNumber(n),
		compact: (n: number) => formatNumber(n, COMPACT),
		tokens: (n: number) => `${formatNumber(n)} tokens`,
		charsCount: (n: number) => `${formatNumber(n)} characters`,
		bytes: (n: number) => formatBytes(n),
		durationMs: (ms: number) => duration(ms),
		clock: (at: number) => formatTime(at, CLOCK),
		moment: (at: number) => formatTime(at, MOMENT),
		dollars: (n: number) => formatNumber(n, DOLLARS),
		rate: (n: number) => `${formatNumber(n, RATE)} tok/s`,
	},
	"zh-Hans": {
		title: "轨迹",
		loading: "加载中…",
		refresh: "刷新",
		noAccess: "轨迹视图需要该会话的编辑权限：它会显示 agent 的提示词和会话的全部存储内容。",
		conversation: "对话",
		conversationName: (name: string, key: string) => `${name} · ${key}`,
		main: "主对话",
		loadEarlier: "加载更早的记录",
		noEntries: "还没有记录。",
		entry: (n: number) => `记录 ${formatNumber(n)}`,

		// Toolbar
		toolbarAria: "轨迹工具栏",
		duration: "时长",
		useActualDuration: "使用实际时长",
		useEqualWidth: "使用等宽操作",
		turns: "轮次",
		expandTurns: "展开所有轮次",
		collapseTurns: "收起所有轮次",
		calls: "调用",
		expandCalls: "展开所有调用",
		collapseCalls: "收起所有调用",
		subCalls: "子调用",
		expandSubCalls: "展开所有子调用",
		collapseSubCalls: "收起所有子调用",
		search: "搜索轨迹",
		searchPlaceholder: "搜索",

		// Kinds
		kindSystem: "系统",
		kindUser: "用户",
		kindAssistant: "助手",
		kindTool: "工具",
		kindSubtool: "子工具",
		kindCompacted: "已压缩",
		kindContext: "上下文",

		// Timeline
		laneInput: "用户",
		laneModel: "模型",
		laneTool: "工具",
		timelineAria: "轨迹时间线",
		timelineOverviewAria: "时间线概览；水平拖动可聚焦事件",
		noTimingData: "无计时数据",
		timelineTotal: (d: string) => `总计 ${d}`,
		timelineStarted: (time: string) => `开始于 ${time}`,
		timelineRange: (from: string, to: string) => `范围 ${from} – ${to}`,

		// Ledger
		colEvent: "事件",
		colContent: "内容",
		initialSystemPrompt: "初始系统提示词",
		promptChanged: (set: readonly string[], removed: readonly string[], toolsAdded: number, toolsRemoved: number) => {
			const parts = [
				set.length > 0 ? `设置 ${set.join("、")}` : undefined,
				removed.length > 0 ? `移除 ${removed.join("、")}` : undefined,
				toolsAdded > 0 ? `新增 ${formatNumber(toolsAdded)} 个工具` : undefined,
				toolsRemoved > 0 ? `移除 ${formatNumber(toolsRemoved)} 个工具` : undefined,
			].filter((part) => part !== undefined);
			return parts.length === 0 ? "提示词已变更" : `提示词已变更：${parts.join("；")}`;
		},
		compacted: "上下文已压缩",
		reset: "上下文已重置",
		running: "运行中…",
		imageOnly: "（图片）",
		thinkingOnly: "（思考）",
		turn: (n: number) => `第 ${n} 轮`,
		turnShort: (n: number) => `T${n}`,
		turnSummary: (records: number, d: string) => `${formatNumber(records)} 条记录 · ${d}`,
		request: (n: number) => `请求 #${n}`,
		toolCallsCount: (n: number) => `${formatNumber(n)} 个工具调用`,
		subCallsCount: (n: number) => `${formatNumber(n)} 个子调用`,
		subCallStatusOk: "成功",
		subCallStatusError: (error: string | null) => (error === null ? "失败" : `失败：${error}`),
		subCallStatusUnfinished: "未完成",

		// Inspector
		detailsTitle: "事件详情",
		closeDetails: "关闭详情",
		recordLocation: (turn: number, entry: number) => `第 ${turn} 轮 · 记录 #${formatNumber(entry)}`,
		tabSummary: "概述",
		tabPayload: "参数",
		tabResult: "结果",
		tabSchema: "Schema",
		tabTiming: "计时",
		status: "状态",
		ok: "正常",
		failed: "失败",
		pending: "等待中",
		role: "角色",
		time: "时间",
		started: "开始",
		ended: "结束",
		durationLabel: "耗时",
		model: "模型",
		provider: "提供方",
		responseModel: "响应模型",
		api: "API",
		stopReason: "停止原因",
		thinkingLevel: "思考等级",
		inputTokens: "输入 tokens",
		outputTokens: "输出 tokens",
		cacheRead: "缓存读取",
		cacheWrite: "缓存写入",
		reasoningTokens: "推理 tokens",
		cost: "费用",
		text: "文本",
		thinking: "思考",
		tool: "工具",
		callId: "调用",
		arguments: "参数",
		result: "结果",
		chars: "字符数",
		images: "图片",
		sections: "设置的段落",
		removed: "移除的段落",
		toolsAdded: "新增工具",
		toolsRemoved: "移除工具",
		contentChars: "提示词字符数",
		error: "错误",
		entryKind: "记录类型",
		tokensPerSecond: "输出速率",
		none: "无",
		noResult: "没有记录结果。",
		subcallNoResult: "子调用的结果不会被记录。",
		noSchema: "没有记录该工具的 Schema。",
		nothingRecorded: "没有记录内容。",
		rawEntry: "记录",
		schemaDescription: "描述",
		schemaParameters: "参数",
		copy: "复制",
		copied: "已复制",

		// Formatters
		count: (n: number) => formatNumber(n),
		compact: (n: number) => formatNumber(n, COMPACT),
		tokens: (n: number) => `${formatNumber(n)} tokens`,
		charsCount: (n: number) => `${formatNumber(n)} 字符`,
		bytes: (n: number) => formatBytes(n),
		durationMs: (ms: number) => duration(ms),
		clock: (at: number) => formatTime(at, CLOCK),
		moment: (at: number) => formatTime(at, MOMENT),
		dollars: (n: number) => formatNumber(n, DOLLARS),
		rate: (n: number) => `${formatNumber(n, RATE)} tok/s`,
	},
});
