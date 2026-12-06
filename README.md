# FRL Responder-1 | Scene assistant
Training prototype only. No clinical decision logic, real patient data, diagnostic measurement, EMS dispatch or model weights. Exact English commands and confirmed observations, memory-only incident record, local JSON export, incident timer and HUD mode. No network speech fallback; local voice features depend on browser capabilities. Not tested on an iPhone or with clinical users. Never delay care or EMS contact.

## GitHub Pages
This package is committed to `WildWildWoofer/Resonder_1`. Enable hosting in Settings > Pages > Deploy from a branch > main > /(root). Open the resulting HTTPS URL on your phone. Add to Home Screen if desired. After the service worker caches the application, test airplane mode; microphone recognition is optional and browser dependent. No external libraries or APIs. For local desktop testing use `python -m http.server 8000` from this directory, then open http://localhost:8000.

The Qwen v0.2 model is not included. A future native iOS or embedded implementation can use the same confirmation boundary. No licence is granted by this package; decide ownership and redistribution terms before public release.
