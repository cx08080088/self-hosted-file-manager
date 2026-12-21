# AGENTS.md - File Manager System

## Project Type
- **Express.js + MongoDB (Mongoose)** web application
- EJS templates, Bootstrap UI, Passport authentication

## Dev Commands

```bash
npm start           # Start server (app.js, port 3001)
npm run dev        # Start with nodemon
npm run test        # Run all tests (Jest)
npm run test:unit  # Unit tests only
npm run test:integration # Integration tests
npm run lint       # ESLint check
npm run lint:fix   # ESLint auto-fix
```

## Key Files
- Entry: `app.js` (port 3001)
- Routes: `routes/` (files, admin, directories, etc.)
- Controllers: `controllers/`
- Models: `models/` (MongoDB schemas)
- Views: `views/` (EJS templates)
- Config: `config/`, `utils/`

## Known Quirks
- Custom permission system in `utils/permissions.js` (file-based user store, not MongoDB)
- Session: Redis + express-session (see `config/session.config.js`)
- File upload: Multer in `config/upload.config.js`
- Admin routes:
  - `routes/admin.js` provides JSON APIs only (e.g., `/admin/users`)
  - `GET /admin` renders HTML page (`views/admin.ejs`) which expects these API endpoints:
    - `GET /api/users` (mapped to `routes/admin.js` logic)
    - `GET /api/users/stats` (missing; must be added to `routes/userApi.js`)
- Tests in `tests/` (Jest)
- Logs in `logs/` (Winston)

## Order If Needed
1. `lint` → fix issues
2. `test:unit` → then `test:integration`
3. Restart server to test changes