// The trajectory plugin's web contract: its side entry's token, so another page part can open a session's Trajectory
// pane beside it.

import { plugin } from "@earendil-works/pi-roam/v1/web";

/** The plugin's names on the page. */
const trajectoryWeb = plugin("wangmou.trajectory");

/** The Trajectory pane, a side entry of `SessionParts`: one conversation's runs as a timeline and a ledger. */
export const TrajectoryPane = trajectoryWeb.sidePart<undefined>("pane");
