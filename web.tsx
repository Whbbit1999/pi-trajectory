// The trajectory plugin's web facet: the Trajectory pane, offered in each session area's "+" menu while the plugin
// is on.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { StepsIcon } from "@earendil-works/pi-roam/v1/web";
import { SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { TrajectoryPane } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { TrajectoryPaneView } from "./trajectory-pane.tsx";

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({
			token: TrajectoryPane,
			title: messages.message("title"),
			icon: StepsIcon,
			component: TrajectoryPaneView,
		}),
	]);
	self.contribute(Translations, messages.translations);
});
