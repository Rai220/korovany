// Hand-authored gestures, layered on top of the motion-captured idle loop.
// A gesture is { dur, in (fade-in seconds), pose, face?, look?, extra?(t, ctx) }.
// `pose` maps humanoid bone names to quaternions (VRM1 convention, see rig.js);
// bones a gesture does not mention keep following the idle animation.
import { Q, arm, fingers, hand, lowerArm, torso, upperLeg } from './rig.js';

const relaxedHand = (side) => fingers(side, { Index: 0.22, Middle: 0.3, Ring: 0.36, Little: 0.42, Thumb: 0.25 });
const open = (side) => fingers(side, { all: 0.04, Thumb: 0.0, spread: 1 });

/** Fingers are not part of the mocap loop: this is their default pose. */
export const BASE_FINGERS = { ...relaxedHand('left'), ...relaxedHand('right') };

// Arm poses below were solved with tools/pose_solve.mjs (targets: wrist / elbow positions, palm direction).
const WAVE = { sh: 0.12, down: 0.16, fwd: 1.3, yaw: -0.2, twist: -0.05, bend: 1.4, ftwist: 0.1, flex: -0.16, dev: 0.12, htwist: 0 };
const HIP = { sh: 0.06, down: 0.66, fwd: -0.9, yaw: 0.11, twist: 0.39, bend: 1.86, ftwist: -0.36, flex: -0.43, dev: 0.42, htwist: -0.08 };
const BOW_ARM = { down: 1.3, fwd: 0.72, yaw: 0, twist: 0.15, bend: 0.25, ftwist: 0, flex: 0, dev: 0, htwist: 0 };
const THINK_R = { down: 1.18, fwd: 0.4, yaw: 0.32, twist: 0, bend: 2.45, ftwist: -0.67, flex: 0.15, dev: 0.35, htwist: -0.23 };
const THINK_L = { down: 0.7, fwd: -0.45, yaw: 1.13, twist: -0.03, bend: 1.7, ftwist: -0.62, flex: 0.37, dev: -0.04, htwist: -0.1 };
const CHEER = { sh: 0.25, down: -0.4, fwd: 1.0, yaw: 0.77, twist: -0.11, bend: 0.18, ftwist: -0.19, flex: 0, dev: 0.2, htwist: -0.07 };
const THUMBS = { down: 1.04, fwd: 0.55, yaw: -0.05, twist: 0.04, bend: 1.55, ftwist: -0.49, flex: 0.43, dev: -0.43, htwist: -0.05 };
const SHRUG = { sh: 0.4, down: 0.78, fwd: 0.63, yaw: -0.4, twist: -0.19, bend: 1.28, ftwist: -1.3, flex: -0.24, dev: 0.01, htwist: -0.4 };
const SMIRK_R = { sh: 0.05, down: 1.28, fwd: 0.36, yaw: 0.42, twist: 0.01, bend: 2.40, ftwist: -0.75, flex: 0.30, dev: 0.24, htwist: -0.12 };
const FOLD_R = { sh: 0.04, down: 0.77, fwd: -0.28, yaw: 1.21, twist: -0.01, bend: 1.75, ftwist: -0.27, flex: 0.36, dev: 0.11, htwist: -0.03 };
const FOLD_L = { sh: 0.04, down: 0.54, fwd: -0.60, yaw: 1.24, twist: -0.01, bend: 1.73, ftwist: -0.58, flex: 0.35, dev: -0.04, htwist: -0.09 };
const HEART_A = { sh: 0.05, down: 1.08, fwd: 0.44, yaw: 0.12, twist: -0.01, bend: 2.04, ftwist: 0.84, flex: -0.46, dev: 0.02, htwist: 0.12 };
const PIN_L = { sh: 0.12, down: 0.52, fwd: 1.10, yaw: -0.10, twist: -0.05, bend: 2.40, ftwist: -1.02, flex: -0.24, dev: 0.15, htwist: -0.22 };
const WORK_R = { sh: 0.04, down: 1.03, fwd: 0.26, yaw: 0.04, twist: 0.03, bend: 1.82, ftwist: 0.75, flex: 0.12, dev: -0.13, htwist: 0.15 };
const WORK_L = { sh: 0.04, down: 1.01, fwd: 0.17, yaw: 0.01, twist: 0.03, bend: 1.85, ftwist: 0.75, flex: 0.10, dev: -0.07, htwist: 0.15 };

export const GESTURES = {
  // ---- "Привет!" -------------------------------------------------------
  wave: {
    label: 'Привет',
    dur: 3.0,
    face: { Grin: 0.9 },
    in: 0.45,
    pose: { ...arm('right', WAVE), ...open('right') },
    // the wave itself: the forearm swings like a metronome, the wrist lags a little behind
    extra(t, { set }) {
      const env = Math.min(1, t / 0.4) * Math.min(1, Math.max(0, 3.0 - t) / 0.5);
      const ph = Math.min(t, 2.75) * 9.5;
      set('rightLowerArm', lowerArm('right', { bend: WAVE.bend + 0.36 * Math.sin(ph) * env, twist: WAVE.ftwist }));
      set('rightHand', hand('right', { flex: WAVE.flex, dev: WAVE.dev - 0.25 * Math.sin(ph - 0.9) * env, twist: 0 }));
      set('head', torso(0.02, -0.08, -0.12));
    },
  },
  // ---- signature pose from the reference sheet: hand on the hip ---------
  hip: {
    label: 'Рука на бедре',
    dur: 5.5,
    face: { Smile: 1.0 },
    in: 0.6,
    // the wrist is pinned (IK) to this point of the pelvis, so the hand stays on the hip while the body sways
    pin: { side: 'right', bone: 'hips', offset: [-0.128, 0.085, -0.012] },
    pose: {
      ...arm('right', HIP),
      ...fingers('right', { Index: 0.2, Middle: 0.24, Ring: 0.3, Little: 0.36, Thumb: -0.35, spread: 0.7 }),
      spine: torso(0, -0.05, 0.05),
      chest: torso(-0.02, -0.04, 0.03),
      head: torso(0.0, 0.1, -0.09),
    },
  },
  // ---- thinking: finger to the chin, other arm supports the elbow -------
  think: {
    label: 'Думает',
    dur: 4.5,
    face: { Smile: 0.2 },
    look: [-0.7, 0.5],
    in: 0.6,
    pose: {
      ...arm('right', THINK_R),
      ...fingers('right', { Index: 0.12, Middle: 0.95, Ring: 1.0, Little: 1.0, Thumb: 0.1 }),
      ...arm('left', THINK_L),
      head: torso(-0.04, -0.16, 0.12),
      neck: torso(-0.02, -0.06, 0.04),
    },
  },
  // ---- "Ура!" -----------------------------------------------------------
  cheer: {
    label: 'Ура!',
    dur: 2.6,
    face: { happy: 1.0 },
    in: 0.32,
    pose: {
      ...arm('left', CHEER),
      ...arm('right', CHEER),
      ...open('left'),
      ...open('right'),
      chest: torso(-0.1, 0, 0),
      head: torso(-0.12, 0, 0),
    },
    extra(t, { hop }) {
      const ph = (t - 0.25) / 0.55; // two little hops
      if (ph > 0 && ph < 2) hop(0.07 * Math.sin((ph % 1) * Math.PI));
    },
  },
  // ---- thumbs up ("принято") ---------------------------------------------
  thumbs: {
    label: 'Класс!',
    dur: 2.8,
    face: { Wink: 1.0 },
    in: 0.4,
    pose: { ...arm('right', THUMBS), ...fingers('right', { all: 1.0, Thumb: -0.55 }), head: torso(0.02, -0.05, -0.1) },
  },
  // ---- nod "ага" ---------------------------------------------------------
  nod: {
    label: 'Кивок',
    dur: 1.5,
    face: { Smile: 0.8 },
    in: 0.15,
    pose: {},
    extra(t, { add }) {
      const k = Math.sin(t * 9) * Math.exp(-t * 1.6) * Math.min(1, t * 8);
      add('head', Q(0.24 * k, 0, 0));
      add('neck', Q(0.1 * k, 0, 0));
    },
  },
  // ---- shrug "ну не знаю" -------------------------------------------------
  shrug: {
    label: 'Пожать плечами',
    dur: 2.4,
    face: { Smile: 0.5, Surprised: 0.25 },
    in: 0.35,
    pose: { ...arm('left', SHRUG), ...arm('right', SHRUG), ...open('left'), ...open('right'), head: torso(0.0, 0.0, 0.16) },
  },
  // ---- polite bow: the torso folds at the hip joints, the legs stay planted ----------------
  bow: {
    label: 'Поклон',
    dur: 2.8,
    face: { relaxed: 0.8 },
    in: 0.75,
    shift: [0, -0.004, -0.05],            // pelvis moves back to keep the balance
    pose: {
      hips: torso(0.38, 0, 0),
      leftUpperLeg: upperLeg('left', { fwd: 0.44 }),
      rightUpperLeg: upperLeg('right', { fwd: 0.44 }),
      leftFoot: Q(0.06, 0, 0),
      rightFoot: Q(0.06, 0, 0),
      spine: torso(0.2, 0, 0),
      chest: torso(0.16, 0, 0),
      upperChest: torso(0.08, 0, 0),
      neck: torso(0.1, 0, 0),
      head: torso(0.06, 0, 0),
      ...arm('left', BOW_ARM),
      ...arm('right', BOW_ARM),
    },
  },
  // ---- playful teasing smirk (sticker: smirk_tease.png) -------------------
  smirk: {
    label: 'Ухмылка',
    dur: 4.0,
    face: { Smirk: 1.0 },
    look: [0.16, 0.05],
    in: 0.5,
    pose: {
      ...arm('right', SMIRK_R),
      ...fingers('right', { Index: 0.34, Middle: 0.62, Ring: 0.78, Little: 0.88, Thumb: 0.28 }),
      spine: torso(-0.01, 0.04, -0.03),
      chest: torso(-0.02, 0.05, -0.02),
      head: torso(0.05, -0.10, 0.10),
    },
  },
  // ---- crossed-arms "Серьёзно?" (sticker: seriously.png) ------------------
  seriously: {
    label: 'Серьёзно?',
    dur: 4.4,
    face: { Seriously: 1.0 },
    in: 0.55,
    pose: {
      ...arm('right', FOLD_R),
      ...arm('left', FOLD_L),
      ...fingers('right', { Index: 0.35, Middle: 0.42, Ring: 0.48, Little: 0.54, Thumb: 0.25 }),
      ...fingers('left', { Index: 0.40, Middle: 0.46, Ring: 0.52, Little: 0.58, Thumb: 0.25 }),
      spine: torso(-0.02, -0.03, 0.03),
      chest: torso(-0.02, -0.04, 0.02),
      head: torso(0.03, 0.07, -0.08),
    },
    extra(t, { add }) {
      // subtle unimpressed exhale
      const sigh = Math.sin(Math.min(1, Math.max(0, (t - 0.5) / 1.1)) * Math.PI);
      add('chest', Q(0.025 * sigh, 0, 0));
    },
  },
  // ---- warm finger-hearts (sticker: heart_warm.png) -----------------------
  heart: {
    label: 'Сердечко',
    dur: 3.4,
    face: { Warm: 1.0 },
    holo: 'heart',
    in: 0.45,
    pose: {
      ...arm('left', HEART_A),
      ...arm('right', HEART_A),
      ...fingers('left', { Index: 0.44, Middle: 0.96, Ring: 1.0, Little: 1.0, Thumb: -0.42 }),
      ...fingers('right', { Index: 0.44, Middle: 0.96, Ring: 1.0, Little: 1.0, Thumb: -0.42 }),
      chest: torso(-0.03, 0, 0.03),
      head: torso(0.02, -0.05, 0.12),
    },
    extra(t, { add }) {
      const sway = Math.sin(t * 3.4) * 0.035;
      add('head', torso(0, 0, sway));
      add('chest', torso(0, 0, sway * 0.4));
    },
  },
  // ---- adjusting her signature red crab hairpin ---------------------------
  hairpin: {
    label: 'Крабик',
    dur: 3.0,
    face: { Smile: 0.95 },
    in: 0.45,
    pose: {
      ...arm('left', PIN_L),
      ...fingers('left', { Index: 0.34, Middle: 0.56, Ring: 0.74, Little: 0.84, Thumb: 0.26 }),
      chest: torso(-0.01, -0.04, 0.02),
      head: torso(-0.02, -0.09, 0.10),
    },
    extra(t, { set }) {
      const tap = Math.sin(t * 7.5) * Math.exp(-Math.max(0, t - 0.6) * 0.7);
      set('leftHand', hand('left', { flex: PIN_L.flex + 0.09 * tap, dev: PIN_L.dev + 0.06 * tap, twist: PIN_L.htwist }));
    },
  },
  // ---- holographic terminal work mode (sticker: focus_working.png) --------
  work: {
    label: 'В работе',
    dur: 6.2,
    face: { Focus: 1.0 },
    holo: 'work',
    in: 0.5,
    pose: {
      ...arm('right', WORK_R),
      ...arm('left', WORK_L),
      spine: torso(0.03, 0, 0),
      chest: torso(0.03, 0, 0),
    },
    extra(t, { set, tapHolo, lookAt }) {
      // organic staggered finger typing + periodic panel swipe (no stiff paddle hands)
      const swipe = Math.sin(t * 1.7);
      const rBend = WORK_R.bend + 0.08 * Math.sin(t * 4.2) + 0.10 * Math.max(0, swipe);
      const lBend = WORK_L.bend + 0.07 * Math.sin(t * 3.6 + 1.4);
      set('rightLowerArm', lowerArm('right', { bend: rBend, twist: WORK_R.ftwist + 0.08 * swipe }));
      set('leftLowerArm', lowerArm('left', { bend: lBend, twist: WORK_L.ftwist }));
      set('rightHand', hand('right', { flex: WORK_R.flex + 0.08 * Math.sin(t * 8.5), dev: WORK_R.dev + 0.12 * swipe, twist: WORK_R.htwist }));
      set('leftHand', hand('left', { flex: WORK_L.flex + 0.07 * Math.sin(t * 7.2 + 0.8), dev: WORK_L.dev, twist: WORK_L.htwist }));
      const rf = fingers('right', {
        Index: 0.22 + 0.20 * Math.max(0, Math.sin(t * 11.0)),
        Middle: 0.28 + 0.18 * Math.max(0, Math.sin(t * 11.0 + 2.1)),
        Ring: 0.34 + 0.15 * Math.max(0, Math.sin(t * 11.0 + 4.2)),
        Little: 0.42,
        Thumb: 0.20,
      });
      const lf = fingers('left', {
        Index: 0.24 + 0.18 * Math.max(0, Math.sin(t * 9.5 + 1.0)),
        Middle: 0.30 + 0.17 * Math.max(0, Math.sin(t * 9.5 + 3.1)),
        Ring: 0.36 + 0.14 * Math.max(0, Math.sin(t * 9.5 + 5.0)),
        Little: 0.44,
        Thumb: 0.22,
      });
      for (const [bn, q] of Object.entries(rf)) set(bn, q);
      for (const [bn, q] of Object.entries(lf)) set(bn, q);
      // eyes & head scan naturally between the main terminal and the left telemetry screen
      const pan = Math.sin(t * 1.15) > 0.42 ? 0.32 : -0.22;
      lookAt?.(pan, -0.10);
      if (Math.floor(t * 3.2) !== Math.floor((t - 0.016) * 3.2)) {
        tapHolo?.(pan > 0 ? 1 : 0, 0.3 + 0.4 * Math.abs(Math.sin(t * 5.3)), 0.35 + 0.3 * Math.abs(Math.cos(t * 3.7)));
      }
    },
  },
};

export const EXPRESSIONS = {
  neutral: { label: 'Спокойная', face: {} },
  smile: { label: 'Улыбка', face: { Smile: 1 } },
  grin: { label: 'Радость', face: { Grin: 1 } },
  smirk: { label: 'Ухмылка', face: { Smirk: 1 } },
  seriously: { label: 'Серьёзно?', face: { Seriously: 1 } },
  warm: { label: 'Тепло', face: { Warm: 1 } },
  focus: { label: 'В работе', face: { Focus: 1 } },
  happy: { label: 'Счастье', face: { happy: 1 } },
  wink: { label: 'Подмигнуть', face: { Wink: 1 } },
  surprised: { label: 'Удивление', face: { Surprised: 1 } },
  angry: { label: 'Сердится', face: { angry: 1 } },
  sad: { label: 'Грусть', face: { sad: 1 } },
};
