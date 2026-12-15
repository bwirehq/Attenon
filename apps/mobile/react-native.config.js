// Keep all native modules enabled (including VisionCameraFaceDetector / ML Kit).
// Apple Silicon simulator linking is handled in ios/scripts/patch-mlkit-simulator-arm64.py.
module.exports = {
  dependencies: {},
};
