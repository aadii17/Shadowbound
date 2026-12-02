// Camera tunables (brief §10). Angles in radians, distances in metres,
// rates are exponential response rates (1/s): higher = snappier.

export const CAMERA = {
  free: {
    fov: 62,
    distDefault: 5.2,
    distMin: 2.6,
    distMax: 11,
    /** metres per wheel delta unit */
    zoomStep: 0.004,
    /** how quickly the boom extends again after a wall stops pulling it in */
    recoverRate: 3,
    pitchMin: -0.35,
    pitchMax: 0.95,
    /** head height above the capsule centre and over-the-shoulder offset */
    pivotHeight: 0.75,
    shoulder: 0.5,
    /** mouse / stick sensitivity (multiplied by settings.camSpeed) */
    mouseYaw: 0.0045,
    mousePitch: 0.0032,
    keyYaw: 1.9,
    stickYaw: 2.6,
    stickPitch: 1.8,
    /** swing behind the player after this long without manual look (s) */
    autoFollowDelay: 1.4,
    autoFollowRate: 1.1,
  },
  collision: {
    /** radius of the sphere swept from the pivot to the camera */
    probeRadius: 0.28,
    /** gap kept between the sphere and the surface it hit */
    skin: 0.06,
    minDist: 0.8,
  },
  lock: {
    /** acquire targets within this range, break lock beyond breakRange */
    range: 45,
    breakRange: 65,
    /** prefer targets near the screen centre: score = angle * angleWeight + dist / range */
    angleWeight: 1.6,
    /** keep the lock this long while the target is out of sight */
    occlusionGrace: 3,
    /** after an automatic release, re-lock if the same target is seen again within this window */
    reacquireWindow: 5,
    /** damping of the tracked point; teleports glide instead of snapping */
    pointRate: 9,
    yawRate: 5,
    /** cap on lock-on turning speed (rad/s) so a target behind you is a swing, not a whip */
    maxYawSpeed: 3.5,
    pitchRate: 4,
    pitchMin: -0.85,
    pitchMax: 1.15,
    /** base pitch and how strongly target elevation tilts the camera */
    pitchBase: 0.2,
    pitchFromElevation: 0.6,
    /** overhead comfort: yaw tracking fades out between these target elevations (rad, 60° → 80°) */
    overheadFadeStart: 1.05,
    overheadFadeEnd: 1.4,
    dist: 6.2,
    distPerMeter: 0.1,
    distMax: 13,
    /** 0 = aim at the player, 1 = aim at the target (as a fraction of the angle between them) */
    lookBias: 0.5,
    /** the aim never turns further from the player than this fraction of half the vertical FOV */
    keepPlayerInFrame: 0.7,
    /** FOV widens from fovFrom to fovTo metres of separation */
    fovWiden: 9,
    fovFrom: 14,
    fovTo: 45,
    blendIn: 4,
    blendOut: 2.2,
    /** target switching */
    switchCooldown: 0.25,
    flickPixels: 70,
    stickFlick: 0.7,
  },
  shake: {
    /** trauma lost per second */
    decay: 1.4,
    maxOffset: 0.32,
    maxRoll: 0.04,
    /** noise frequency (Hz) */
    freq: 16,
  },
}
