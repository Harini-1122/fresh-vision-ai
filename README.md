# FreshVision AI

**Intelligent Food Freshness Detection and Quality Inspection System**

FreshVision AI is a full-stack web application that identifies fruit and vegetable types, classifies their freshness as **Fresh** or **Rotten**, calculates confidence scores, visualizes salient image regions using **Grad-CAM heatmaps**, exports downloadable **PDF and CSV** inspection reports, and walks step by step through a 5-objective EfficientNet-B0 computer vision curriculum.

## Live Application

- **Working Frontend URL:** https://ais-pre-d74zwhfp53je3ztv2pvyqt-974909752312.asia-northeast1.run.app

## Features & Curriculum Coverage

| Module | Curriculum Objective | What You Can Do |
| --- | --- | --- |
| **Inspect** | Explainable AI & Web Inspection | Upload JPEG/PNG/WebP produce photos (up to 8 MB) or click any built-in studio sample, view interactive Grad-CAM overlays (`Jet`, `Turbo`, `Viridis`, `Inferno`, split view, opacity/threshold sliders, region markers, crosshair probe), record lot notes, export single or batch **PDF** certificates and **CSV** logs, and sync records to Firebase Firestore with Google Sign-In. |
| **Architecture** | Requirements, 20-Class Dataset & Transfer Learning | Explore the 20-class produce dataset specification, inspect every **EfficientNet-B0** block (tensor shapes, parameter counts, Stage 1 vs. Stage 2 trainability, `top_conv` Grad-CAM target), experiment with the live `224×224` preprocessing and augmentation lab, and copy TensorFlow/Keras Python code. |
| **Training** | Two-Stage Fine-Tuning | Compare Stage 1 (frozen backbone head warm-up) and Stage 2 (top-30 MBConv fine-tuning with cosine decay), hover interactive accuracy/loss curves by epoch, and review architecture benchmarks (Baseline CNN, MobileNetV2, EfficientNet-B0). |
| **Evaluation** | Model Audit & Responsible AI Governance | Analyze the binary confusion matrix, sort per-class Precision/Recall/F1 metrics across all 20 classes, and tune the human-in-the-loop manual review confidence threshold to inspect food-safety vs. waste trade-offs. |
| **Validation** | Component & End-to-End Testing | Run live browser and API verification checks covering backend health, invalid MIME/base64 rejection, Grad-CAM canvas rendering, RFC-4180 CSV escaping, PDF generation, `localStorage` persistence, and end-to-end sample classification. |

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, HTML5 Canvas
- **Backend:** Express (`server.ts`), `@google/genai` server-side Interactions API (`gemini-helium`)
- **Reporting:** `jspdf` & `jspdf-autotable` (PDF certificates and batch audit logs), RFC-4180 CSV export
- **Persistence & Auth:** Firebase Firestore (Enterprise edition) with Google Sign-In (`signInWithPopup`) and automatic `localStorage` fallback for signed-out sessions

## Project Structure

```text
├── server.ts                         # Express server, Vite dev middleware, /api/health & /api/inspect
├── src/
│   ├── App.tsx                       # App shell, navigation, auth state, and Firestore sync
│   ├── firebase.ts                   # Firebase SDK initialization and error handler
│   ├── components/
│   │   ├── InspectView.tsx           # Upload console, studio samples, reports, and history log
│   │   ├── GradCamCanvas.tsx         # Interactive HTML5 Canvas heatmap viewer
│   │   ├── ArchitectureView.tsx      # Layer inspector, 224×224 augmentation lab, Keras snippets
│   │   ├── TrainingView.tsx          # Two-stage accuracy/loss curves & benchmark table
│   │   ├── EvaluationView.tsx        # Confusion matrix, governance threshold, per-class metrics
│   │   ├── ValidationView.tsx        # Runnable component & end-to-end test suite
│   │   └── ErrorBoundary.tsx         # Workspace error recovery boundary
│   ├── services/
│   │   └── firestoreInspections.ts   # Scoped Firestore CRUD helpers matching blueprint schema
│   ├── utils/
│   │   ├── gradcam.ts                # Colormaps, Gaussian activation synthesis, image helpers
│   │   └── reports.ts                # Single & batch PDF and CSV exporters
│   └── data/
│       ├── samples.ts                # Studio produce test images
│       └── curriculum.ts             # Dataset, architecture, training, and evaluation datasets
├── firebase-blueprint.json           # Firestore entity & collection schema blueprint
├── firestore.rules                   # Deployed security rules
├── security_spec.md                  # Security invariants & adversarial payload matrix
└── firestore.rules.test.ts           # Dirty Dozen rule verification cases
```

## Getting Started Locally

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your values (never commit `.env`):

```bash
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

> Firebase client configuration is read from `firebase-applet-config.json`. Keep `GEMINI_API_KEY` server-side only.

### 3. Run in Development

```bash
npm run dev
```

The server listens on `http://localhost:3000`.

### 4. Build, Lint & Start Production

```bash
npm run lint       # TypeScript check (tsc --noEmit)
npx eslint firestore.rules
npm run build      # Builds frontend assets into dist/
npm start          # Runs production server (node server.ts)
```

## Security & Privacy Notes

- `GEMINI_API_KEY` is used exclusively on the Express backend (`/api/inspect`) and is never exposed to the browser.
- Uploaded images are validated on both client and server for allowed MIME types (`image/jpeg`, `image/png`, `image/webp`), valid base64 encoding, and an 8 MB decoded limit.
- Firestore rules enforce owner-only access with verified email, immutable prediction fields (only `notes` and `updatedAt` are mutable), server-side timestamps, and bounded payload sizes. Raw uploaded image blobs are never stored in Firestore.
- Review and customize `firestore.rules` before broad production rollout.

## License

Apache-2.0
