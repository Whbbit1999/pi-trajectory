// The trajectory plugin's worker facet: `TrajectoryRead`, the session's Durable read behind the Trajectory pane.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveTrajectoryRead } from "./session-read.ts";

export default defineFacet((host) => {
	serveTrajectoryRead(host);
});
