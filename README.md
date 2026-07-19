# 🔒 WorkVault (Work Tracker)

WorkVault is a premium, offline-first mobile application built with React Native and Expo. It allows professionals to securely document their daily tasks, capture multimedia evidence, organize activities by projects/tags, and compile summaries using local storage or optional Google Gemini AI.

Designed with data sovereignty in mind, all notes, files, and credentials reside strictly on the local device using a sandboxed SQLite database.

---

## 🚀 Key Features

### 1. 📂 Offline-First & Sandboxed Storage
*   **Local SQLite Database:** Utilizes a reactive, local SQLite database for instant reads/writes, transactional integrity, and offline access.
*   **Media Sandboxing:** All captured photos, documents, and voice notes are moved to private application folders to prevent them from leaking into public device galleries.

### 2. 📝 Flexible Activity Logging
*   **Optional Fields:** No field is strictly mandatory — you can save an entry with only notes, only attachments, only tags, or only a project assignment.
*   **Stable Draft Auto-Save:** Background timers save drafts every 8 seconds using React Refs. Reopening the form recovers notes, tags, projects, and attachments.
*   **Orphan Cleanups:** Discarding a draft automatically deletes temporary photos or audio recordings to save disk space.

### 3. 🎙️ Multimedia Attachments & Evidence
*   **Premium Custom Camera:** Capture work proof using an integrated camera module with aspect ratio correction and instant picture previews.
*   **Voice Recorder:** Record audio updates with a custom progress visualizer and duration tracker.
*   **Document Picker:** Attach external office documents, PDFs, or spreadsheets directly to your timeline.

### 4. 🤖 Smart AI Features (Google Gemini)
*   **Executive Summaries:** Generates a concise 1-2 sentence executive summary of your work entry using `gemini-1.5-flash`.
*   **Audio Transcription:** Tap the ✨ Sparkles button on any voice recording to transcribe it and append the text directly to your activity notes.
*   **Photo & Document OCR:** Tap the ✨ Sparkles button on any photo attachment to extract all visible text via AI and append it to your notes.
*   **Weekly & Monthly Executive Reports:** Compile a high-level AI executive report on the Dashboard screen for the past 7 or 30 days, covering project effort, focus areas, and next steps.
*   **Offline Fallback:** All AI features degrade gracefully to structured local summaries if no API key is configured or the network is unavailable.

### 5. 📎 Advanced Attachment Management
*   **Rename Attachments:** Long-press or tap the edit icon on any file to rename it with a custom name (extension is preserved).
*   **Replace Attachments:** Use the replace (↺) button to swap an existing photo, audio recording, or document without losing the attachment entry.
*   **Full-Screen Previews:** Tap any photo thumbnail for a full-screen immersive viewer. Audio recordings play inline with play/pause controls.

### 6. 🕒 Last Edited Timestamps
*   **Card-Level Edit Labels:** If an entry was modified after initial creation, a subtle "(Edited HH:MM AM/PM)" label appears next to the original timestamp on the Timeline card.
*   **Detail Screen Meta Card:** The edit form shows the original creation date and the full last-edited timestamp at the top of every entry.

### 7. 🔐 Advanced Biometric & PIN Security
*   **Custom Passcode Screen:** Protects data with a modern numeric PIN screen (4 or 6 digits).
*   **Biometrics Integration:** FaceID / TouchID support with automatic prompt triggers on start.
*   **Session Lock State:** In-memory session tracking prevents infinite redirect loops while keeping data locked between app launches.

### 8. 🔔 Daily Reminder Notifications
*   **Local Push Alerts:** Schedule a daily alarm at a custom hour to remind you to log your work.
*   **In-App Time Picker:** Select any hour from 00:00 to 23:00 using the built-in scroll picker inside Settings.
*   **Toggle On/Off:** Enable or disable reminders at any time. The alarm is automatically rescheduled or cancelled.

### 9. 🗑️ Trash Bin with Restore
*   **Soft Deletes:** Deleting an entry moves it to a "Trash Bin" instead of permanently removing it.
*   **Restore Entries:** Open the Trash Bin in Settings to view all soft-deleted logs and restore any of them back to your active timeline.
*   **Permanent Purge:** Permanently delete individual entries or empty the entire trash bin with a single confirmation.

### 10. 💾 Storage Usage Dashboard
*   **Visual Progress Bar:** A colour-coded horizontal bar in Settings displays the storage breakdown across Photos, Audio, Documents, and Database.
*   **Detailed Breakdown:** Each storage category is shown with its exact size.
*   **Total Footprint Counter:** Shows the combined storage footprint for all local WorkVault data.

### 11. 📅 Interactive Productivity Views
*   **Timeline Screen:** Filter logs by projects, search entries, and view summary cards.
*   **Interactive Calendar:** Track activity history with custom daily dot indicators and fast month navigation.
*   **Analytics Dashboard:** Interactive bar charts, tag breakdowns, and metrics (active days, total logs, top projects, most used tags).
*   **Fast Search:** Keyword matching on notes, projects, and tags.

### 12. 📤 Data Export & Portability
*   **PDF Report Compiler:** Export any day's log as a beautifully formatted PDF containing notes, summaries, and attachment lists.
*   **ZIP Backup with Timeline:** Export your entire database, all media files, and a human-readable `timeline.md` executive report as a single ZIP file.
*   **ZIP Restore:** Import a backup ZIP to fully restore database and media files on a new device.
*   **Factory Reset:** Wipe all database tables and local file systems instantly.

### 13. 🎨 Premium Modern Design
*   **Harmonious Theme Engine:** Curated Dark, Light, and System-responsive palettes.
*   **Floating Bottom Bar:** Curved absolute tab bar raised to clear native phone controls.
*   **Dynamic Bottom Button:** Submission buttons that float and dock above the software keyboard.

---

## 🛠️ Technology Stack
*   **Core Framework:** [React Native](https://reactnative.dev/) (via [Expo SDK 51](https://expo.dev/))
*   **Navigation:** [Expo Router](https://docs.expo.dev/router/introduction/) (file-based stack & tabs)
*   **Database:** `expo-sqlite` (local relational tables with migrations)
*   **Filesystem:** `expo-file-system` (sandboxed media storage & ZIP I/O)
*   **Security:** `expo-secure-store` & `expo-local-authentication`
*   **Notifications:** `expo-notifications` (local scheduled push alerts)
*   **AI Integration:** Google Gemini Flash (`gemini-1.5-flash`) via REST API
*   **Aesthetics:** Vanilla React Native Stylesheets (tailored colors, custom flex layouts)

---

## 📦 Directory Structure

```
├── app/                       # Expo Router routing directory
│   ├── (tabs)/                # Main bottom navigation group
│   │   ├── index.tsx          # Timeline view
│   │   ├── calendar.tsx       # Calendar view
│   │   ├── dashboard.tsx      # Analytics & AI Period Reports
│   │   └── settings.tsx       # Settings, Trash Bin, Reminders, Storage
│   ├── entry/
│   │   └── [id].tsx           # Edit/view individual work entries
│   ├── _layout.tsx            # App bootstrap & database setup
│   ├── new-entry.tsx          # New work log form
│   └── security.tsx           # PIN and Biometrics login portal
├── src/
│   ├── components/            # Reusable UI (Camera, Recorder, DocumentList, TimelineCard)
│   ├── context/               # ThemeContext
│   ├── database/
│   │   └── sqlite.ts          # Schema, CRUD, soft-delete, migrations
│   └── lib/
│       ├── ai.ts              # Gemini: summaries, OCR, transcription, period reports
│       ├── notifications.ts   # Local push notification scheduling
│       ├── security.ts        # SecureStore & LocalAuth helpers
│       ├── storage.ts         # Sandbox folders, storage info, file operations
│       └── export.ts          # PDF export, ZIP backup/restore with timeline.md
├── tsconfig.json
└── package.json
```

---

## 🚀 Running the Project Locally

### 1. Prerequisites
Make sure you have [Node.js](https://nodejs.org/) installed.

### 2. Installation
```bash
npm install
```

### 3. Startup Dev Server
```bash
npx expo start
```
*   Press **`a`** to open in an Android Emulator.
*   Press **`i`** to open in an iOS Simulator.
*   Scan the QR code with the **Expo Go** app on your physical device.

### 4. Optional: Configure AI Features
In the app, go to **Settings → AI Configuration** and enter your Google Gemini API Key to enable:
- Smart executive summaries
- Audio transcription
- Photo OCR text extraction
- Weekly & Monthly AI executive reports

Without an API key, all features fall back to offline mode automatically.

---

## 🔒 Security & Privacy Notice
WorkVault is **100% offline by default**. Notes, attachments, and credentials never leave your device. The only external connection is an optional direct call to Google's official Gemini API endpoint when you configure an API key — no analytics, tracking, or telemetry.
