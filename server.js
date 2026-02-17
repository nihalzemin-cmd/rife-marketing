const path = require('path');
const fs = require('fs').promises;
const express = require('express');
const bodyParser = require('body-parser');
const basicAuth = require('express-basic-auth');

const app = express();
const PORT = process.env.PORT || 3000;

// Paths
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const MESSAGES_FILE = path.join(DATA_DIR, 'messages.json');
const CONTENT_FILE = path.join(DATA_DIR, 'content.json');

// Default editable website content
const defaultContent = {
  heroSubtitle:
    "Full-service marketing agency focused on strategy, creativity, and measurable results. Let's build something great together.",
  aboutP1:
    'We started Rife because we were tired of marketing that felt fake. Brands spending on ads that nobody believes, content that sounds the same, and campaigns that disappear as soon as the budget runs out.',
  aboutP2:
    "We're a small team based in India. We take time to understand your business—what you actually do, who you're trying to reach, and what you want to achieve. No buzzwords, no fluff. Just honest work that helps your brand get seen and remembered.",
  gallerySubtitle: "Campaigns and creative we've built for brands",
  contactText:
    "Tell us a bit about your brand and what you need help with. We'll get back to you as soon as we can."
};

async function ensureFile(pathToFile, initialValue) {
  try {
    await fs.access(pathToFile);
  } catch {
    const value =
      typeof initialValue === 'string'
        ? initialValue
        : JSON.stringify(initialValue, null, 2);
    await fs.writeFile(pathToFile, value, 'utf8');
  }
}

// Ensure data folder and files exist
async function initStorage() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await ensureFile(MESSAGES_FILE, []);
    await ensureFile(CONTENT_FILE, defaultContent);
  } catch (err) {
    console.error('Error initializing storage', err);
  }
}

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Serve static files (home.html and others)
app.use(express.static(ROOT_DIR));

// Helper: load content (merged with defaults)
async function loadContent() {
  try {
    const raw = await fs.readFile(CONTENT_FILE, 'utf8');
    const stored = raw ? JSON.parse(raw) : {};
    return { ...defaultContent, ...stored };
  } catch {
    return { ...defaultContent };
  }
}

// Public API: get website content
app.get('/api/content', async (req, res) => {
  try {
    const content = await loadContent();
    return res.json({ success: true, content });
  } catch (err) {
    console.error('Error reading content', err);
    return res.status(500).json({ success: false, error: 'Server error.' });
  }
});

// Simple API to submit contact messages
app.post('/api/contact', async (req, res) => {
  const { name, email, message } = req.body;

  if (!name || !email || !message) {
    return res.status(400).json({ success: false, error: 'All fields are required.' });
  }

  const newMessage = {
    id: Date.now(),
    name,
    email,
    message,
    createdAt: new Date().toISOString()
  };

  try {
    const raw = await fs.readFile(MESSAGES_FILE, 'utf8');
    const list = raw ? JSON.parse(raw) : [];
    list.unshift(newMessage);
    await fs.writeFile(MESSAGES_FILE, JSON.stringify(list, null, 2), 'utf8');
    return res.json({ success: true });
  } catch (err) {
    console.error('Error saving message', err);
    return res.status(500).json({ success: false, error: 'Server error. Please try again.' });
  }
});

// Admin auth (very simple – change password!)
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'rife123';

app.use(
  '/admin',
  basicAuth({
    users: { [ADMIN_USER]: ADMIN_PASS },
    challenge: true,
    realm: 'RifeAdmin'
  })
);

// Admin dashboard page
app.get('/admin', (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'admin.html'));
});

// Admin API to list messages
app.get(
  '/api/admin/messages',
  basicAuth({
    users: { [ADMIN_USER]: ADMIN_PASS },
    challenge: true,
    realm: 'RifeAdmin'
  }),
  async (req, res) => {
    try {
      const raw = await fs.readFile(MESSAGES_FILE, 'utf8');
      const list = raw ? JSON.parse(raw) : [];
      return res.json({ success: true, messages: list });
    } catch (err) {
      console.error('Error reading messages', err);
      return res.status(500).json({ success: false, error: 'Server error.' });
    }
  }
);

// Admin API to read website content
app.get(
  '/api/admin/content',
  basicAuth({
    users: { [ADMIN_USER]: ADMIN_PASS },
    challenge: true,
    realm: 'RifeAdmin'
  }),
  async (req, res) => {
    try {
      const content = await loadContent();
      return res.json({ success: true, content });
    } catch (err) {
      console.error('Error reading content', err);
      return res.status(500).json({ success: false, error: 'Server error.' });
    }
  }
);

// Admin API to update website content
app.post(
  '/api/admin/content',
  basicAuth({
    users: { [ADMIN_USER]: ADMIN_PASS },
    challenge: true,
    realm: 'RifeAdmin'
  }),
  async (req, res) => {
    const { heroSubtitle, aboutP1, aboutP2, gallerySubtitle, contactText } = req.body || {};

    if (!heroSubtitle || !aboutP1 || !aboutP2 || !gallerySubtitle || !contactText) {
      return res.status(400).json({
        success: false,
        error: 'All fields are required.'
      });
    }

    const trimmed = {
      heroSubtitle: String(heroSubtitle).trim(),
      aboutP1: String(aboutP1).trim(),
      aboutP2: String(aboutP2).trim(),
      gallerySubtitle: String(gallerySubtitle).trim(),
      contactText: String(contactText).trim()
    };

    try {
      await fs.writeFile(CONTENT_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
      return res.json({ success: true });
    } catch (err) {
      console.error('Error writing content', err);
      return res.status(500).json({ success: false, error: 'Server error.' });
    }
  }
);

// Start server
initStorage().then(() => {
  app.listen(PORT, () => {
    console.log(`Rife Marketing server running on http://localhost:${PORT}`);
  });
});

