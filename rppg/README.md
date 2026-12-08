# FRL Pulse Lab 3.4
Experimental camera-based pulse estimation for consenting adult self-testing only. No clinical validation. Never use for triage or care. Automatic frontal-face box detection, relative forehead/cheek ROIs (not facial landmarks), adaptive chromaticity/luminance MAD outlier masks, glare rejection, equal tile weighting, background periodic interference veto, 20-second timestamped resampling, overlapping POS projection, spectral and multi-region agreement gates, relative waveform and deliberate JSON export. No external runtime services or patient recording. Bundled MIT-licensed js-objectdetect, pinned upstream revision 55b5c16f5aa61c569d0d36e5ff43e0f190ec015f. See vendor/LICENSE.txt. Offline shell cached after first visit. Camera requires HTTPS or localhost. Synthetic tests are algorithm checks only, not browser, camera or clinical tests.

Synthetic tests executed on the same estimator before commit:
```json
[
  {
    "test": 48,
    "pass": true,
    "result": 48
  },
  {
    "test": 72,
    "pass": true,
    "result": 72
  },
  {
    "test": 96,
    "pass": true,
    "result": 96
  },
  {
    "test": 128,
    "pass": true,
    "result": 128
  },
  {
    "test": 170,
    "pass": true,
    "result": 170
  },
  {
    "test": "flat",
    "pass": true,
    "reason": "Weak or inconsistent pulse signal"
  },
  {
    "test": "motion",
    "pass": true,
    "reason": "Too much image motion"
  },
  {
    "test": "disagree",
    "pass": true,
    "reason": "Pulse regions disagree"
  }
]
```

Open /rppg/ under the repository's GitHub Pages site. On iPhone use Safari and Add to Home Screen; verify permissions, camera alignment and airplane mode. Compare measurements against a validated reference under an approved test protocol. No BP, SpO2, respiratory rate or rhythm classification. No changes to the existing responder assistant.

## 2.1 checks
[
  {
    "test": 48,
    "pass": true,
    "result": 48
  },
  {
    "test": 72,
    "pass": true,
    "result": 72
  },
  {
    "test": 96,
    "pass": true,
    "result": 96
  },
  {
    "test": 128,
    "pass": true,
    "result": 128
  },
  {
    "test": 170,
    "pass": true,
    "result": 170
  },
  {
    "test": "flat",
    "pass": true,
    "reason": "Weak or inconsistent pulse signal"
  },
  {
    "test": "motion",
    "pass": true,
    "reason": "Too much image motion"
  },
  {
    "test": "disagree",
    "pass": true,
    "reason": "Pulse regions disagree"
  },
  {
    "test": "background 78 vs pulse 78",
    "pass": true,
    "reason": "Background has matching periodic interference"
  },
  {
    "test": "background 115 vs pulse 78",
    "pass": true,
    "bpm": 78
  },
  {
    "test": "robust ROI with highlights and off-colour pixels",
    "pass": true,
    "rgb": [
      128,
      95,
      76
    ],
    "coverage": 0.8691666666666666
  }
]

These are synthetic signal and pixel tests, not live camera validation. Tracking, lighting, skin tone and actual browser performance require human testing. Spatial scatter is a chromaticity dispersion proxy, not calibrated optical scattering. Background filtering is a conservative veto, not signal subtraction. Background can be unavailable.


## 2.2 automatic framing
The camera preview automatically pans and digitally crops around a detected face, with a full-frame toggle and front/rear camera selection. Acquisition always searches the uncropped image; sampling and background checks use that image independently of preview zoom. A second padded scan accommodates close faces. Duplicate detection boxes are suppressed; multiple distinct faces pause measurement. Loss of detection invalidates the current window and triggers reacquisition. Continuous hardware autofocus is requested only if the camera exposes that capability; actual focus is device dependent. No manual alignment guide. A detected face still needs sufficient source pixels and visible skin for measurement.

Pre-commit JavaScript syntax check and 18 synthetic tests passed (eight framing/geometry checks, ten signal/interference checks). These do not validate real face detection, autofocus, camera performance or clinical accuracy. No physiological interpretation beyond experimental pulse estimation.


## 2.3 fixed camera view
No digital pan, crop, zoom, or explicit focus control. Native video remains fixed; a throttled transparent overlay shows three automatically positioned ROIs and blue background patches. The mask display toggle changes only visualization. ROI geometry and chromaticity reference remain fixed per measurement window; significant face movement invalidates and re-anchors the window. Elliptical sampling excludes ROI corners. Two to four spatially separated, low-texture stationary background patches are selected outside an expanded face/body exclusion zone. A pulse estimate requires valid patches; sudden or persistent patch changes, encroachment, or matching periodic interference reject the window. Camera may not find usable background when the face fills the image. Background patches are heuristic, not semantic segmentation. 15 synthetic signal/geometry/pixel checks passed, plus mocked initialization/demo/stop and mask toggle. No real camera or clinical validation.


## 2.4 camera lifecycle
Camera capture pauses when the document is hidden (track disabled, no frame processing); it resumes when the tab is visible again during an explicitly started, consented session. Stop, consent withdrawal and pagehide release tracks and cancel recovery. A visible-tab watchdog detects ended or persistently muted tracks, paused playback and five-second frame stalls. Transient failures trigger bounded reconnect attempts; permission denial and unsupported devices require user action. A new measurement window is required after interruptions. The copyable diagnostic log contains lifecycle events, timestamps, error messages and camera dimensions/frame rate only, not images or physiological data. Eight mocked lifecycle checks passed: open, hidden pause, visible resume, ended-track recovery, frame-stall recovery, manual stop, consent withdrawal and demo. Real Chrome hardware testing remains outstanding.


## 3.0 minimal forehead-only version
Native unzoomed preview, one forehead marker, BPM and three independently autoscaled raw RGB intensity traces (not calibrated contact PPG). Forehead ROI uses three internal subregions for agreement, with separate background patches and conservative quality gates. All pixel processing, cascade detection and spectral estimation run in a dedicated local Web Worker with OffscreenCanvas; only one bitmap is in flight. Modern Chrome required; no external CDN or inference. Start/stop, camera switch and hidden diagnostic/consent UI remain. No measurement export in this version. Synthetic checks: 13/13 (pulse, rejection, background, forehead sampling, acquisition/loss). Mocked UI camera start, marker, pause/resume and stop checks: 5/5. Physical browser/camera validation outstanding.


## 3.1 movement tracking and independent camera recovery
The frontal cascade initializes a forehead marker; sparse facial feature patch matching, forward-backward checks and robust similarity fitting then move the actual sampling point between detections. Periodic full-frame verification limits drift. Tracking is independent of optical quality; substantial movement clears the pulse window, not the tracked marker. Loss of tracking hides the marker instead of inventing a position. A live camera track is preserved during worker errors and frame stalls; playback recovery does not reopen the camera. Actual ended tracks can reconnect, with bounded retries. Hidden-tab privacy pause and explicit stop remain. Eight synthetic tracking/signal checks and six mocked camera lifecycle checks passed; no live camera, real face motion, or clinical accuracy validation. Rapid pose changes, occlusion and low texture can cause tracking loss.


## 3.2 facial landmarks and frame diagnostics
The Pages build pins MediaPipe Tasks Vision 0.10.21 and the Face Landmarker float16 v1 model, serving model and WASM from the same origin. A separate worker computes 478 facial landmarks and anchors the marker between face oval point 10 and glabella point 9 (a mid-forehead estimate). A second worker samples the most recent landmark ROI on camera frames, with a 240 ms freshness limit. RGB traces continue when background or movement disqualifies BPM, but invalid or missing optical samples are not invented. Diagnostics report camera callback timing, browser presented-frame skips, sampling backpressure, missing samples, and landmark losses. These counters indicate where gaps occur; they cannot independently establish hardware failure. Eight synthetic sampling/estimator checks and a synthetic landmark translation geometry check passed. The Pages build and publication passed; real browser model initialization and webcam performance have not been tested. First load requires model/runtime assets; offline availability depends on successful caching. Research only, no clinical validation.


## 3.3 live BPM
Initial 10-second POS window with two agreeing estimates approximately one second apart; then rolling 15-second windows updated every second. Goertzel spectral evaluation and linear-time variance reduce compute. Minimum accepted sample rate 14 Hz; gaps longer than 250 ms and significant motion or background changes invalidate measurement. No invented raw samples. Live BPM clears when invalid. Seventeen synthetic spectral/rejection tests passed. Pixel-stream simulation first BPM: {"t":11,"bpm":78}, latest: {"t":17.36,"bpm":78}. This is not clinical validation; compare against a reference during a stationary self-test and account for differing window delays.


## 3.4 persistent BPM
Last accepted BPM remains visible but dimmed when signal is rejected, camera interrupted, paused, stopped, or stale. Green marks an accepted current experimental estimate. Continuous rolling estimates remain unchanged; a fresh accepted estimate replaces the held number automatically. A new explicitly started session clears the previous reading. Six mocked display-state tests passed. No new physiological validation.
