/**
 * Protected Warehouse Dashboard controller (Bins CRUD, Items CRUD, Stock Ops & Rules)
 */
(async function initDashboard() {
  let currentUser = null;
  let bins = [];
  let items = [];
  const activityLog = [];

  // 1. Auth Guard — Redirect unauthenticated users to /login
  if (!Storage.getToken()) {
    window.location.replace('/login');
    return;
  }

  try {
    const me = await apiRequest('/api/auth/me');
    currentUser = me.data;
    Storage.setSession(Storage.getToken(), currentUser);
  } catch {
    Storage.clearSession();
    window.location.replace('/login');
    return;
  }

  document.getElementById('appShell').style.visibility = 'visible';

  // Populate user profile in sidebar & Team tab
  document.getElementById('sidebarUserName').textContent = currentUser.name;
  document.getElementById('sidebarUserEmail').textContent = currentUser.email;
  const roleBadge = document.getElementById('sidebarUserRole');
  roleBadge.textContent = currentUser.role;
  roleBadge.className = `role-pill ${currentUser.role}`;

  document.getElementById('sessionSummaryBox').innerHTML = `
    <strong>Signed in as ${escapeHtml(currentUser.name)} (${escapeHtml(currentUser.email)})</strong>
    <span>Active JWT Role: <code>${escapeHtml(currentUser.role)}</code> &bull; ${
      currentUser.role === 'supervisor'
        ? 'Authorized to remove stock and perform all CRUD operations.'
        : 'Staff access: can manage bins/items and add stock; stock removal is restricted to supervisors (Access Rule).'
    }</span>
  `;

  // Activity logger
  function logActivity(action, outcome, ok = true) {
    activityLog.unshift({
      time: new Date().toLocaleTimeString(),
      action,
      outcome,
      ok,
    });
    if (activityLog.length > 25) activityLog.pop();
    renderActivityLog();
  }

  function renderActivityLog() {
    const tbody = document.getElementById('activityLogBody');
    if (!activityLog.length) {
      tbody.innerHTML =
        '<tr><td colspan="3" class="empty-state">No recent actions logged in this session.</td></tr>';
      return;
    }
    tbody.innerHTML = activityLog
      .map(
        (entry) => `
      <tr>
        <td style="white-space:nowrap; color:var(--muted);">${escapeHtml(entry.time)}</td>
        <td>${escapeHtml(entry.action)}</td>
        <td style="color:${entry.ok ? '#86efac' : '#fca5a5'};">${escapeHtml(entry.outcome)}</td>
      </tr>`
      )
      .join('');
  }

  document.getElementById('clearLogBtn').addEventListener('click', () => {
    activityLog.length = 0;
    renderActivityLog();
  });

  // 2. View Navigation
  const viewMeta = {
    overview: {
      title: 'Warehouse Overview',
      subtitle: 'Real-time bin capacity & item stock overview',
    },
    bins: {
      title: 'Storage Bins Management',
      subtitle: 'Create, inspect, edit, and monitor warehouse bin capacity limits',
    },
    items: {
      title: 'Inventory Items & Stock Control',
      subtitle: 'Manage SKUs, bin assignments, and incoming/outgoing stock adjustments',
    },
    rules: {
      title: 'Business Rules & Group LG9 Team',
      subtitle: 'Role 1–5 modular ownership and live API session status',
    },
  };

  function switchView(viewName) {
    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === viewName);
    });
    document.querySelectorAll('.view-section').forEach((s) => {
      s.classList.toggle('active', s.id === `view-${viewName}`);
    });
    if (viewMeta[viewName]) {
      document.getElementById('pageTitle').textContent = viewMeta[viewName].title;
      document.getElementById('pageSubtitle').textContent = viewMeta[viewName].subtitle;
    }
  }

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Sign out
  document.getElementById('logoutBtn').addEventListener('click', () => {
    Storage.clearSession();
    window.location.replace('/login');
  });

  // Modal helpers
  function openModal(id) {
    document.getElementById(id)?.classList.add('open');
  }
  function closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
  }
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.remove('open');
    });
  });

  // 3. Load & Render Bins and Items
  async function loadAllData() {
    try {
      const [binsRes, itemsRes] = await Promise.all([
        apiRequest('/api/bins'),
        apiRequest('/api/items'),
      ]);
      bins = binsRes.data || [];
      items = itemsRes.data || [];
      updateKPIsAndFilters();
      renderBinsTable();
      renderItemsTable();
    } catch (err) {
      if (err.status === 401) {
        Storage.clearSession();
        window.location.replace('/login');
        return;
      }
      showToast(err.message, 'error', err.status);
    }
  }

  function updateKPIsAndFilters() {
    document.getElementById('navBinsCount').textContent = bins.length;
    document.getElementById('navItemsCount').textContent = items.length;
    document.getElementById('kpiTotalBins').textContent = bins.length;
    document.getElementById('kpiTotalItems').textContent = items.length;

    const emptyCount = items.filter((i) => i.quantity === 0).length;
    document.getElementById('kpiLowStockSub').textContent = `${emptyCount} zero-stock SKU(s)`;

    const totalStock = items.reduce((sum, i) => sum + Number(i.quantity || 0), 0);
    const totalCap = bins.reduce((sum, b) => sum + Number(b.capacity || 0), 0);
    const totalLoad = bins.reduce((sum, b) => sum + Number(b.currentLoad || 0), 0);
    const pct = totalCap > 0 ? Math.round((totalLoad / totalCap) * 100) : 0;

    document.getElementById('kpiTotalStock').textContent = totalStock;
    document.getElementById('kpiTotalCapSub').textContent = `across ${totalCap} max bin capacity`;
    document.getElementById('kpiUtilization').textContent = `${pct}%`;

    // Zone filter options
    const zoneSelect = document.getElementById('binZoneFilter');
    const prevZone = zoneSelect.value;
    const zones = [...new Set(bins.map((b) => b.zone).filter(Boolean))].sort();
    zoneSelect.innerHTML =
      '<option value="">All Zones</option>' +
      zones.map((z) => `<option value="${escapeHtml(z)}">${escapeHtml(z)}</option>`).join('');
    zoneSelect.value = zones.includes(prevZone) ? prevZone : '';

    // Item bin filter & modal dropdown
    const itemBinFilter = document.getElementById('itemBinFilter');
    const prevBin = itemBinFilter.value;
    itemBinFilter.innerHTML =
      '<option value="">All Bins</option>' +
      bins
        .map((b) => `<option value="${b._id}">${escapeHtml(b.code)} (${b.currentLoad}/${b.capacity})</option>`)
        .join('');
    itemBinFilter.value = bins.some((b) => b._id === prevBin) ? prevBin : '';

    const itemCategoryFilter = document.getElementById('itemCategoryFilter');
    const prevCat = itemCategoryFilter.value;
    const cats = [...new Set(items.map((i) => i.category).filter(Boolean))].sort();
    itemCategoryFilter.innerHTML =
      '<option value="">All Categories</option>' +
      cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    itemCategoryFilter.value = cats.includes(prevCat) ? prevCat : '';
  }

  function populateBinSelect(selectedId = '') {
    const sel = document.getElementById('itemFormBin');
    if (!bins.length) {
      sel.innerHTML = '<option value="">Create a Storage Bin first</option>';
      return;
    }
    sel.innerHTML = bins
      .map((b) => {
        const avail = Math.max(0, b.capacity - b.currentLoad);
        return `<option value="${b._id}" ${b._id === selectedId ? 'selected' : ''}>
          ${escapeHtml(b.code)} — ${escapeHtml(b.zone)} (Load: ${b.currentLoad}/${b.capacity}, Avail: ${avail})
        </option>`;
      })
      .join('');
  }

  // Render Bins Table
  function renderBinsTable() {
    const q = document.getElementById('binSearchInput').value.trim().toLowerCase();
    const zone = document.getElementById('binZoneFilter').value;
    const tbody = document.getElementById('binsTableBody');

    const filtered = bins.filter((b) => {
      if (zone && b.zone !== zone) return false;
      if (!q) return true;
      return (
        b.code.toLowerCase().includes(q) ||
        (b.zone || '').toLowerCase().includes(q) ||
        (b.description || '').toLowerCase().includes(q)
      );
    });

    if (!filtered.length) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="empty-state">No storage bins found. Click "+ Create Bin" to add one.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((b) => {
        const pct = Math.min(100, Math.round((b.currentLoad / b.capacity) * 100));
        const fillClass = pct >= 100 ? 'full' : pct >= 80 ? 'warn' : '';
        const avail = Math.max(0, b.capacity - b.currentLoad);
        return `
        <tr>
          <td><strong><code>${escapeHtml(b.code)}</code></strong></td>
          <td>${escapeHtml(b.zone)}</td>
          <td style="color:var(--muted);">${escapeHtml(b.description || '—')}</td>
          <td>
            <div><strong>${b.currentLoad}</strong> / ${b.capacity} (${pct}%)</div>
            <div class="progress-track"><div class="progress-fill ${fillClass}" style="width:${pct}%"></div></div>
          </td>
          <td>${avail} units</td>
          <td>
            <div class="action-row">
              <button class="btn btn-secondary btn-sm" data-bin-inspect="${b._id}">Inspect</button>
              <button class="btn btn-secondary btn-sm" data-bin-edit="${b._id}">Edit</button>
              <button class="btn btn-danger btn-sm" data-bin-delete="${b._id}">Delete</button>
            </div>
          </td>
        </tr>`;
      })
      .join('');
  }

  // Render Items Table
  function renderItemsTable() {
    const q = document.getElementById('itemSearchInput').value.trim().toLowerCase();
    const binFilter = document.getElementById('itemBinFilter').value;
    const catFilter = document.getElementById('itemCategoryFilter').value;
    const tbody = document.getElementById('itemsTableBody');

    const filtered = items.filter((it) => {
      const itBinId = it.bin?._id || it.bin;
      if (binFilter && itBinId !== binFilter) return false;
      if (catFilter && it.category !== catFilter) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q) ||
        (it.category || '').toLowerCase().includes(q)
      );
    });

    if (!filtered.length) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="empty-state">No inventory items found. Click "+ Create Item" to add stock.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((it) => {
        const binLabel = it.bin
          ? `${it.bin.code} (${it.bin.currentLoad}/${it.bin.capacity})`
          : 'Unassigned';
        return `
        <tr>
          <td><code>${escapeHtml(it.sku)}</code></td>
          <td><strong>${escapeHtml(it.name)}</strong></td>
          <td>${escapeHtml(it.category || 'General')}</td>
          <td>${escapeHtml(binLabel)}</td>
          <td><strong>${it.quantity}</strong> ${escapeHtml(it.unit || 'pcs')}</td>
          <td>
            <div class="action-row">
              <button class="btn btn-success btn-sm" data-stock-add="${it._id}">+ Stock</button>
              <button class="btn btn-danger btn-sm" data-stock-remove="${it._id}">&minus; Stock</button>
              <button class="btn btn-secondary btn-sm" data-item-edit="${it._id}">Edit</button>
              <button class="btn btn-secondary btn-sm" data-item-delete="${it._id}">Delete</button>
            </div>
          </td>
        </tr>`;
      })
      .join('');
  }

  // Filter listeners
  ['binSearchInput', 'binZoneFilter'].forEach((id) =>
    document.getElementById(id).addEventListener('input', renderBinsTable)
  );
  ['itemSearchInput', 'itemBinFilter', 'itemCategoryFilter'].forEach((id) =>
    document.getElementById(id).addEventListener('input', renderItemsTable)
  );

  document.getElementById('refreshBtn').addEventListener('click', async () => {
    await loadAllData();
    showToast('Inventory synchronized with MongoDB Atlas');
  });

  // 4. Bins CRUD Handlers
  function openCreateBinModal() {
    document.getElementById('binModalTitle').textContent = 'Create Storage Bin';
    document.getElementById('binFormId').value = '';
    document.getElementById('binFormCode').value = '';
    document.getElementById('binFormZone').value = 'Zone A';
    document.getElementById('binFormCapacity').value = '50';
    document.getElementById('binFormDesc').value = '';
    openModal('binModal');
  }

  document.getElementById('openCreateBinBtn').addEventListener('click', openCreateBinModal);
  document.getElementById('quickNewBinBtn').addEventListener('click', () => {
    switchView('bins');
    openCreateBinModal();
  });

  document.getElementById('binForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('binFormId').value;
    const payload = {
      code: document.getElementById('binFormCode').value.trim(),
      zone: document.getElementById('binFormZone').value.trim(),
      capacity: Number(document.getElementById('binFormCapacity').value),
      description: document.getElementById('binFormDesc').value.trim(),
    };

    try {
      const res = id
        ? await apiRequest(`/api/bins/${id}`, { method: 'PUT', body: payload })
        : await apiRequest('/api/bins', { method: 'POST', body: payload });
      closeModal('binModal');
      showToast(res.message);
      logActivity(`${id ? 'PUT' : 'POST'} /api/bins`, res.message, true);
      await loadAllData();
    } catch (err) {
      showToast(err.message, 'error', err.status);
      logActivity(`${id ? 'PUT' : 'POST'} /api/bins`, `HTTP ${err.status}: ${err.message}`, false);
    }
  });

  document.getElementById('binsTableBody').addEventListener('click', async (e) => {
    const inspectId = e.target.dataset.binInspect;
    const editId = e.target.dataset.binEdit;
    const deleteId = e.target.dataset.binDelete;

    if (inspectId) {
      try {
        const res = await apiRequest(`/api/bins/${inspectId}`);
        const b = res.data;
        document.getElementById('inspectBinTitle').textContent = `Bin ${b.code} (${b.zone})`;
        const listHtml = (b.items || []).length
          ? `<table><thead><tr><th>SKU</th><th>Item</th><th>Qty</th></tr></thead><tbody>${b.items
              .map(
                (i) =>
                  `<tr><td><code>${escapeHtml(i.sku)}</code></td><td>${escapeHtml(i.name)}</td><td><strong>${i.quantity}</strong> ${escapeHtml(i.unit)}</td></tr>`
              )
              .join('')}</tbody></table>`
          : '<div class="empty-state">This bin currently contains no items.</div>';
        document.getElementById('inspectBinBody').innerHTML = `
          <div class="rule-item" style="margin-bottom:12px;">
            <strong>Capacity Usage: ${b.currentLoad} / ${b.capacity} units</strong>
            <span>Available space: ${Math.max(0, b.capacity - b.currentLoad)} units</span>
          </div>
          ${listHtml}
        `;
        openModal('inspectBinModal');
      } catch (err) {
        showToast(err.message, 'error', err.status);
      }
    }

    if (editId) {
      const b = bins.find((x) => x._id === editId);
      if (!b) return;
      document.getElementById('binModalTitle').textContent = `Edit Bin ${b.code}`;
      document.getElementById('binFormId').value = b._id;
      document.getElementById('binFormCode').value = b.code;
      document.getElementById('binFormZone').value = b.zone;
      document.getElementById('binFormCapacity').value = b.capacity;
      document.getElementById('binFormDesc').value = b.description || '';
      openModal('binModal');
    }

    if (deleteId) {
      const b = bins.find((x) => x._id === deleteId);
      if (!b || !confirm(`Delete storage bin '${b.code}'?`)) return;
      try {
        const res = await apiRequest(`/api/bins/${deleteId}`, { method: 'DELETE' });
        showToast(res.message);
        logActivity(`DELETE /api/bins/${b.code}`, res.message, true);
        await loadAllData();
      } catch (err) {
        showToast(err.message, 'error', err.status);
        logActivity(`DELETE /api/bins/${b.code}`, `HTTP ${err.status}: ${err.message}`, false);
      }
    }
  });

  // 5. Items CRUD & Stock Adjustment Handlers
  function openCreateItemModal() {
    if (!bins.length) {
      showToast('Create at least one Storage Bin before adding an Item.', 'error');
      switchView('bins');
      openCreateBinModal();
      return;
    }
    document.getElementById('itemModalTitle').textContent = 'Create Inventory Item';
    document.getElementById('itemFormId').value = '';
    document.getElementById('itemFormName').value = '';
    document.getElementById('itemFormSku').value = '';
    document.getElementById('itemFormCategory').value = 'General';
    document.getElementById('itemFormQty').value = '0';
    document.getElementById('itemFormUnit').value = 'pcs';
    populateBinSelect();
    openModal('itemModal');
  }

  document.getElementById('openCreateItemBtn').addEventListener('click', openCreateItemModal);
  document.getElementById('quickNewItemBtn').addEventListener('click', () => {
    switchView('items');
    openCreateItemModal();
  });

  document.getElementById('itemForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('itemFormId').value;
    const payload = {
      name: document.getElementById('itemFormName').value.trim(),
      sku: document.getElementById('itemFormSku').value.trim(),
      category: document.getElementById('itemFormCategory').value.trim(),
      quantity: Number(document.getElementById('itemFormQty').value),
      unit: document.getElementById('itemFormUnit').value.trim() || 'pcs',
      bin: document.getElementById('itemFormBin').value,
    };

    try {
      const res = id
        ? await apiRequest(`/api/items/${id}`, { method: 'PUT', body: payload })
        : await apiRequest('/api/items', { method: 'POST', body: payload });
      closeModal('itemModal');
      showToast(res.message);
      logActivity(`${id ? 'PUT' : 'POST'} /api/items`, res.message, true);
      await loadAllData();
    } catch (err) {
      showToast(err.message, 'error', err.status);
      logActivity(`${id ? 'PUT' : 'POST'} /api/items`, `HTTP ${err.status}: ${err.message}`, false);
    }
  });

  function openStockModal(item, mode) {
    document.getElementById('stockItemId').value = item._id;
    document.getElementById('stockMode').value = mode;
    document.getElementById('stockAmount').value = '5';

    const binInfo = item.bin
      ? `Bin ${item.bin.code} (${item.bin.currentLoad}/${item.bin.capacity})`
      : 'Assigned Bin';

    const isAdd = mode === 'add-stock';
    document.getElementById('stockModalTitle').textContent = isAdd
      ? `Add Stock — ${item.name}`
      : `Remove Stock — ${item.name}`;

    document.getElementById('stockContextInfo').innerHTML = `
      <strong>${escapeHtml(item.name)} (<code>${escapeHtml(item.sku)}</code>)</strong>
      <span>Current Stock: <strong>${item.quantity} ${escapeHtml(item.unit)}</strong> &bull; ${escapeHtml(binInfo)}</span>
    `;

    const warnEl = document.getElementById('stockRoleWarning');
    if (!isAdd && currentUser.role !== 'supervisor') {
      warnEl.style.display = 'block';
      warnEl.textContent =
        'Access Rule Notice: You are signed in as STAFF. Submitting will trigger a 403 Forbidden response because only supervisors can remove stock.';
    } else {
      warnEl.style.display = 'none';
    }

    const submitBtn = document.getElementById('stockSubmitBtn');
    submitBtn.className = isAdd ? 'btn btn-success' : 'btn btn-danger';
    submitBtn.textContent = isAdd ? 'Add Stock' : 'Remove Stock';
    openModal('stockModal');
  }

  document.getElementById('stockForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('stockItemId').value;
    const mode = document.getElementById('stockMode').value;
    const amount = Number(document.getElementById('stockAmount').value);

    try {
      const res = await apiRequest(`/api/items/${id}/${mode}`, {
        method: 'PATCH',
        body: { amount },
      });
      closeModal('stockModal');
      showToast(res.message);
      logActivity(`PATCH /api/items/${mode}`, res.message, true);
      await loadAllData();
    } catch (err) {
      showToast(err.message, 'error', err.status);
      logActivity(`PATCH /api/items/${mode}`, `HTTP ${err.status}: ${err.message}`, false);
    }
  });

  document.getElementById('itemsTableBody').addEventListener('click', async (e) => {
    const addId = e.target.dataset.stockAdd;
    const remId = e.target.dataset.stockRemove;
    const editId = e.target.dataset.itemEdit;
    const delId = e.target.dataset.itemDelete;

    if (addId) {
      const it = items.find((x) => x._id === addId);
      if (it) openStockModal(it, 'add-stock');
    }
    if (remId) {
      const it = items.find((x) => x._id === remId);
      if (it) openStockModal(it, 'remove-stock');
    }
    if (editId) {
      const it = items.find((x) => x._id === editId);
      if (!it) return;
      document.getElementById('itemModalTitle').textContent = `Edit Item — ${it.sku}`;
      document.getElementById('itemFormId').value = it._id;
      document.getElementById('itemFormName').value = it.name;
      document.getElementById('itemFormSku').value = it.sku;
      document.getElementById('itemFormCategory').value = it.category || 'General';
      document.getElementById('itemFormQty').value = it.quantity;
      document.getElementById('itemFormUnit').value = it.unit || 'pcs';
      populateBinSelect(it.bin?._id || it.bin);
      openModal('itemModal');
    }
    if (delId) {
      const it = items.find((x) => x._id === delId);
      if (!it || !confirm(`Delete item '${it.name}' (${it.sku})?`)) return;
      try {
        const res = await apiRequest(`/api/items/${delId}`, { method: 'DELETE' });
        showToast(res.message);
        logActivity(`DELETE /api/items/${it.sku}`, res.message, true);
        await loadAllData();
      } catch (err) {
        showToast(err.message, 'error', err.status);
        logActivity(`DELETE /api/items/${it.sku}`, `HTTP ${err.status}: ${err.message}`, false);
      }
    }
  });

  // Health check button on Rules & Team tab
  document.getElementById('pingHealthBtn').addEventListener('click', async () => {
    try {
      const res = await apiRequest('/api/health', { auth: false });
      showToast(`API Healthy (${res.status}) — ${res.brief}`);
      logActivity('GET /api/health', `${res.status} @ ${res.timestamp}`, true);
    } catch (err) {
      showToast(err.message, 'error', err.status);
    }
  });

  await loadAllData();
})();
