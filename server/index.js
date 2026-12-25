import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { createHash, timingSafeEqual } from 'node:crypto';

const { MONGO_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, PORT = 5000 } = process.env;
if (!MONGO_URI || !JWT_SECRET || !ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Fill in server/.env');

const text = (max, required = false) => ({ type: String, trim: true, maxlength: max, required });
const Lead = mongoose.model('Lead', new mongoose.Schema({
  name: text(100, true),
  email: { ...text(200, true), match: /^\S+@\S+\.\S+$/ },
  source: { ...text(50), default: 'Website' },
  message: text(2000),
  status: { type: String, enum: ['new', 'contacted', 'converted'], default: 'new' },
  followUp: Date,
  notes: [{ body: text(1000, true), createdAt: { type: Date, default: Date.now } }],
}, { timestamps: true }));

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '20kb' }));
const limit = max => rateLimit({ windowMs: 15 * 60 * 1000, limit: max });
const same = (a, b) => timingSafeEqual(...[a, b].map(v => createHash('sha256').update(String(v)).digest()));

app.post('/api/login', limit(10), (req, res) => {
  const { email, password } = req.body ?? {};
  if (!same(email, ADMIN_EMAIL) || !same(password, ADMIN_PASSWORD))
    return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '8h' }) });
});

// Public: your website contact form posts here
app.post('/api/leads', limit(20), async (req, res) => {
  const { name, email, source, message } = req.body ?? {};
  await Lead.create({ name, email, source: source || undefined, message });
  res.status(201).json({ ok: true });
});

// Everything below needs an admin token
app.use('/api', (req, res, next) => {
  try { jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Please log in' }); }
});
app.get('/api/leads', async (req, res) => res.json(await Lead.find().sort('-createdAt')));

const send = (res, lead) => lead ? res.json(lead) : res.status(404).json({ error: 'Lead not found' });
const update = (id, change) => Lead.findByIdAndUpdate(id, change, { new: true, runValidators: true });
app.patch('/api/leads/:id', async (req, res) => {
  const change = {};
  for (const k of ['status', 'followUp']) if (k in (req.body ?? {})) change[k] = req.body[k] || null;
  if (change.status === null) delete change.status;
  send(res, await update(req.params.id, change));
});
app.post('/api/leads/:id/notes', async (req, res) =>
  send(res, await update(req.params.id, { $push: { notes: { body: req.body?.body } } })));
app.delete('/api/leads/:id', async (req, res) => send(res, await Lead.findByIdAndDelete(req.params.id)));

app.use(express.static(new URL('../client/dist', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1').replace(/%20/g, ' ')));
app.use((err, req, res, next) => {
  const bad = ['ValidationError', 'CastError'].includes(err.name);
  if (!bad) console.error(err);
  res.status(bad ? 400 : err.status || 500).json({ error: bad ? 'Check the details and try again' : 'Something went wrong' });
});

await mongoose.connect(MONGO_URI);
app.listen(PORT, () => console.log(`Running on http://localhost:${PORT}`));
