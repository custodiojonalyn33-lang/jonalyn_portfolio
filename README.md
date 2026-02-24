# BSIT Student Portfolio (Static)

This repository contains a modern, minimalist portfolio website for a BSIT student. It's a static-site prototype with a client-side CMS that stores activity metadata and files in the browser's IndexedDB.

Features
- Soft pastel, minimalist design
- Home, About, Activities (card grid), Contact
- Admin dashboard for adding/editing/deleting activities
- File uploads (images, video, PDF, DOCX) stored in IndexedDB
- Search and filter by subject
- Responsive layout and smooth fade-in animations

Important notes
- This is a client-only prototype. Files are stored locally in the browser (IndexedDB) and are not synced to a server.
- For secure file storage, remote uploads, authentication, and backups, connect the admin form to a server API (recommended stack: Node/Express + S3 or Azure Blob Storage + database).

Quick start
1. Open `index.html` in a modern browser (Chrome/Edge/Firefox).
2. Visit `admin.html` to set an admin password and add activities.

Server integration (suggestion)
- Implement endpoints: `POST /api/activities` (metadata) and `POST /api/media` (file upload). Return media IDs for the activity.
- Replace the client IndexedDB calls with fetch/XHR to the server.
- Use secure authentication (JWT/OAuth) for the admin dashboard.

If you want, I can:
- Add a minimal Node.js server with file upload and storage to demonstrate a secure workflow.
- Replace the client storage with an API-backed CMS.
