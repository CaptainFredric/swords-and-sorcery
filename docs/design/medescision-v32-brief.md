# Medescision: change request (V3.2)

For Gemini. Build V3.2 from V3.1. V3.1's look, size, launcher and clearance are right. This pass makes one change and
leaves the rest alone.

## 1. The operator's chair goes below the patient's cradle

This is the change. In V3.1 the operator sits **above** the patient: `seat_operator` is at y 1.48 and
`seat_patient_cradle` at y 1.20, so the chair is 28 cm higher than the bed. The V3 brief told you to keep that locator
where it was, so this is not your mistake. The rule from now on: **the operator's chair is never higher than the
patient's cradle.** The patient is the reason the machine exists, and the driver sits low behind them.

- Lower the chair so that the top of its cushion is **below the top of the cradle's mattress**, by at least 5 cm.
- Move `seat_operator` down with the chair, to about **y 1.05** (at least 0.15 below `seat_patient_cradle`). Keep z
  −1.56 and x 0. If the chair has to move in z to fit, say so and give the new value.
- Give the driver somewhere to put their legs: a footwell or footboard ahead of the chair, between it and the cradle's
  head end (about z −1.35 to −0.95). The rear axle stays clear underneath it.
- Move the operator controls down with the chair, so the hands still reach them.
- Lower `fp_camera` by the same amount as the seat (V3.1: [0, 2.48, −1.48]). Leave `cam_third_person` where it is.
- No tall chair back. As in V3, the game's camera sits behind and above the chair, so a high back covers the middle of
  the screen. A low backrest or an open frame is fine.
- From the lowered seat, the driver's eye (about 0.8 m above `seat_operator`) should still see over the patient and the
  launcher.

## 2. Keep everything else as V3.1

- Overall length, width, axles (+1.52, −1.42) and wheel radii (front 0.546, rear 0.626).
- Every other locator, to the centimetre: `Harpoon_Elevation_Mount` [0, 1.49, 1.66], `fx_tether_origin`
  [0, 1.48, 2.32], `fx_harpoon_muzzle`, `seat_patient_cradle` [0, 1.20, 0.04], `patient_release_left`,
  `exit_operator_rear`.
- Every node name, pivot and clip name in V3.1. Materials: the body atlas plus the two infusion materials, low
  metalness.
- Launcher clearance: ±140° yaw, −20° to +72° pitch, no intrusion into the patient capsule (segment
  [0, 1.4, −0.85] to [0, 1.4, 0.89], radius 0.3). Run the same audit as V3.1 and report it.
- The lowered chair, controls and footwell must not enter the patient capsule either.

## Deliverables

- `medescision-v3.2-master.glb` and `medescision-v3.2-lod.glb` (about half the triangles), with the same nodes and
  clips.
- The `.blend`.
- The manifest in V3.1's format, with the new `seat_operator` and `fp_camera` values and the clearance audit.
- Two side renders in neutral light, V3.1 and V3.2 at the same scale, with a horizontal line through the cradle's
  mattress top so the chair's height against it is plain. Also one rear three-quarter render.
- A short list of anything you could not do, and why.
