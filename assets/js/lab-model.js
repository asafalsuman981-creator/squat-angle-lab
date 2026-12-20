/**
 * Squat Angle Lab — assets/js/lab-model.js
 * Core planar biomechanics model.
 *
 * Deterministic. No network. No AI. No backend.
 * This is a 2D side-view estimate, not a form check.
 */

export const MODEL_VERSION = "1.0.0";

export const LIMITS = {
  depth:  { min: 60,  max: 140, step: 1,    unit: "°" },
  stance: { min: 0.8, max: 2.0, step: 0.05, unit: "× shoulder width" },
  lean:   { min: 0,   max: 45,  step: 1,    unit: "°" },
};

export const DEFAULTS = { depth: 90, stance: 1.1, lean: 0 };
export const REFERENCE = { depth: 90, stance: 1.1, lean: 0 };

export const STANCE_PRESETS = { narrow: 0.8, hip: 1.1, wide: 1.6 };
export const DEPTH_PRESETS  = { ninety: 90, belowParallel: 100, full: 125 };
export const LEAN_PRESETS   = { upright: 0, lean: 15, hinge: 30 };

/* Rough adult proportions in cm. Real limb lengths change the numbers. */
export const FEMUR_CM = 45;
export const TIBIA_CM = 45;

export const ASSUMPTIONS = [
  "2D side-view model. The camera sits level with the hip and the view is planar.",
  "Femur and tibia are each 45 cm. Real limb lengths change the numbers.",
  "The shank stays vertical for the depth estimate. Ankle mobility is not modeled.",
  "Stance width is a ratio to shoulder width, not an absolute measurement.",
  "Knee angle is flexion from a straight leg: 0° straight, 180° fully folded.",
];

const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const degToRad = (deg) => (deg * Math.PI) / 180;

export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function parseStance(value) {
  if (typeof value === "string") {
    const key = value.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(STANCE_PRESETS, key)) {
      return STANCE_PRESETS[key];
    }
  }
  return value;
}

function signed(n, unit = "") {
  const r = round1(n);
  if (r === 0) return `0${unit}`;
  return `${r > 0 ? "+" : ""}${r}${unit}`;
}

export function normalizeState(input = {}) {
  const raw = input || {};
  const depth = clamp(raw.depth ?? DEFAULTS.depth, LIMITS.depth.min, LIMITS.depth.max);
  const stanceInput = parseStance(raw.stance ?? DEFAULTS.stance);
  const stanceNum = Number(stanceInput);
  const stance = Number.isFinite(stanceNum)
    ? clamp(stanceNum, LIMITS.stance.min, LIMITS.stance.max)
    : DEFAULTS.stance;
  const lean = clamp(raw.lean ?? DEFAULTS.lean, LIMITS.lean.min, LIMITS.lean.max);

  return {
    depth: Math.round(depth),
    stance: round2(stance),
    lean: Math.round(lean),
  };
}

export function computeModel(input = {}) {
  const state = normalizeState(input);
  const depthRad = degToRad(state.depth);
  const hipHeightCm = round1(TIBIA_CM + FEMUR_CM * Math.cos(depthRad));
  const kneeHeightCm = TIBIA_CM;
  const depthOffsetCm = round1(kneeHeightCm - hipHeightCm);

  let depthLabel;
  if (depthOffsetCm < -2) depthLabel = "above parallel";
  else if (depthOffsetCm > 2) depthLabel = "below parallel";
  else depthLabel = "at parallel";

  let stanceLabel;
  if (state.stance < 0.9) stanceLabel = "narrow";
  else if (state.stance > 1.3) stanceLabel = "wide";
  else stanceLabel = "hip-width";

  let torsoLabel;
  if (state.lean < 10) torsoLabel = "upright";
  else if (state.lean <= 25) torsoLabel = "moderate lean";
  else torsoLabel = "heavy lean";

  return {
    version: MODEL_VERSION,
    state,
    readouts: {
      kneeAngleDeg: state.depth,
      depthOffsetCm,
      depthLabel,
      stanceRatio: state.stance,
      stanceLabel,
      torsoAngleDeg: state.lean,
      torsoLabel,
    },
    geometry: {
      femurCm: FEMUR_CM,
      tibiaCm: TIBIA_CM,
      hipHeightCm,
      kneeHeightCm,
    },
    assumptions: ASSUMPTIONS,
  };
}

export function describeDelta(input = {}) {
  const now = computeModel(input);
  const ref = computeModel(REFERENCE);

  const dKnee = now.readouts.kneeAngleDeg - ref.readouts.kneeAngleDeg;
  const dDepth = round1(now.readouts.depthOffsetCm - ref.readouts.depthOffsetCm);
  const dStance = round2(now.readouts.stanceRatio - ref.readouts.stanceRatio);
  const dLean = now.readouts.torsoAngleDeg - ref.readouts.torsoAngleDeg;

  const kneeSentence = dKnee === 0
    ? "Knee angle matches the reference at 90°."
    : `Knee angle moves from 90° to ${now.readouts.kneeAngleDeg}° (${signed(dKnee, "°")}).`;

  let depthSentence;
  if (dDepth === 0) {
    depthSentence = "Hips sit at the same height as the reference: at parallel.";
  } else if (dDepth > 0) {
    depthSentence = `Hips are ${dDepth} cm lower than the reference, which puts them ${now.readouts.depthLabel}.`;
  } else {
    depthSentence = `Hips are ${Math.abs(dDepth)} cm higher than the reference, which puts them ${now.readouts.depthLabel}.`;
  }

  let stanceSentence;
  if (dStance === 0) {
    stanceSentence = "Stance matches the reference width.";
  } else if (dStance > 0) {
    stanceSentence = `Stance is ${dStance.toFixed(2)} shoulder widths wider than the reference.`;
  } else {
    stanceSentence = `Stance is ${Math.abs(dStance).toFixed(2)} shoulder widths narrower than the reference.`;
  }

  let torsoSentence;
  if (dLean === 0) {
    torsoSentence = "Torso is upright, same as the reference.";
  } else if (dLean > 0) {
    torsoSentence = `Torso leans ${dLean}° further forward than the reference.`;
  } else {
    torsoSentence = `Torso is ${Math.abs(dLean)}° more upright than the reference.`;
  }

  const items = [
    { id: "knee",   label: "Knee angle", delta: dKnee,   unit: "°",          sentence: kneeSentence },
    { id: "depth",  label: "Hip depth",  delta: dDepth,  unit: "cm",         sentence: depthSentence },
    { id: "stance", label: "Stance",     delta: dStance, unit: "× shoulder", sentence: stanceSentence },
    { id: "torso",  label: "Torso lean", delta: dLean,   unit: "°",          sentence: torsoSentence },
  ];

  return {
    items,
    summary: items.map((item) => item.sentence).join(" "),
  };
}

export function getFault(input = {}) {
  const s = normalizeState(input);

  if (s.lean >= 30 && s.depth >= 100) {
    return {
      id: "forward-collapse",
      label: "Torso collapsing forward at depth",
      note: "Illustrative fault only. Real lifts depend on limb lengths, mobility, and load placement.",
    };
  }

  if (s.depth >= 120 && s.stance <= 0.9) {
    return {
      id: "narrow-deep",
      label: "Narrow stance at very deep knee flexion",
      note: "Illustrative fault only. Many lifters need a wider base or more ankle range to hold this depth.",
    };
  }

  if (s.depth >= 120 && s.lean <= 5) {
    return {
      id: "upright-deep",
      label: "Fully upright torso at very deep knee flexion",
      note: "Illustrative fault only. Heels often lift here. Check ankle mobility and stance before copying it.",
    };
  }

  return null;
}

export function stateToParams(input = {}) {
  const s = normalizeState(input);
  const p = new URLSearchParams();
  p.set("depth", String(s.depth));
  p.set("stance", String(s.stance));
  p.set("lean", String(s.lean));
  return `?${p.toString()}`;
}

export function paramsToState(params) {
  const p = params instanceof URLSearchParams ? params : new URLSearchParams(params || "");
  const out = { ...DEFAULTS };

  if (p.has("depth") && p.get("depth") !== "") out.depth = p.get("depth");
  if (p.has("stance") && p.get("stance") !== "") out.stance = p.get("stance");
  if (p.has("lean") && p.get("lean") !== "") out.lean = p.get("lean");

  return normalizeState(out);
}
