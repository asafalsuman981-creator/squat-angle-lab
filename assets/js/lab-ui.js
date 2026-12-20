/**
 * Squat Angle Lab — assets/js/lab-ui.js
 * DOM controller for the interactive lab.
 *
 * Wires sliders, readouts, delta rows, fault ghost, presets, reset,
 * deep links, and the copy-link button.
 * Dispatches "lab:state" so the SVG rig (Step 5) can redraw.
 *
 * Deterministic. No network. No AI. No backend.
 */

import {
  DEFAULTS,
  normalizeState,
  computeModel,
  describeDelta,
  getFault,
  stateToParams,
  paramsToState,
} from "./lab-model.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function setText(el, text) {
  if (el) el.textContent = text;
}

function readSliders() {
  const depth = Number($("#depth-slider")?.value ?? DEFAULTS.depth);
  const stance = Number($("#stance-slider")?.value ?? DEFAULTS.stance);
  const lean = Number($("#lean-slider")?.value ?? DEFAULTS.lean);
  return normalizeState({ depth, stance, lean });
}

function writeSliders(state) {
  const d = $("#depth-slider");
  const s = $("#stance-slider");
  const l = $("#lean-slider");
  if (d) d.value = String(state.depth);
  if (s) s.value = String(state.stance);
  if (l) l.value = String(state.lean);
}

function kneeNote(deg) {
  if (deg < 80) return "shallow";
  if (deg < 100) return "near 90°";
  if (deg < 120) return "below parallel";
  return "deep flexion";
}

function formatDelta(item) {
  const n = Number(item.delta) || 0;
  const abs = Math.abs(n);
  const val = item.id === "stance" ? abs.toFixed(2) : abs.toFixed(1);
  if (n === 0) return `0${item.unit}`;
  return `${n > 0 ? "+" : "-"}${val}${item.unit}`;
}

function render(state, options = {}) {
  const model = computeModel(state);
  const delta = describeDelta(state);
  const fault = getFault(state);

  /* Slider value labels */
  setText($("#depth-value"), `${model.readouts.kneeAngleDeg}°`);
  setText($("#stance-value"), `${model.readouts.stanceRatio.toFixed(2)}×`);
  setText($("#lean-value"), `${model.readouts.torsoAngleDeg}°`);

  /* Readout rail */
  setText($("#readout-knee"), `${model.readouts.kneeAngleDeg}°`);
  setText($("#readout-knee-note"), kneeNote(model.readouts.kneeAngleDeg));
  setText(
    $("#readout-depth"),
    `${model.readouts.depthOffsetCm >= 0 ? "+" : ""}${model.readouts.depthOffsetCm} cm`
  );
  setText($("#readout-depth-note"), model.readouts.depthLabel);
  setText($("#readout-stance"), `${model.readouts.stanceRatio.toFixed(2)}×`);
  setText($("#readout-stance-note"), model.readouts.stanceLabel);
  setText($("#readout-torso"), `${model.readouts.torsoAngleDeg}°`);
  setText($("#readout-torso-note"), model.readouts.torsoLabel);

  /* Delta rows */
  for (const item of delta.items) {
    const row = document.querySelector(`[data-delta-id="${item.id}"]`);
    if (!row) continue;
    setText(row.querySelector("[data-delta-value]"), formatDelta(item));
    setText(row.querySelector("[data-delta-sentence]"), item.sentence);
  }

  /* Fault ghost */
  const ghost = $("#fault-ghost");
  const ghostToggle = $("#ghost-toggle");
  const ghostOn = !ghostToggle || ghostToggle.checked;
  if (ghost) {
    if (fault && ghostOn) {
      ghost.hidden = false;
      ghost.dataset.faultId = fault.id;
      setText(ghost.querySelector("[data-fault-label]"), fault.label);
      setText(ghost.querySelector("[data-fault-note]"), fault.note);
    } else {
      ghost.hidden = true;
      ghost.dataset.faultId = "";
    }
  }

  /* Stage data attributes — SVG rig can react via CSS or JS */
  const stage = $("#lab-stage");
  if (stage) {
    stage.dataset.depth = String(model.state.depth);
    stage.dataset.stance = String(model.state.stance);
    stage.dataset.lean = String(model.state.lean);
  }

  /* Broadcast for the SVG rig (Step 5) */
  document.dispatchEvent(
    new CustomEvent("lab:state", {
      detail: { state: model.state, readouts: model.readouts, fault },
    })
  );

  /* Optional URL update — only on share, not on every input */
  if (options.updateUrl) {
    const url = new URL(window.location.href);
    url.search = stateToParams(model.state);
    window.history.replaceState({}, "", url);
  }
}

function applyPreset(group, value) {
  const s = readSliders();
  if (group === "depth") s.depth = value;
  else if (group === "stance") s.stance = value;
  else if (group === "lean") s.lean = value;
  writeSliders(normalizeState(s));
  render(readSliders());
}

function handleInput() {
  render(readSliders());
}

export async function copyShareLink() {
  const state = readSliders();
  const url = `${window.location.origin}${window.location.pathname}${stateToParams(state)}`;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return { ok: true, url };
    }
    return { ok: false, url };
  } catch {
    return { ok: false, url };
  }
}

function applyDeepLink() {
  const params = new URLSearchParams(window.location.search);
  if (![...params].length) return false;
  const state = paramsToState(params);
  writeSliders(state);
  render(state);
  return true;
}

function applyRefBanner() {
  const params = new URLSearchParams(window.location.search);
  const ref = params.get("ref");
  const banner = $("#ref-banner");
  if (!banner) return;
  if (!ref) {
    banner.hidden = true;
    return;
  }
  const link = banner.querySelector("[data-ref-link]");
  if (link) {
    link.href = `https://www.youtube.com/watch?v=${encodeURIComponent(ref)}`;
  }
  banner.hidden = false;
}

export function initLabUI() {
  if (typeof document === "undefined") return;

  /* Sliders */
  for (const sel of ["#depth-slider", "#stance-slider", "#lean-slider"]) {
    const el = $(sel);
    if (el) {
      el.addEventListener("input", handleInput);
      el.addEventListener("change", handleInput);
    }
  }

  /* Preset buttons: data-preset-group="depth|stance|lean" data-preset-value="..." */
  $$("[data-preset-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const group = btn.dataset.presetGroup;
      const raw = btn.dataset.presetValue;
      const numeric = Number(raw);
      applyPreset(group, Number.isFinite(numeric) ? numeric : raw);
    });
  });

  /* Reset */
  const resetBtn = $("#reset-button");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      writeSliders(DEFAULTS);
      render(DEFAULTS);
    });
  }

  /* Copy link */
  const copyBtn = $("#copy-link");
  const copyStatus = $("#copy-status");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const res = await copyShareLink();
      if (copyStatus) {
        copyStatus.textContent = res.ok
          ? "Link copied."
          : `Copy failed. Your URL: ${res.url}`;
      }
      if (res.ok) render(readSliders(), { updateUrl: true });
    });
  }

  /* Ghost toggle */
  const ghostToggle = $("#ghost-toggle");
  if (ghostToggle) {
    ghostToggle.addEventListener("change", () => {
      render(readSliders());
    });
  }

  /* Initial state: deep link wins, otherwise defaults */
  const applied = applyDeepLink();
  if (!applied) {
    writeSliders(DEFAULTS);
    render(DEFAULTS);
  }
  applyRefBanner();
}

/* Auto-init on DOM ready */
if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLabUI);
  } else {
    initLabUI();
  }
}
