# ChrolloMark v4.0.0

[![Live Web App](https://img.shields.io/badge/Web-chrollomark.com-8E6CEF?style=for-the-badge)](https://chrollomark.com)
[![Web & Android](https://img.shields.io/badge/Platform-Web_&_Android-4FA38D?style=for-the-badge)](https://github.com/FaroukMBen/chrollomark/releases/latest)
[![Free & Ad-Free](https://img.shields.io/badge/Price-100%25_Free_&_Ad--Free-D49B54?style=for-the-badge)](https://chrollomark.com)

**ChrolloMark** is a **100% free, ad-free** tracker for **Manga, Webtoons, Manhwa, Anime, Movies, and TV Series**. Log your chapters, episodes, and movie rewatches, rank your all-time favorites, share reviews with friends, and stay synced across **Web Desktop** and **Android**.

---

## ✨ What's New in v4.0.0

### 🎨 A Bold New Dark Design
- **Complete Visual Redesign**: Every screen—Home, Library, Explore, Story Pages, Collections, Ranked Lists, Stats, Social, and the Welcome Page—now shares a clean, high-contrast Dark Theme.
- **Desktop & Mobile Friendly**: On PC, enjoy a top navigation bar and wide 2-column media cards that show more of each cover; on smaller screens, it adapts smoothly to a mobile layout.

### 🎬 Movies & TV Series Support
- **Movies**: Mark films as watched in one tap, count how many times you've rewatched them, and optionally note the exact minute you paused if you stop halfway.
- **TV Series & Anime**: Track progress by **Season and Episode**, with automatic roll-over to the next season.
- **Rich Cinema Details**: Automatically pulls Directors, Creators, Seasons, and Episode counts for Movies and Series.

### 🧭 Smarter Discovery & Social
- **ChrolloMark First**: Search the community catalog first, or switch to **MangaDex, AniList, and TMDB** anytime to import missing titles in one tap without creating duplicates.
- **Threaded Reviews & Reactions**: Like or dislike reviews, reply in threads, and filter ratings by star count.
- **Live Friend Activity & Privacy**: Follow friends' updates in real time, or lock any title in **Private / Incognito** mode.

### 🛠️ Smoother Updates & Support
- **Bug Report Screenshots**: Attach screenshots directly when reporting a bug so issues can be fixed faster.
- **Upgraded App Updater**: Download and install new Android releases directly from inside the app with live progress.

---

## 📸 App Preview

<p align="center">
  <img width="185" alt="Home" src="assets/images/showcase/screen-home.jpg" />
  <img width="185" alt="Explore" src="assets/images/showcase/screen-explore.jpg" />
  <img width="185" alt="Library" src="assets/images/showcase/screen-library.jpg" />
  <img width="185" alt="Ranked" src="assets/images/showcase/screen-ranked.jpg" />
  <img width="185" alt="Stats" src="assets/images/showcase/screen-stats.jpg" />
  <img width="185" alt="Social" src="assets/images/showcase/screen-social.jpg" />
</p>

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18+)
- MongoDB (Atlas or local)

### Installation

1. **Clone and Install**
   ```bash
   git clone https://github.com/FaroukMBen/chrollomark.git
   cd chrollomark
   npm install
   ```

2. **Server Setup**
   ```bash
   cd server
   npm install
   # Create a .env file with:
   # MONGODB_URI=...
   # JWT_SECRET=...
   # TMDB_ACCESS_TOKEN=... (or TMDB_API_KEY=...)
   npm run dev
   ```

3. **Client Setup**
   ```bash
   # Back in root
   npx expo start
   ```

4. **Web Build**
   ```bash
   npx expo export --platform web
   ```

---

## 📦 Releases

- **[v4.0.0 (Latest Release)](https://github.com/FaroukMBen/chrollomark/releases/latest)** — Web Desktop + Android APK.
- **[v2.0.0](https://github.com/FaroukMBen/chrollomark/releases/tag/v2.0.0)** — The Social Discovery Update.
- **[v1.5.0](https://github.com/FaroukMBen/chrollomark/releases/tag/v1.5)** — Performance & UI Polish.

---

## 🗺️ Data & Independence Roadmap

ChrolloMark is built for **non-commercial community tracking**. We do **not** bulk-copy or mirror third-party databases (AniList, MangaDex, TMDB). Instead, we follow a 3-phase transition toward an independent, community-curated catalog:

1. **Phase 1 — On-Demand Bridge (Current)**
   - Discovery and metadata lookup use **AniList**, **MangaDex**, and **TMDB** on demand with attribution.
   - Only titles actively tracked by users are stored locally.
2. **Phase 2 — Community & Open-Domain Hybrid**
   - Contributors and moderators can submit and edit entries directly inside ChrolloMark using open-domain helpers.
3. **Phase 3 — Self-Sustaining Community Catalog**
   - Once community coverage is complete, ChrolloMark relies on its own catalog for core search and tracking.

---

## 📄 License — Source-Available (All Rights Reserved)

Copyright © 2026 **FaroukMBen**. All rights reserved.

This repository is **source-available** for transparency and educational inspection only:
- **Permitted**: Viewing and reading the source code on GitHub, and using the official ChrolloMark Web app or official releases as an end user.
- **Prohibited**: Copying, modifying, redistributing, hosting public forks/clones, selling, sublicensing, or using any part of this codebase or its assets for commercial purposes or monetization without explicit prior written permission from the author (**FaroukMBen**).

See [LICENSE](LICENSE) for full terms.
