# 🌾 KrishiJal AI — Smart Irrigation & Crop Advisory for Vidarbha Farmers

**Team:** Team Dev | El-Niño Awareness Program Hackathon (PS-1.1) | TGPCET, Nagpur

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Open%20App-2ea44f?style=for-the-badge)](https://smart-irrigation-el-nino.vercel.app)
[![Built with HTML](https://img.shields.io/badge/Built%20with-HTML5-E34F26?logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-000000?logo=vercel&logoColor=white)](https://vercel.com/)

**Live Demo:** [smart-irrigation-el-nino.vercel.app](https://smart-irrigation-el-nino.vercel.app)

**GitHub Repo:** [GodSkySword/smart-irrigation-el-nino](https://github.com/GodSkySword/smart-irrigation-el-nino)

KrishiJal AI is a voice-first irrigation and crop advisory app designed to help Vidarbha farmers make timely field decisions through simple, local-language guidance.

## Problem Statement

Vidarbha, including Nagpur and Butibori, faces El-Niño heatwaves above 45°C, irregular rainfall, and Black Cotton Soil (Regur) that cracks and stresses crops. These conditions contribute to heavy crop stress and water wastage.

Farmers with a 4th–5th grade reading level can also struggle to use English-heavy, complex agricultural apps. KrishiJal AI aims to make practical field guidance easier to access through voice and familiar languages.

## Key Features

- **Voice-first and multilingual:** Automatically mirrors Hindi, Marathi, Hinglish, or rural dialects, with natural Indian text-to-speech voices (`hi-IN`, `mr-IN`, `en-IN`).
- **Camera-based field diagnosis:** Analyzes compressed photos client-side to identify dry or cracked soil, heat-stressed trees, chewing pests, and leaf skeletonizer damage.
- **Traffic-light alerts:** Shows instant 🟢 Green / 🟡 Yellow / 🔴 Red status badges with three actionable recommendations and a proactive follow-up question.
- **Live 10-day Nagpur/Butibori weather:** Uses the free Open-Meteo API (no key required), displays today's summary on a compact button, and provides 10-day forecast context to the AI.
- **Contextual hidden video reels:** Keeps the interface uncluttered while surfacing relevant Hindi/Marathi short reels for Drip, Mulching, Compost, Neem/Dashparni, and Seed Test inside chat replies using an in-app player modal.
- **Resilient three-tier AI engine:** Uses Gemini 2.5 Flash for vision and chat, falls back to Groq Llama 3.3 70B, and then to a smart offline fallback.

## Tech Stack & Architecture

- **App:** Single-file, dependency-free web app in [`index.html`](index.html), deployed on Vercel.
- **AI:** Vercel Serverless Function (`api/chat.js`) routes requests to Gemini 2.5 Flash (vision and chat), Groq Llama 3.3 70B (fallback), and smart offline fallback.
- **Weather:** Open-Meteo Weather API.
- **Voice:** Web Speech API (`SpeechRecognition` and `speechSynthesis`).

## Security & How to Run Locally / Demo Setup

There are no hardcoded API keys in the repository. For zero-setup use on Vercel, configure `GEMINI_API_KEY` and/or `GROQ_API_KEY` in the project's Environment Variables; `/api/chat` reads them server-side and never returns them to the browser. The masked (`type="password"`) ⚙️ Settings modal remains an optional local override. Those keys are stored in browser `localStorage` and can provide a fallback when running from `file://` or when the server endpoint is unavailable. Keep local keys private, especially on shared devices.

### Quick start

1. Open the [live demo](https://smart-irrigation-el-nino.vercel.app), or open `index.html` in a browser.
2. With the Vercel environment variables configured, live AI works without user setup. For local `file://` use or as a fallback, tap ⚙️ Settings to add your Gemini and/or Groq key.
3. Tap 🎤 to ask a question or 📷 to test a field photo.

## Future Scope

- Integrate IoT soil-moisture sensors.
- Support a WhatsApp/IVR voice bot.
