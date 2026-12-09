# Wicket & Willow — 3D Championship Cricket

A browser-based 3D cricket simulation built with React, Three.js, TypeScript, and Tailwind CSS, featuring realistic ball physics, swing/spin bowling, shot timing and footwork, dynamic weather, animated stadium crowds, Web Audio sound effects, and an automatic 2D Canvas fallback.

## Features

- **3D & 2D Rendering**: Real-time Three.js 3D stadium engine (`Auto (3D)`, `Force 3D`, or `2D Canvas` fallback) with `High` / `Medium` / `Low` quality presets and multiple camera angles (`broadcast`, `batter`, `bowler`, `chase`, `aerial`).
- **10 Game Modes**:
  - **Quick Match**, **T20 Match** (20 overs), **ODI** (50 overs), **Test Match**, **Super Over**, and **Custom Rules**
  - **Tournament** (Page Playoff, IPL-Style Playoffs, Round Robin League, Tri-Series, Group + Knockouts, 4/8-Team Knockouts, ODI/T20 World Cup, Champions Trophy, Ashes Series, Franchise League, Super League)
  - **Career Pro** (player progression, fitness/form, and match milestones)
  - **Net Practice** & **Local 2-Player**
- **4 Stadiums**:
  - **Championship Oval** (Melbourne — *Day · Balanced Turf*)
  - **Royal Heritage Ground** (London — *Golden Hour · Classic Seam*)
  - **Harbor Twilight Arena** (Auckland — *Sunset Dusk · Coastal Breeze*)
  - **Mumbai Night Arena** (Mumbai — *Night · Fast Floodlit Deck*)
- **8 Teams & Squad Manager**:
  - Mumbai Royals (`MUM`), Melbourne Strikers (`MEL`), London Lions (`LON`), Cape Titans (`CAP`), Lahore Falcons (`LAH`), Auckland Aces (`AUC`), Barbados Royals (`BAR`), and Colombo Kings (`COL`)
  - Customize Playing XI batting order, bowling rotation, captain/wicketkeeper roles, kits/crests, bench swaps, and auction transfers.
- **Adaptive AI & Controls**: Configurable AI difficulty (`Adaptive`, `Beginner`, `Intermediate`, `Expert`), Dynamic Difficulty Adjustment (DDA), dynamic weather (`Dynamic`, `Sunny`, `Overcast`, `Drizzle`), and optional **Autoplay AI** mode.

## Controls

| Key | Action |
| --- | --- |
| `A` / `D` | Aim shot or delivery |
| `Space` | Swing bat / Bowl delivery |
| `Shift` | Lofted shot |
| `F` | Footwork |
| `E` | Call run |
| `Q` | Dive |
| `U` | Toggle Autoplay AI |
| `C` | Cycle camera preset |
| `P` | Pause / Resume |

## Getting Started

### Prerequisites

- **Node.js** (v20+ recommended)
- **npm** or **pnpm**

### Setup & Run Locally

1. **Install dependencies**:
   ```bash
   npm install
   # or: pnpm install
   ```

2. **Environment variables** *(optional — see `.env.example`)*:
   Copy `.env.example` to `.env.local` if configuring `GEMINI_API_KEY` or `APP_URL`:
   ```bash
   cp .env.example .env.local
   ```

3. **Start the development server**:
   ```bash
   npm run dev
   ```
   The Express + Vite dev server starts at **`http://localhost:3000`**.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts `server.ts` with Vite middleware on port `3000` (or `PORT`) |
| `npm run build` | Builds the production client bundle into `dist/` |
| `npm run preview` | Previews the built Vite app |
| `npm start` | Runs `node server.ts` (uses `dist/` when `NODE_ENV=production`) |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Removes `dist` and `server.js` |

## Project Structure

```text
├── index.html                  # App entry HTML & favicon link
├── server.ts                   # Express server + Vite dev/prod middleware
├── public/
│   └── favicon.svg             # Wicket & Willow emblem icon
└── src/
    ├── App.tsx                 # Main application shell & match orchestration
    ├── audio/                  # Web Audio API sound effects
    ├── components/             # Title screen, HUD, overlays, modals, team & career UI
    ├── game/                   # Match controller, physics, rules, AI, stats, tournaments
    ├── hooks/                  # Responsive & mobile layout hooks
    └── render/                 # Three.js 3D stadium/player renderers & 2D Canvas renderer
```
