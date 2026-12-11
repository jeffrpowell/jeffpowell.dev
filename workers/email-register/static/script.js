const form = document.getElementById('registerForm');
const messageEl = document.getElementById('message');
const submitBtn = document.getElementById('submitBtn');
const prefixInput = document.getElementById('prefix');
const lookupForm = document.getElementById('lookupForm');
const editPrefix = document.getElementById('editPrefix');
const loadBtn = document.getElementById('loadBtn');
const editForm = document.getElementById('editForm');
const editMessage = document.getElementById('editMessage');
const currentTarget = document.getElementById('currentTarget');
const defaultBtn = document.getElementById('defaultBtn');
const dropBtn = document.getElementById('dropBtn');
const customTarget = document.getElementById('customTarget');
const saveBtn = document.getElementById('saveBtn');
let loadedAlias = null;
let editBusy = false;

function showEditMessage(text, success = false) {
  editMessage.textContent = text;
  editMessage.classList.remove('success', 'error');
  editMessage.classList.add('show', success ? 'success' : 'error');
}

function setEditBusy(busy) {
  editBusy = busy;
  for (const control of [editPrefix, loadBtn, defaultBtn, dropBtn, customTarget, saveBtn]) {
    control.disabled = busy;
  }
}

function renderAlias(data) {
  loadedAlias = data.email;
  currentTarget.textContent = `${data.email} → ${data.target}`;
  defaultBtn.setAttribute('aria-pressed', String(data.target === 'DEFAULT'));
  dropBtn.setAttribute('aria-pressed', String(data.target === 'DROP'));
  customTarget.value = data.target === 'DEFAULT' || data.target === 'DROP' ? '' : data.target;
  editForm.hidden = false;
}

editPrefix.addEventListener('input', () => {
  loadedAlias = null;
  editForm.hidden = true;
  editMessage.classList.remove('show');
});

lookupForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (editBusy) return;
  loadedAlias = null;
  editForm.hidden = true;
  editMessage.classList.remove('show');
  setEditBusy(true);
  loadBtn.textContent = 'Loading...';
  try {
    const params = new URLSearchParams({ prefix: editPrefix.value.trim() });
    const response = await fetch(`/api/alias?${params}`, { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) {
      showEditMessage(data.error || 'Unable to load alias');
      return;
    }
    renderAlias(data);
  } catch {
    showEditMessage('Unable to load alias. Please try again.');
  } finally {
    setEditBusy(false);
    loadBtn.textContent = 'Load Alias';
  }
});

async function saveTarget(target) {
  if (!loadedAlias || editBusy) return;
  setEditBusy(true);
  editMessage.classList.remove('show');
  try {
    const response = await fetch('/api/alias', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix: loadedAlias, target })
    });
    const data = await response.json();
    if (!response.ok) {
      showEditMessage(data.error || 'Unable to update alias');
      return;
    }
    renderAlias(data);
    showEditMessage(data.message, true);
  } catch {
    showEditMessage('Unable to update alias. Reload it to check its current value before retrying.');
  } finally {
    setEditBusy(false);
  }
}

defaultBtn.addEventListener('click', () => saveTarget('DEFAULT'));
dropBtn.addEventListener('click', () => saveTarget('DROP'));
editForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (editForm.reportValidity()) saveTarget(customTarget.value.trim());
});

prefixInput.addEventListener('input', (e) => {
  e.target.value = e.target.value.toLowerCase();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const prefix = document.getElementById('prefix').value.trim().toLowerCase().replace('@jeffpowell.dev', '');
  const target = document.getElementById('target').value.trim();
  
  submitBtn.disabled = true;
  submitBtn.textContent = 'Registering...';
  messageEl.classList.remove('show', 'success', 'error');
  
  try {
    const response = await fetch('/api/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ prefix, target })
    });
    
    const data = await response.json();
    
    if (response.ok) {
      messageEl.textContent = data.message;
      messageEl.classList.add('show', 'success');
      form.reset();
      document.getElementById('target').value = 'DEFAULT';
    } else {
      messageEl.textContent = data.error || 'Registration failed';
      messageEl.classList.add('show', 'error');
    }
  } catch (error) {
    messageEl.textContent = 'Network error. Please try again.';
    messageEl.classList.add('show', 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Register Alias';
  }
});
