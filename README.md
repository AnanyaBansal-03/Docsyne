# Docsyne

**A real-time collaborative workspace for documents, reports and presentations.**
Write together, see each other's cursors live, share with roles, and keep a full history of every change.

## Features

**Editing**
- Rich-text documents and reports (headings, lists, task lists, tables, images, colours, highlights, alignment)
- Slide presentations with layouts, themes, images, speaker notes and a full-screen present mode
- Six ready-made templates (project plan, report, presentation and more)

**Real-time collaboration**
- Several people can type in the same document at once, with no lost edits (built on Yjs CRDTs)
- Live cursors and presence avatars showing who is in the document
- Live comments

**Sharing and access control**
- Roles: **Owner**, **Editor**, **Viewer**
- Workspaces with their own members and roles
- **Restricted** documents (invited people only) and the ability to block a user
- Permissions are enforced on the server for both the REST API and the live connection

**History and tracking**
- **Version history** for documents *and* presentations: save, restore, delete (latest 50 kept)
- **Activity feed** for every document and workspace: who edited, commented, shared, renamed, restored and more
- Trash, favourites, "Shared with me" and search across documents and workspaces

**Accounts**
- Sign up / log in with JWT, stays signed in until you log out
- Profile page with photo or coloured initials badge, password rules and strength checklist

---

## Tech stack

| Area | Technology |
|------|------------|
| Frontend | React 19, Vite, Tailwind CSS 4, Tiptap 3, Framer Motion, Lucide icons |
| Backend | Node.js, Express 5, Mongoose 9 |
| Database | MongoDB |
| Real-time | Yjs + Hocuspocus (live text, on `/collab`), Socket.IO (presence, comments, notifications) |
| Auth | JWT, bcryptjs |

---

## How it works (short version)

- Text edits travel as small Yjs updates over a WebSocket. Yjs merges simultaneous edits from different people, so nobody's typing is lost.
- The server checks the JWT and the person's role before letting them in; viewers connect read-only.
- The collaborative state is saved in MongoDB, together with a plain-HTML copy used by search, version history and templates.
- Presentations are saved as slide data through the REST API, and use the same sharing, history and activity features.
- Activity events are written to a separate collection that automatically expires entries after 90 days.

---

## Project structure

```
docsyne/
├── backend/
│   ├── server.js            # Express app, Socket.IO, collab server
│   ├── collab.js            # Yjs / Hocuspocus live editing
│   ├── socket.js            # presence, comments, role events
│   ├── controllers/         # documents, workspaces, auth, search
│   ├── models/              # User, Document, Version, Workspace, Activity
│   ├── routes/
│   ├── middleware/
│   ├── templates/           # built-in templates
│   └── utils/               # access rules, editor schema, activity logging
└── frontend/
    └── src/
        ├── pages/           # Landing, Dashboard, editors, Workspaces, Settings...
        ├── components/      # panels (History, Activity, Comments), header, cards...
        ├── api/             # axios + socket setup
        └── utils/
```

---

## Getting started (local)

**Requirements:** Node.js 18+ and a MongoDB database (local or MongoDB Atlas).

### 1. Clone

```bash
git clone https://github.com/AnanyaBansal-03/Docsyne.git
cd Docsyne
```

### 2. Backend

```bash
cd backend
npm install
```

Create `backend/.env`:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=any_long_random_string
FRONTEND_URL=http://localhost:5173
```

```bash
npm run dev      # or: npm start
```

### 3. Frontend

```bash
cd frontend
npm install
```

Create `frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

```bash
npm run dev
```

Open **http://localhost:5173**.

---

## Environment variables

| Where | Variable | Purpose |
|-------|----------|---------|
| Backend | `MONGO_URI` | MongoDB connection string |
| Backend | `JWT_SECRET` | Secret used to sign login tokens |
| Backend | `FRONTEND_URL` | Exact address of the website (CORS). No trailing slash |
| Backend | `PORT` | Server port (default 5000) |
| Frontend | `VITE_API_URL` | Backend address, ending in `/api`. The live-editing address is derived from it |

---

## Deployment

- **Frontend:** any static host (Vercel, Netlify...). Set `VITE_API_URL` to the deployed backend, ending in `/api`.
- **Backend:** any Node host that supports WebSockets (Render, Railway...). Set the backend variables above.
- Deploy the backend before (or together with) the frontend, since new frontend features depend on new API routes.

---

## Roles at a glance

| Action | Owner | Editor | Viewer |
|--------|:----:|:------:|:------:|
| View and read history / activity | ✅ | ✅ | ✅ |
| Edit, comment | ✅ | ✅ | ❌ |
| Save / restore versions | ✅ | ✅ | ❌ |
| Share, change roles, restrict, delete | ✅ | ❌ | ❌ |