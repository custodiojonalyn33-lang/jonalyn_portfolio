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

async function addActivity(activity, files) {
  const mediaIds = [];
  for (const f of files) {
    const id = await new Promise((res, rej) => {
      const req = db.transaction('media', 'readwrite').objectStore('media').add({ name: f.name, type: f.type, file: f });
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    mediaIds.push(id);
  }
  activity.media = mediaIds;
  return new Promise((res, rej) => {
    const req = db.transaction('activities', 'readwrite').objectStore('activities').add(activity);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

function getActivity(id) {
  return new Promise((res, rej) => {
    const req = db.transaction('activities').objectStore('activities').get(id);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

async function updateActivity(id, updates, newFiles) {
  const existing = await getActivity(id);
  // Add any new media files
  const newMediaIds = [];
  for (const f of newFiles) {
    const mid = await new Promise((res, rej) => {
      const req = db.transaction('media', 'readwrite').objectStore('media').add({ name: f.name, type: f.type, file: f });
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    newMediaIds.push(mid);
  }
  const merged = { ...existing, ...updates, media: [...(existing.media || []), ...newMediaIds] };
  return new Promise((res, rej) => {
    const req = db.transaction('activities', 'readwrite').objectStore('activities').put(merged);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

function getAllActivities() {
  return new Promise((res, rej) => {
    const req = db.transaction('activities').objectStore('activities').getAll();
    req.onsuccess = () => res(req.result.sort((a, b) => new Date(b.date) - new Date(a.date)));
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

// ── Edit modal state ──
let editingId = null;

function openEditModal(activity) {
  editingId = activity.id;
  document.getElementById('editTitle').value = activity.title || '';
  document.getElementById('editDescription').value = activity.description || '';
  if (activity.date) {
    const d = new Date(activity.date);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    document.getElementById('editDate').value = `${yyyy}-${mm}-${dd}`;
  } else {
    document.getElementById('editDate').value = '';
  }
  document.getElementById('editModal').classList.add('open');
}

function closeEditModal() {
  editingId = null;
  document.getElementById('editModal').classList.remove('open');
  document.getElementById('editForm').reset();
}

function renderList() {
  getAllActivities().then(items => {
    const wrap = document.getElementById('list');
    wrap.innerHTML = '';
    if (!items.length) {
      wrap.innerHTML = '<div class="empty-list"><span>📂</span>No activities yet. Add your first one!</div>';
      return;
    }
    for (const it of items) {
      const el = document.createElement('div');
      el.className = 'list-item';
      el.innerHTML = `
        <div class="list-item-info">
          <h4>${it.title}</h4>
          <div class="date">📅 ${new Date(it.date).toLocaleDateString()}</div>
        </div>
        <div class="list-item-actions">
          <button class="btn-edit" data-id="${it.id}">✏️ Edit</button>
          <button class="btn-del" data-id="${it.id}">🗑 Delete</button>
        </div>`;
      wrap.appendChild(el);
    }
    wrap.querySelectorAll('.btn-del').forEach(b => b.addEventListener('click', async e => {
      if (!confirm('Delete this activity?')) return;
      await deleteActivity(Number(b.dataset.id));
      renderList();
    }));
    wrap.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', async () => {
      const activity = await getActivity(Number(b.dataset.id));
      openEditModal(activity);
    }));
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  await openDB();
  renderList();

  // Add form
  const form = document.getElementById('activityForm');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const title = document.getElementById('title').value.trim();
    const description = document.getElementById('description').value.trim();
    const date = document.getElementById('date').value || new Date().toISOString();
    const files = Array.from(document.getElementById('files').files || []);

    const btn = form.querySelector('.btn-submit');
    btn.textContent = 'Adding...';
    btn.disabled = true;

    await addActivity({ title, description, date }, files);
    form.reset();
    renderList();

    btn.textContent = '✓ Activity Added!';
    setTimeout(() => { btn.textContent = 'Add Activity'; btn.disabled = false; }, 2500);
  });

  // Edit form
  const editForm = document.getElementById('editForm');
  editForm.addEventListener('submit', async e => {
    e.preventDefault();
    const title = document.getElementById('editTitle').value.trim();
    const description = document.getElementById('editDescription').value.trim();
    const date = document.getElementById('editDate').value || new Date().toISOString();
    const files = Array.from(document.getElementById('editFiles').files || []);

    const btn = editForm.querySelector('.btn-save');
    btn.textContent = 'Saving...';
    btn.disabled = true;

    await updateActivity(editingId, { title, description, date }, files);
    renderList();
    closeEditModal();

    btn.textContent = 'Save Changes';
    btn.disabled = false;
  });

  // Close modal on backdrop click or cancel buttons
  document.getElementById('editModal').addEventListener('click', e => {
    if (e.target === document.getElementById('editModal')) closeEditModal();
  });

  document.getElementById('cancelEdit').addEventListener('click', closeEditModal);
  document.getElementById('cancelEditBtn').addEventListener('click', closeEditModal);
});
