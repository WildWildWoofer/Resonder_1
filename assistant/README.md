# Responder-1 local model experiment
Simulation only. No real patient data, no autonomous treatment or clinical validation. The current model is public Qwen2.5-0.5B-Instruct ONNX, q8, with a responder-specific prompt. It is **not** our trained FRL adapter and not a newly fine-tuned model. It extracts a limited set of fields and proposes a verbatim note; the human must verify the full note and fields before saving. "What next?" uses a basic documentation-gap checklist, not treatment advice. One casualty only. Speech is conditional on verified local browser recognition.
## Host all assets on GitHub Pages
1. Settings > Pages > Source > GitHub Actions.
2. Actions > Build self-hosted Responder-1 AI > Run workflow.
3. When successful, visit the existing site at /assistant/ (relative to the project root).
The workflow downloads public model weights and a pinned runtime at build time; the published static artifact hosts both on GitHub Pages. No inference server. First use needs approximately 540 MB downloaded. WASM single-threaded CPU is the compatibility-first configuration; iPhone speed, browser memory and offline persistence require device testing. Do not rely on the application offline until airplane-mode testing has passed.
The original root app remains unchanged. Actual FRL checkpoint weights need separate export, rights review, ONNX conversion and benchmark before replacement. No patient data should ever be uploaded to this public repository.
