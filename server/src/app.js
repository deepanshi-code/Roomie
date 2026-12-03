import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { CLIENT_ORIGIN, SERVER_ROOT, TRUST_PROXY, UPLOAD_DIR } from './config.js';
import {
  CATEGORIES, GENDERS, GENDER_PREFS, HOUSING, IMPORTANCE_LABELS, QUESTIONS, SUGGESTED_INTERESTS, WORK_STYLES, ROOM_TYPES, STAY_LENGTHS, LANGUAGES, PROMPTS, MAX_PROMPTS, MAX_PROMPT_LENGTH,
} from './questions.js';
import { PHOTO_VISIBILITY_OPTIONS, REPORT_REASONS, TERMS_VERSION } from './policy.js';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import discoverRoutes from './routes/discover.js';
import socialRoutes from './routes/social.js';
import agreementRoutes from './routes/agreement.js';
import photoRoutes from './routes/photos.js';
import verifyRoutes from './routes/verify.js';
import publicRoutes from './routes/public.js';
import reportRoutes from './routes/reports.js';
import listingRoutes from './routes/listings.js';
import requestRoutes from './routes/requests.js';
import {
  AMENITIES, FLAT_TYPES, FURNISHING, HOUSEHOLDS, LISTING_KINDS, MAX_DESCRIPTION, MAX_LISTING_PHOTOS, MAX_REQUEST_NOTE,
} from './listingOptions.js';
import { attachSocket } from './socket.js';
import { securityHeaders } from './security.js';
import { clientIpCheck } from './clientIpCheck.js';

export function createApp() {
  const app = express();
  if (TRUST_PROXY !== undefined) app.set('trust proxy', TRUST_PROXY);
  app.disable('x-powered-by'); // don't advertise the framework
  const dist = path.resolve(SERVER_ROOT, '../client/dist');
  app.use(securityHeaders(path.join(dist, 'index.html')));
  app.use(cors({ origin: CLIENT_ORIGIN }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  // Off by default; see clientIpCheck.js and README "Deploying".
  if (process.env.DEBUG_CLIENT_IP === '1') app.get('/api/debug/ip', clientIpCheck);
  app.get('/api/meta', (req, res) => res.json({
    questions: QUESTIONS,
    categories: CATEGORIES,
    importanceLabels: IMPORTANCE_LABELS,
    genders: GENDERS,
    housing: HOUSING,
    genderPrefs: GENDER_PREFS,
    interests: SUGGESTED_INTERESTS,
    workStyles: WORK_STYLES,
    roomTypes: ROOM_TYPES,
    stayLengths: STAY_LENGTHS,
    languages: LANGUAGES,
    prompts: PROMPTS,
    maxPrompts: MAX_PROMPTS,
    maxPromptLength: MAX_PROMPT_LENGTH,
    reportReasons: REPORT_REASONS,
    photoVisibilityOptions: PHOTO_VISIBILITY_OPTIONS,
    termsVersion: TERMS_VERSION,
    listingKinds: LISTING_KINDS,
    flatTypes: FLAT_TYPES,
    furnishing: FURNISHING,
    households: HOUSEHOLDS,
    amenities: AMENITIES,
    maxListingPhotos: MAX_LISTING_PHOTOS,
    maxRequestNote: MAX_REQUEST_NOTE,
    maxDescription: MAX_DESCRIPTION,
  }));
  app.use('/api/auth', authRoutes);
  app.use('/api', publicRoutes); // no login needed (landing page preview)
  app.use('/api/me', meRoutes);
  app.use('/api', discoverRoutes);
  app.use('/api', socialRoutes);
  app.use('/api', agreementRoutes);
  app.use('/api', photoRoutes);
  app.use('/api', verifyRoutes);
  app.use('/api', reportRoutes);
  app.use('/api', listingRoutes);
  app.use('/api', requestRoutes);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // Uploaded photos. nosniff stops browsers from guessing a different (e.g. HTML) type.
  // private + 1 hour: shared caches never keep them, and a browser that already opened a photo
  // link may keep it for up to an hour (the privacy setting's help text says so). Revoking access
  // works by renaming the files (see photoFiles.js), which makes old links 404.
  app.use('/uploads', express.static(UPLOAD_DIR, {
    cacheControl: false,
    fallthrough: false,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
    },
  }));

  // In production, serve the built React app from the same origin.
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    if (err.status === 404) return res.status(404).end(); // missing upload
    // A rejected upload path (e.g. "..") is answered like a missing file, not logged as a crash.
    if (err.status === 403 && req.originalUrl.startsWith('/uploads/')) return res.status(404).end();
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}

export function createServer() {
  const app = createApp();
  const server = http.createServer(app);
  const io = attachSocket(server);
  app.set('io', io);
  return { app, server, io };
}
