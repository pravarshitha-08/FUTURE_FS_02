# Mini CRM: Client Lead Management System

Stores leads from a website contact form and tracks them from new to contacted to converted.

**Live demo:** https://future-fs-02-7ey1.onrender.com/

The free server may take about a minute to wake up.


## Features
- Public contact form that creates leads
- Admin login (JWT, 8-hour session, rate-limited)
- Lead list with name, email, source, status and timestamps
- Status updates, notes and follow-up dates with "due" flags
- Search, status filter, totals and conversion rate

## Tech stack
React (Vite), Node.js, Express, MongoDB (Mongoose)

## Setup
Requires Node.js 20.6+ and MongoDB (local or Atlas).

1. `cd server && npm install`
2. Copy `.env.example` to `.env` and set your own values
3. `npm start`
4. In a second terminal: `cd client && npm install && npm run dev`
5. Open http://localhost:5173 (contact form) or http://localhost:5173/#admin (dashboard)

For production, run `npm run build` in `client`; the server then serves the app on port 5000.

## API
| Method | Route | Access |
|---|---|---|
| POST | /api/login | Public |
| POST | /api/leads | Public |
| GET | /api/leads | Admin |
| PATCH | /api/leads/:id | Admin |
| POST | /api/leads/:id/notes | Admin |
| DELETE | /api/leads/:id | Admin |
