// Minimal IndexedDB wrapper for activities and media
const DB_NAME = 'portfolio-db';
const DB_VERSION = 1;
let db;

function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = e => {
      const idb = e.target.result;
      if (!idb.objectStoreNames.contains('activities')) idb.createObjectStore('activities', { keyPath: 'id', autoIncrement: true });
      if (!idb.objectStoreNames.contains('media')) idb.createObjectStore('media', { keyPath: 'id', autoIncrement: true });
    };
    r.onsuccess = e => { db = e.target.result; res(db); };
    r.onerror = e => rej(e.target.error);
  });
}

function tx(storeName, mode = 'readonly') {
  return db.transaction(storeName, mode).objectStore(storeName);
}

async function addActivity(activity, files) {
  // store media and map to ids
  const mediaIds = [];
  for (const f of files) {
    const id = await new Promise((res, rej) => {
      const store = db.transaction('media', 'readwrite').objectStore('media');
      const req = store.add({ name: f.name, type: f.type, file: f });
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    mediaIds.push(id);
  }
  activity.media = mediaIds;
  return new Promise((res, rej) => {
    const store = db.transaction('activities', 'readwrite').objectStore('activities');
    const req = store.add(activity);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

function getAllActivities() {
  return new Promise((res, rej) => {
    const store = db.transaction('activities').objectStore('activities');
    const req = store.getAll();
    req.onsuccess = () => res(req.result); // no sorting, first-added first
    req.onerror = () => rej(req.error);
  });
}


function getMedia(id) {
  return new Promise((res, rej) => {
    const store = db.transaction('media').objectStore('media');
    const req = store.get(id);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

function deleteActivity(id) {
  return new Promise((res, rej) => {
    const txn = db.transaction(['activities', 'media'], 'readwrite');
    const aStore = txn.objectStore('activities');
    const req = aStore.get(id);
    req.onsuccess = () => {
      const activity = req.result;
      if (activity && activity.media) {
        const mStore = txn.objectStore('media');
        activity.media.forEach(mid => mStore.delete(mid));
      }
      aStore.delete(id);
    };
    txn.oncomplete = () => res();
    txn.onerror = e => rej(e.target.error);
  });
}


// UI
async function render() {
  const grid = document.getElementById('activitiesGrid');
  const empty = document.getElementById('emptyState');
  grid.innerHTML = '';
  const activities = await getAllActivities();

  if (!activities.length) {
    empty.style.display = 'block';
    return
  }
  empty.style.display = 'none';

  const q = document.getElementById('searchInput').value?.toLowerCase() || '';

  const filtered = activities.filter(a => {
    if (q && !((a.title || '').toLowerCase().includes(q))) return false;
    return true;
  });

  if (!filtered.length) {
    empty.style.display = 'block';
    empty.querySelector('p').textContent = "No matching activities found.";
    return;
  }

  filtered.forEach((a, index) => {
    const card = document.createElement('article');
    card.className = 'card fade-in-up';
    card.style.animationDelay = `${index * 0.1}s`; // Staggered animation

    const mediaDiv = document.createElement('div');
    mediaDiv.className = 'card-media';

    const body = document.createElement('div');
    body.className = 'card-body';

    const title = document.createElement('h3');
    title.textContent = a.title;

    const subj = document.createElement('div');
    subj.className = 'date';
    subj.textContent = (new Date(a.date)).toLocaleDateString();

    body.appendChild(title);
    body.appendChild(subj);

    card.appendChild(mediaDiv);
    card.appendChild(body);

    // show first media thumbnail if any
    if (a.media && a.media.length) {
      getMedia(a.media[0]).then(m => {
        if (m && m.file) {
          const url = URL.createObjectURL(m.file);
          if (m.type.startsWith('image')) {
            const img = document.createElement('img');
            img.src = url;
            img.alt = a.title;
            mediaDiv.appendChild(img);
          } else if (m.type.startsWith('video')) {
            const vid = document.createElement('video');
            vid.src = url;
            // vid.controls=true; // No controls on thumbnail for cleaner look
            vid.muted = true;
            mediaDiv.appendChild(vid);
            // Optional: play on hover handled via CSS or complex JS, keeping simple for now
          } else {
            mediaDiv.innerHTML = `<span style="font-size:3rem; color:#ccc;">📄</span>`;
          }
        }
      });
    } else {
      // Placeholder if no media
      mediaDiv.innerHTML = `<span style="font-size:3rem; color:#f0f0f0;">📷</span>`;
    }

    card.addEventListener('click', () => openModal(a));
    grid.appendChild(card);
  });
}

async function openModal(activity) {
  const modal = document.getElementById('modal');
  const body = document.getElementById('modalBody');
  // Clear previous content
  body.innerHTML = '';

  const title = document.createElement('h3');
  title.textContent = activity.title;

  const meta = document.createElement('div');
  meta.className = 'date';
  meta.textContent = `${new Date(activity.date).toLocaleDateString()}`;

  const desc = document.createElement('p');
  desc.textContent = activity.description || 'No description provided.';

  const gallery = document.createElement('div');
  gallery.className = 'gallery';

  body.appendChild(title);
  body.appendChild(meta);
  body.appendChild(desc);
  body.appendChild(gallery);

  if (activity.media && activity.media.length) {
    for (const mid of activity.media) {
      const m = await getMedia(mid);
      if (!m) continue;
      const url = URL.createObjectURL(m.file);
      if (m.type.startsWith('image')) {
        const img = document.createElement('img');
        img.src = url;
        img.style.maxWidth = '100%';
        img.style.marginBottom = '16px';
        gallery.appendChild(img);
      } else if (m.type.startsWith('video')) {
        const v = document.createElement('video');
        v.src = url;
        v.controls = true;
        v.style.maxWidth = '100%';
        v.style.marginBottom = '16px';
        gallery.appendChild(v);
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = m.name;
        a.className = 'btn btn-secondary btn-sm';
        a.textContent = `Download ${m.name}`;
        a.style.display = 'inline-block';
        a.style.marginBottom = '16px';
        gallery.appendChild(a);
      }
    }
  }

  // Accessibility Focus
  modal.setAttribute('aria-hidden', 'false');
  // document.getElementById('modalClose').focus();
}

function closeModal() {
  const modal = document.getElementById('modal');
  modal.setAttribute('aria-hidden', 'true');
}

document.addEventListener('DOMContentLoaded', async () => {
  await openDB();

  // Mobile Menu Toggle
  const navToggle = document.querySelector('.nav-toggle');
  const navLinks = document.querySelector('.nav-links');

  if (navToggle && navLinks) {
    navToggle.addEventListener('click', () => {
      navLinks.classList.toggle('mobile-open');
      const expanded = navLinks.classList.contains('mobile-open');
      navToggle.setAttribute('aria-expanded', expanded);
      navToggle.innerHTML = expanded ? '✕' : '<span class="hamburger"></span>';
    });

    // Close menu when clicking a link
    navLinks.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        navLinks.classList.remove('mobile-open');
        navToggle.innerHTML = '<span class="hamburger"></span>';
      });
    });
  }

  const yearSpan = document.getElementById('year');
  if (yearSpan) yearSpan.textContent = new Date().getFullYear();

  // Theme initialization: apply saved theme or follow system preference
  const themeToggle = document.getElementById('themeToggle');
  const savedTheme = localStorage.getItem('theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const applyTheme = (t) => {
    if (t === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      if (themeToggle) { themeToggle.textContent = '🌙'; themeToggle.setAttribute('aria-pressed', 'true'); }
    } else {
      document.documentElement.removeAttribute('data-theme');
      if (themeToggle) { themeToggle.textContent = '☀️'; themeToggle.setAttribute('aria-pressed', 'false'); }
    }
  };

  applyTheme(savedTheme || (prefersDark ? 'dark' : 'light'));

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const next = isDark ? 'light' : 'dark';
      applyTheme(next);
      localStorage.setItem('theme', next);
    });
  }

  render();

  // Load profile image from localStorage (set via admin) or fallback to bundled file
  try {
    const profileImg = document.getElementById('profileImage');
    const stored = localStorage.getItem('profileImage');
    if (profileImg) {
      if (stored) profileImg.src = stored;
      else if (profileImg.getAttribute('src') === '' || profileImg.getAttribute('src') === 'profile.jpg') profileImg.src = 'jonalyn.jpg.jpg';
    }
  } catch (e) { /* ignore */ }

  // events
  document.getElementById('searchInput').addEventListener('input', () => render());

  const closeBtn = document.getElementById('modalClose');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);

  const modal = document.getElementById('modal');
  if (modal) {
    modal.addEventListener('click', e => { if (e.target === modal || e.target.classList.contains('modal-wrapper')) closeModal(); });
  }

  // Contact form handler
  const contactForm = document.getElementById('contactForm');
  if (contactForm) {
    contactForm.addEventListener('submit', e => {
      e.preventDefault();
      const btn = contactForm.querySelector('button[type="submit"]');
      btn.textContent = '✓ Message Sent!';
      btn.style.background = 'linear-gradient(135deg, #00b894, #00cec9)';
      btn.disabled = true;
      contactForm.reset();
      setTimeout(() => {
        btn.textContent = 'Send Message';
        btn.style.background = '';
        btn.disabled = false;
      }, 4000);
    });
  }
});
