/**
 * H-Toolbelt — workspace registry.
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import type { Component } from "svelte";
import type { TabId } from "./tabs";
import type { HelpEntry } from "./help";
import type { IconName } from "./icons/icons";
import { HELP } from "./help";
import EasingsPanel from "./tools/EasingsPanel.svelte";
import ExpressionsPanel from "./tools/ExpressionsPanel.svelte";
import SequencePanel from "./tools/SequencePanel.svelte";
import LoopPanel from "./tools/LoopPanel.svelte";
import TimingPanel from "./tools/TimingPanel.svelte";
import AnchorPanel from "./tools/AnchorPanel.svelte";
import AlignPanel from "./tools/AlignPanel.svelte";

interface Tool {
  id: string;
  group: TabId;
  name: string;
  component: Component<{ active: boolean }>;
  help: HelpEntry;
  icon: IconName;
}

export const TOOLS = [
  { id: "easing", group: "motion", name: "Easing", component: EasingsPanel, help: HELP.easings, icon: "tab-motion" },
  { id: "dynamics", group: "motion", name: "Dynamics", component: ExpressionsPanel, help: HELP.dynamics, icon: "pulse" },
  { id: "sequence", group: "motion", name: "Sequencer", component: SequencePanel, help: HELP.sequencer, icon: "stagger" },
  { id: "loops", group: "motion", name: "Loops", component: LoopPanel, help: HELP.loops, icon: "repeat" },
  { id: "timing", group: "motion", name: "Timing", component: TimingPanel, help: HELP.timing, icon: "clock" },
  { id: "anchor", group: "transform", name: "Anchor Point", component: AnchorPanel, help: HELP.anchor, icon: "tab-transform" },
  { id: "align", group: "transform", name: "Align", component: AlignPanel, help: HELP.align, icon: "align-left" },
] as const satisfies readonly Tool[];
