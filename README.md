# BigQuery Release Pulse

A web dashboard built using **Python Flask** and **Vanilla HTML, CSS, and JS** that fetches Google Cloud BigQuery release notes from their official feed and provides tools to search, filter, and share them on X (Twitter).

## Features

- **Split Release Items**: Google Cloud groups multiple release notes under a single date. This application parses and splits them into individual cards for granular review and sharing.
- **Glassmorphic Obsidian Theme**: Beautiful, responsive layout with high-impact visuals, hover states, and smooth spinner animation.
- **Search & Filters**: Search body text or filter by types (Features, Fixes, Issues, Deprecations) dynamically in the browser.
- **Single-Note Sharing**: Drafts a beautiful, character-compliant post for X with hashtags and source links.
- **Multi-Note Selection**: Checkbox selectors on cards let you combine multiple updates into a single summary tweet.
- **Real-Time Tweet Composer**: A customized X/Twitter drawer mock-up with real-time character counters, circular progress rings, and quick hashtag shortcuts.
- **Performance Caching**: Caches XML results for 5 minutes in memory, with a manual force-refresh mechanism.

## File Map

- `app.py` - Flask server, feed fetched via `requests` and parsed using standard XML libraries.
- `templates/index.html` - Structural layout and Tweet composer modal structure.
- `static/css/style.css` - Custom styling tokens, transitions, responsive layout, and animations.
- `static/js/main.js` - Data orchestration, searching, filtering, checklist selectors, and Twitter Web Intent hookups.

## Quick Start

### 1. Install Dependencies
Make sure you have python installed. The application only requires `Flask` and `requests`.
```bash
pip install Flask requests
```

### 2. Start the Server
Run the Flask server:
```bash
python app.py
```

### 3. Open the Dashboard
Navigate to `http://127.0.0.1:5000` in your web browser.
