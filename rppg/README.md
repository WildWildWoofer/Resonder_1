# FRL Pulse Lab 2.0
Experimental camera-based pulse estimation for consenting adult self-testing only. No clinical validation. Never use for triage or care. Fixed manual alignment (no face detector), 20-second timestamped resampling, overlapping POS projection, spectral and multi-region agreement gates, relative waveform and deliberate JSON export. No external dependencies or patient recording. Offline shell cached after first visit. Camera requires HTTPS or localhost. Synthetic tests are algorithm checks only, not browser, camera or clinical tests.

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