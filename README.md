# VibeRoom — Video & Voice Watch-Party

A dark-mode Video & Voice Watch-Party web application inspired by WePlay's Video Voice Room, built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Lucide React**, and **PWA** support (`manifest.json` + service worker).

## Features

- **Lobby & Discovery (`/`)**:
  - **Related** (`Recents`, `I joined`, `Following`), **All**, and **Popular** tabs.
  - **Search Modal** with **Room ID** and **User ID** tabs.
  - Category filter pills: `All`, `Friends`, `Music`, `Video`, `Game`, `Chats`.
  - **Create Voice Room** modal with optional 4-digit PIN (default `2222`), Room Mode selector (`Normal`, `Auction`, `Video`, `Games`), Room Tags, and automatic 7-digit Room ID generation.
- **Video & Voice Room (`/room/[id]`)**:
  - Synced **YouTube IFrame Player** supporting standard videos and live streams.
  - **Playlist / Queue Modal** (`X/20`) with YouTube URL/ID paste input, quick-add catalog search, and delete confirmation dialog.
  - **12-Seat Voice Stage** (2 rows of 6 gold-bordered circular seats) with speaking rings, occupied/empty/locked states, partner seat badge, and quick action menus.
  - **Live Chat Feed** with dismissible Community Guidelines banner, room announcement, `@mention` highlighting, photo attachments, speaker/mic toggles, and moderation bans.
- **Room Controls & Modals**:
  - **Room Function Drawer** (`...` menu) with Mode Switcher and quick actions.
  - **Room Settings** (Title, Announcement, Mode, Tag, Background Theme picker: `Brief` / `Midnight` / `Emerald` / `Sunset`, Partner Seat, Moderation bans, Password/PIN).
  - **Volume Controls** (independent Video Volume & Voice Volume sliders with mute toggles).
  - **Share / Invite Sheet** & **Report Room Modal** (10 reasons + up to 4 evidence uploads).
- **Architecture**:
  - State persisted via React Context + `useReducer` + `localStorage`.
  - Modular real-time adapter in `src/lib/realtime.ts` (local `BroadcastChannel` mock now, ready to swap to Supabase Realtime or Firebase + LiveKit/Agora).
  - PWA installable via `public/manifest.json` and `public/sw.js`.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build & Deploy on Vercel

```bash
npm run build
```

Configured with `vercel.json` for clean Next.js deployment and proper service worker/manifest headers.
