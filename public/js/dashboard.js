// Dashboard logic for Warehouses & Items
const token = sessionStorage.getItem('token');
if (!token) {
  window.location.href = '/index.html';
}

let currentUser = JSON.parse(sessionStorage.getItem('user') || '{}');
let warehouses = [];
let allItems = [];

const pageAlert = document.getElementById('pageAlert');
const warehouseGrid = document.getElementById('warehouseGrid');
const itemsBody = document.getElementById('itemsBody');
const searchInput = document.getElementById('searchInput');
const warehouseFilter = document.getElementById('warehouseFilter');
const categoryFilter = document.getElementById('categoryFilter');

function showMessage(text, type = 'error') {
  pageAlert.textContent = text;
  pageAlert.className = `alert ${type}`;
  setTimeout(() => {
    pageAlert.className = 'alert hidden';
  }, 4000);
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  if (res.status === 401 || res.status === 403 && url === '/api/auth/me') {
    sessionStorage.clear();
    window.location.href = '/index.html';
    throw new Error('Session expired');
  }

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Request failed');
  }
  return data;
}

function renderHeader() {
  document.getElementById('userName').textContent = currentUser.name || 'User';
  const roleBadge = document.getElementById('userRole');
  roleBadge.textContent = currentUser.role || 'storekeeper';
  roleBadge.className = currentUser.role === 'admin' ? 'badge admin' : 'badge';

  if (currentUser.role === 'admin') {
    document.getElementById('addWarehouseBtn').classList.remove('hidden');
  }
}

function populateDropdowns() {
  const prevWh = warehouseFilter.value;
  const prevCat = categoryFilter.value;

  warehouseFilter.innerHTML = '<option value="">All Warehouses</option>';
  const itemWhSelect = document.getElementById('itemWarehouse');
  itemWhSelect.innerHTML = '';

  warehouses.forEach((wh) => {
    const opt1 = document.createElement('option');
    opt1.value = wh._id;
    opt1.textContent = wh.name;
    warehouseFilter.appendChild(opt1);

    const opt2 = document.createElement('option');
    opt2.value = wh._id;
    opt2.textContent = `${wh.name} (${wh.itemCount || 0}/5)`;
    itemWhSelect.appendChild(opt2);
  });

  const categories = [...new Set(allItems.map((i) => i.category).filter(Boolean))].sort();
  categoryFilter.innerHTML = '<option value="">All Categories</option>';
  categories.forEach((cat) => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    categoryFilter.appendChild(opt);
  });

  warehouseFilter.value = warehouses.some((w) => w._id === prevWh) ? prevWh : '';
  categoryFilter.value = categories.includes(prevCat) ? prevCat : '';
}

function renderWarehouses() {
  warehouseGrid.innerHTML = '';
  if (warehouses.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'No warehouses added yet.';
    warehouseGrid.appendChild(empty);
    return;
  }

  warehouses.forEach((wh) => {
    const card = document.createElement('div');
    card.className = 'wh-card';

    const top = document.createElement('div');
    top.className = 'wh-top';

    const title = document.createElement('strong');
    title.textContent = wh.name;

    const count = wh.itemCount || 0;
    const pill = document.createElement('span');
    pill.className = count >= 5 ? 'limit-pill full' : 'limit-pill';
    pill.textContent = `${count} / 5 items`;

    top.append(title, pill);

    const loc = document.createElement('div');
    loc.className = 'wh-meta';
    loc.textContent = `Location: ${wh.location}`;

    card.append(top, loc);

    if (wh.managerName) {
      const mgr = document.createElement('div');
      mgr.className = 'wh-meta';
      mgr.textContent = `Manager: ${wh.managerName}`;
      card.appendChild(mgr);
    }

    if (currentUser.role === 'admin') {
      const actions = document.createElement('div');
      actions.className = 'wh-actions';

      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-outline btn-sm';
      editBtn.textContent = 'Edit';
      editBtn.onclick = () => openWarehouseModal(wh);

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = 'Delete';
      delBtn.onclick = () => deleteWarehouse(wh._id, wh.name);

      actions.append(editBtn, delBtn);
      card.appendChild(actions);
    }

    warehouseGrid.appendChild(card);
  });
}

function getFilteredItems() {
  const q = searchInput.value.trim().toLowerCase();
  const whId = warehouseFilter.value;
  const cat = categoryFilter.value;

  return allItems.filter((item) => {
    const itemWhId = item.warehouseId && item.warehouseId._id ? item.warehouseId._id : item.warehouseId;
    const itemWhName = item.warehouseId && item.warehouseId.name ? item.warehouseId.name.toLowerCase() : '';
    if (whId && itemWhId !== whId) return false;
    if (cat && item.category !== cat) return false;
    if (q) {
      const hay = `${item.name} ${item.sku} ${item.category || ''} ${itemWhName}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });
}

function renderItems() {
  const list = getFilteredItems();
  itemsBody.innerHTML = '';

  if (list.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7;
    td.className = 'empty-cell';
    td.textContent = 'No items match the selected filters.';
    tr.appendChild(td);
    itemsBody.appendChild(tr);
    return;
  }

  list.forEach((item) => {
    const tr = document.createElement('tr');
    const whName = item.warehouseId && item.warehouseId.name ? item.warehouseId.name : 'Unknown';

    const cells = [
      item.sku,
      item.name,
      item.category || 'General',
      whName,
      String(item.quantity),
      `\u20B9${Number(item.unitPrice || 0).toLocaleString('en-IN')}`,
    ];

    cells.forEach((val) => {
      const td = document.createElement('td');
      td.textContent = val;
      tr.appendChild(td);
    });

    const actionTd = document.createElement('td');
    const wrap = document.createElement('div');
    wrap.className = 'row-actions';

    const stockBtn = document.createElement('button');
    stockBtn.className = 'btn btn-outline btn-sm';
    stockBtn.textContent = currentUser.role === 'admin' ? 'Stock +/-' : 'Add Stock';
    stockBtn.onclick = () => openStockModal(item);

    const editBtn = document.createElement('button');
    editBtn.className = 'btn btn-outline btn-sm';
    editBtn.textContent = 'Edit';
    editBtn.onclick = () => openItemModal(item);

    wrap.append(stockBtn, editBtn);

    if (currentUser.role === 'admin') {
      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = 'Delete';
      delBtn.onclick = () => deleteItem(item._id, item.name);
      wrap.appendChild(delBtn);
    }

    actionTd.appendChild(wrap);
    tr.appendChild(actionTd);
    itemsBody.appendChild(tr);
  });
}

function updateStats() {
  document.getElementById('statWarehouses').textContent = warehouses.length;
  document.getElementById('statItems').textContent = allItems.length;
  const totalStock = allItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  document.getElementById('statStock').textContent = totalStock;
}

async function loadDashboard() {
  try {
    const [meRes, whRes, itemsRes] = await Promise.all([
      apiFetch('/api/auth/me'),
      apiFetch('/api/warehouses'),
      apiFetch('/api/items'),
    ]);
    currentUser = meRes.user;
    sessionStorage.setItem('user', JSON.stringify(currentUser));
    warehouses = whRes.data || [];
    allItems = itemsRes.data || [];

    renderHeader();
    populateDropdowns();
    updateStats();
    renderWarehouses();
    renderItems();
  } catch (err) {
    showMessage(err.message);
  }
}

// Filter events (clear stale search automatically if dropdown change has items without search)
searchInput.addEventListener('input', renderItems);

function handleDropdownChange() {
  if (searchInput.value.trim() && getFilteredItems().length === 0) {
    searchInput.value = '';
  }
  renderItems();
}

warehouseFilter.addEventListener('change', handleDropdownChange);
categoryFilter.addEventListener('change', handleDropdownChange);
document.getElementById('resetBtn').addEventListener('click', () => {
  searchInput.value = '';
  warehouseFilter.value = '';
  categoryFilter.value = '';
  renderItems();
});

// Logout & Modal helpers
document.getElementById('logoutBtn').addEventListener('click', () => {
  sessionStorage.clear();
  window.location.href = '/index.html';
});

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.close).classList.add('hidden');
  });
});

// Warehouse Add / Edit / Delete
function openWarehouseModal(wh = null) {
  document.getElementById('warehouseModalTitle').textContent = wh ? 'Edit Warehouse' : 'Add Warehouse';
  document.getElementById('whId').value = wh ? wh._id : '';
  document.getElementById('whName').value = wh ? wh.name : '';
  document.getElementById('whLocation').value = wh ? wh.location : '';
  document.getElementById('whManager').value = wh ? wh.managerName || '' : '';
  document.getElementById('warehouseModal').classList.remove('hidden');
}

document.getElementById('addWarehouseBtn').addEventListener('click', () => openWarehouseModal());

document.getElementById('warehouseForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('whId').value;
  const payload = {
    name: document.getElementById('whName').value.trim(),
    location: document.getElementById('whLocation').value.trim(),
    managerName: document.getElementById('whManager').value.trim(),
  };

  try {
    await apiFetch(id ? `/api/warehouses/${id}` : '/api/warehouses', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    document.getElementById('warehouseModal').classList.add('hidden');
    showMessage(id ? 'Warehouse updated.' : 'Warehouse added.', 'success');
    await loadDashboard();
  } catch (err) {
    showMessage(err.message);
  }
});

async function deleteWarehouse(id, name) {
  if (!confirm(`Delete warehouse "${name}"?`)) return;
  try {
    await apiFetch(`/api/warehouses/${id}`, { method: 'DELETE' });
    showMessage('Warehouse deleted.', 'success');
    await loadDashboard();
  } catch (err) {
    showMessage(err.message);
  }
}

// Item Add / Edit / Stock / Delete
function openItemModal(item = null) {
  if (warehouses.length === 0) {
    return showMessage('Ask an admin to create a warehouse first.');
  }
  document.getElementById('itemModalTitle').textContent = item ? 'Edit Item' : 'Add Item';
  document.getElementById('itemId').value = item ? item._id : '';
  const whId = item && item.warehouseId ? item.warehouseId._id || item.warehouseId : warehouses[0]._id;
  document.getElementById('itemWarehouse').value = whId;
  document.getElementById('itemName').value = item ? item.name : '';
  document.getElementById('itemCategory').value = item ? item.category || '' : '';
  document.getElementById('itemPrice').value = item ? item.unitPrice || 0 : 0;

  const skuWrap = document.getElementById('skuFieldWrap');
  const qtyWrap = document.getElementById('qtyFieldWrap');
  if (item) {
    skuWrap.classList.add('hidden');
    qtyWrap.classList.add('hidden');
  } else {
    skuWrap.classList.remove('hidden');
    qtyWrap.classList.remove('hidden');
    document.getElementById('itemSku').value = '';
    document.getElementById('itemQty').value = 10;
  }
  document.getElementById('itemModal').classList.remove('hidden');
}

document.getElementById('addItemBtn').addEventListener('click', () => openItemModal());

document.getElementById('itemForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('itemId').value;
  const payload = {
    warehouseId: document.getElementById('itemWarehouse').value,
    name: document.getElementById('itemName').value.trim(),
    category: document.getElementById('itemCategory').value.trim() || 'General',
    unitPrice: Number(document.getElementById('itemPrice').value || 0),
  };

  if (!id) {
    payload.sku = document.getElementById('itemSku').value.trim();
    payload.quantity = Number(document.getElementById('itemQty').value || 0);
  }

  try {
    await apiFetch(id ? `/api/items/${id}` : '/api/items', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    document.getElementById('itemModal').classList.add('hidden');
    showMessage(id ? 'Item updated.' : 'Item added.', 'success');
    await loadDashboard();
  } catch (err) {
    showMessage(err.message);
  }
});

function openStockModal(item) {
  document.getElementById('stockItemId').value = item._id;
  document.getElementById('stockItemInfo').textContent = `${item.name} (${item.sku}) — Current stock: ${item.quantity}`;
  document.getElementById('stockChange').value = '';
  // Access Rule hint: only supervisors (admin) can remove stock
  const isAdmin = currentUser.role === 'admin';
  document.getElementById('stockChangeLabel').textContent = isAdmin
    ? 'Change (+ to add, - to remove) *'
    : 'Units to add (only supervisors can remove stock) *';
  const stockInput = document.getElementById('stockChange');
  stockInput.min = isAdmin ? '' : '1';
  stockInput.placeholder = isAdmin ? 'e.g. 5 or -3' : 'e.g. 5';
  document.getElementById('stockModal').classList.remove('hidden');
}

document.getElementById('stockForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('stockItemId').value;
  const change = Number(document.getElementById('stockChange').value);
  try {
    await apiFetch(`/api/items/${id}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ change }),
    });
    document.getElementById('stockModal').classList.add('hidden');
    showMessage('Stock updated.', 'success');
    await loadDashboard();
  } catch (err) {
    showMessage(err.message);
  }
});

async function deleteItem(id, name) {
  if (!confirm(`Delete item "${name}"?`)) return;
  try {
    await apiFetch(`/api/items/${id}`, { method: 'DELETE' });
    showMessage('Item deleted.', 'success');
    await loadDashboard();
  } catch (err) {
    showMessage(err.message);
  }
}

loadDashboard();
