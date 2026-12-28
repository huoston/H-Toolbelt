/**
 * H-Toolbelt — the in-panel help text, one entry per tool section.
 *
 * Product copy, kept apart from the markup so it can be read and edited as text.
 * `ToolSection.svelte` renders each entry; the headings around the lists live
 * there.
 *
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-11-05
 * Modified: 2026-12-28
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export interface HelpTerm {
  term: string;
  text: string;
}

export interface HelpEntry {
  summary: string;
  steps: string[];
  terms?: HelpTerm[];
  notes: string[];
}

export const HELP: {
  easings: HelpEntry;
  dynamics: HelpEntry;
  sequencer: HelpEntry;
  loops: HelpEntry;
  timing: HelpEntry;
  anchor: HelpEntry;
  align: HelpEntry;
} = {
  easings: {
    summary:
      "Shapes the timing between keyframes with a curve, using After Effects' own keyframe easing — no expressions.",
    steps: [
      "In the timeline, select two or more keyframes on an animated property.",
      "Refresh and review the target. Each segment uses adjacent pairs. Pass through adapts internal curves for runs of at least three keys.",
      "Choose a family and direction. Drag a handle or focus it and use arrow keys (0.01, or 0.1 with Shift).",
      "Review Curve or Sequence, then click Apply easing.",
    ],
    notes: [
      "Use scalar values or linear 2D Position. Pass through stops at sharp turns, pauses and reversals.",
      "HOLD boundaries, expressions, roving and linked temporal handles can prevent application.",
      "Overshoots (bounce, elastic) cannot be keyframe curves — see Dynamics.",
    ],
  },

  dynamics: {
    summary:
      "Use Penner between keys or add a velocity-driven response after each key.",
    steps: [
      "In the timeline, select an animated property by its name (for example Position), with two or more keyframes.",
      "Between keyframes previews Back, Elastic or Bounce. Choose a direction and click Apply Penner for every interval.",
      "After keyframes uses native arrival speed. Choose Bounce or Elastic and an intensity, then click Apply dynamics.",
    ],
    notes: [
      "If every keyframe is reached with an eased arrival (Easy Ease, any Out or In-Out curve), there is no speed left to bounce with and the property is skipped with a message. If only some are, it applies and says how many arrivals will not bounce. Very short segments (for Easy Ease, under about 9 frames) still keep a little speed, so they bounce weakly instead of being skipped.",
      "Penner works with Easy Ease. Hold intervals, curved paths, automatic spatial handles and roving keys are skipped.",
      "Apply or remove Penner, Dynamics and Loop independently. Refresh to inspect the selected properties.",
      "Clear all expressions removes every expression on the selected properties, including ones you wrote yourself.",
    ],
  },

  sequencer: {
    summary: "Staggers the selected layers in time, one after another.",
    steps: [
      "Select two or more layers.",
      "Set Offset: the number of frames between one layer and the next.",
      "Choose an order, then click Sequence layers.",
    ],
    notes: [
      "Layers slide whole: their keyframes move with them and nothing is trimmed.",
      "The first layer in the chosen order stays where it is.",
      "Random uses the Seed: the same seed always gives the same order. Use the next-seed button for a new one.",
      "Locked layers are skipped.",
    ],
  },

  timing: {
    summary: "Change image cadence on layers or edit selected keyframes in one Undo group.",
    steps: [
      "Choose Frame-Rate Match for whole layers. Select individual keys for the other operations.",
      "For Reverse and Retime select at least two consecutive keys per property.",
      "Set the frame rate or duration percentage where shown, then press the action button.",
    ],
    notes: [
      "Posterize Time affects the image at its place in the effect stack. Later transforms may still move every frame.",
      "Use numeric properties or straight, combined 2D layer Position with independent handles.",
      "Expressions, roving keys and collisions prevent edits. Connections to other keys can change.",
    ],
  },

  loops: {
    summary:
      "Repeats the keyframed animation of a property beyond its keyframes, with a loop expression.",
    steps: [
      "In the timeline, select an animated property by its name, with two or more keyframes.",
      "Pick a loop type and a direction: Out repeats after the last keyframe, In before the first.",
      "Optional: Keys limits how much of the animation loops, counted from the end for Out or from the start for In (1 = two keyframes). 0 loops everything. Continue does not use it.",
      "Click Apply, then play past the last keyframe (Out) or before the first (In). The layer must extend beyond the animation, or there is nothing to see.",
    ],
    terms: [
      {
        term: "Cycle",
        text: "Plays the animation again from the start. Different endpoint values can cause a jump.",
      },
      {
        term: "Ping-Pong",
        text: "Plays it forwards, then backwards, and repeats.",
      },
      {
        term: "Offset",
        text: "Repeats it, each time starting where the previous one ended. Good for walks, steps and rotation that keeps adding up.",
      },
      {
        term: "Continue",
        text: "Extrapolates from the last key (Out) or first key (In). The active base, including Penner, must have enough endpoint speed.",
      },
    ],
    notes: [
      "Out changes nothing before the last keyframe; In changes nothing after the first.",
      "Apply or remove Loop independently of Penner and Dynamics. Clear all expressions also deletes hand-written expressions.",
    ],
  },

  anchor: {
    summary:
      "Click a grid point to move the anchor immediately on each eligible selected layer.",
    steps: [
      "Select whole layer rows in the timeline. Selecting a group under Contents switches to group mode.",
      "Park the playhead on the frame you want to measure.",
      "Click one of the nine points or press Enter or Space on its button. One Undo reverses the batch.",
    ],
    notes: [
      "Each layer uses its own bounds. The diagram is illustrative. Check the message for skipped targets.",
      "Position compensation keeps static artwork in place. Animated Position keeps its path shape, key times and eases. Animated rotation or scale can change other frames.",
      "A shape group works when it is its layer's only top-level group, is not rotated or scaled to zero, and its transform is not animated.",
      "The tool skips enabled Position expressions, animated anchors, separated dimensions, 3D layers with X or Y rotation or nonzero Orientation, cameras, lights and unusable bounds.",
    ],
  },

  align: {
    summary: "Align layers or whole shape groups at the current frame.",
    steps: [
      "Select layers or top-level groups under Contents in one shape layer.",
      "Choose Comp for the frame or Selection for the combined bounds.",
      "Click an alignment or distribution button to move immediately. Undo each move separately.",
    ],
    notes: [
      "Distribution spaces centers and needs two targets for Comp or three for Selection.",
      "Animated layers keep their motion path. Use unparented 2D layers with combined Position.",
      "Each group needs one static path and a static transform with zero skew. Remove path filters first.",
      "Group bounds exclude strokes and effects.",
    ],
  },
};
