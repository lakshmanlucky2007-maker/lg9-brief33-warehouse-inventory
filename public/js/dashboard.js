// Dashboard logic: manages Warehouses, Items, Filters, Stock Adjustment & CSV Export safely using textContent
(function () {
  const token = sessionStorage.getItem('token');
  if (!token) {
    window.location.replace('/index.html');
    return;
  }

  let currentUser = null;
  let warehouses = [];
  let allItems = [];
  let visibleItems = [];
  let searchTimer = null;
  let filterRequestSeq = 0;

  // DOM Elements
  const userNameDisplay = document.getElementById('userNameDisplay');
  const userRoleDisplay = document.getElementById('userRoleDisplay');
  const logoutBtn = document.getElementById('logoutBtn');
  const statusBanner = document.getElementById('statusBanner');

  const totalWarehousesStat = document.getElementById('totalWarehousesStat');
  const totalItemsStat = document.getElementById('totalItemsStat');
  const totalStockStat = document.getElementById('totalStockStat');

  const openAddWarehouseBtn = document.getElementById('openAddWarehouseBtn');
  const warehousesContainer = document.getElementById('warehousesContainer');

  const searchInput = document.getElementById('searchInput');
  const warehouseFilter = document.getElementById('warehouseFilter');
  const categoryFilter = document.getElementById('categoryFilter');
  const sortSelect = document.getElementById('sortSelect');
  const orderSelect = document.getElementById('orderSelect');
  const resetFiltersBtn = document.getElementById('resetFiltersBtn');
  const exportCsvBtn = document.getElementById('exportCsvBtn');
  const openAddItemBtn = document.getElementById('openAddItemBtn');
  const itemsTableBody = document.getElementById('itemsTableBody');

  // Helper: clear session and return to login page on 401 or logout
  const handleLogout = () => {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
    window.location.replace('/index.html');
  };

  logoutBtn.addEventListener('click', handleLogout);

  // Banner feedback (loading / success / error)
  const showBanner = (message, type = 'info') => {
    statusBanner.textContent = message;
    statusBanner.className = `alert ${type}`;
  };

  const hideBanner = () => {
    statusBanner.textContent = '';
    statusBanner.className = 'alert hidden';
  };

  // Wrapper for authenticated JSON API calls
  const apiFetch = async (url, options = {}) => {
    const headers = { ...(options.headers || {}), Authorization: `Bearer ${token}` };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(url, {
      ...options,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (response.status === 401) {
      handleLogout();
      throw new Error('Session expired');
    }

    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.error || 'Request failed');
    }

    return payload;
  };

  // Modal helpers
  const openModal = (id, errorBoxId) => {
    if (errorBoxId) {
      const errEl = document.getElementById(errorBoxId);
      errEl.textContent = '';
      errEl.className = 'alert error hidden';
    }
    document.getElementById(id).classList.remove('hidden');
  };

  const closeModal = (id) => {
    document.getElementById(id).classList.add('hidden');
  };

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
  });

  const showModalError = (id, msg) => {
    const el = document.getElementById(id);
    el.textContent = msg;
    el.className = 'alert error';
  };

  const getItemWarehouseId = (item) =>
    item.warehouseId && typeof item.warehouseId === 'object'
      ? String(item.warehouseId._id)
      : String(item.warehouseId || '');

  const getItemWarehouseName = (item) =>
    item.warehouseId && typeof item.warehouseId === 'object'
      ? item.warehouseId.name || ''
      : '';

  // Checks if search text matches an item locally (mirrors server multi-word search)
  const itemMatchesSearchText = (item, rawText) => {
    const text = (rawText || '').trim().toLowerCase();
    if (!text) return true;
    const tokens = text.split(/\s+/).filter(Boolean);
    const haystack = [
      item.name || '',
      item.sku || '',
      item.category || '',
      getItemWarehouseName(item),
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  };

  // Builds query string from current filter and sort controls
  const buildFilterQueryString = () => {
    const params = new URLSearchParams();
    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
    if (warehouseFilter.value) params.set('warehouseId', warehouseFilter.value);
    if (categoryFilter.value) params.set('category', categoryFilter.value);
    if (sortSelect.value) params.set('sort', sortSelect.value);
    if (orderSelect.value) params.set('order', orderSelect.value);
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  };

  // Renders summary statistics from total warehouses & total items
  const renderStats = () => {
    totalWarehousesStat.textContent = String(warehouses.length);
    totalItemsStat.textContent = String(allItems.length);
    const totalUnits = allItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    totalStockStat.textContent = String(totalUnits);
  };

  // Rebuilds Category options scoped to selected Warehouse so every option has matching products
  const renderCategoryOptions = () => {
    const selectedWh = warehouseFilter.value;
    const selectedCat = categoryFilter.value;

    const scopedItems = selectedWh
      ? allItems.filter((item) => getItemWarehouseId(item) === selectedWh)
      : allItems;

    const categoryCounts = new Map();
    scopedItems.forEach((item) => {
      const cat = (item.category || '').trim();
      if (cat) {
        categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
      }
    });

    const categories = Array.from(categoryCounts.keys()).sort((a, b) => a.localeCompare(b));

    const defaultCatOpt = document.createElement('option');
    defaultCatOpt.value = '';
    defaultCatOpt.textContent = 'All Categories';

    const catOptions = [defaultCatOpt];
    categories.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = `${cat} (${categoryCounts.get(cat)})`;
      catOptions.push(opt);
    });

    categoryFilter.replaceChildren(...catOptions);
    categoryFilter.value = categories.includes(selectedCat) ? selectedCat : '';
  };

  // Updates Warehouse and Category dropdown options while keeping active selections
  const renderDropdownOptions = () => {
    const selectedWh = warehouseFilter.value;
    const defaultWhOption = document.createElement('option');
    defaultWhOption.value = '';
    defaultWhOption.textContent = 'All Warehouses';

    const whFilterOptions = [defaultWhOption];
    const whModalOptions = [];

    warehouses.forEach((wh) => {
      const used = wh.itemCount ?? 0;

      const opt1 = document.createElement('option');
      opt1.value = wh._id;
      opt1.textContent = `${wh.name} (${used})`;
      whFilterOptions.push(opt1);

      const opt2 = document.createElement('option');
      opt2.value = wh._id;
      opt2.textContent = `${wh.name} (${used} / 5 items)`;
      whModalOptions.push(opt2);
    });

    warehouseFilter.replaceChildren(...whFilterOptions);
    warehouseFilter.value = warehouses.some((w) => w._id === selectedWh) ? selectedWh : '';

    const itemWhSelect = document.getElementById('itemWarehouseSelect');
    itemWhSelect.replaceChildren(...whModalOptions);

    renderCategoryOptions();
  };

  // Renders Warehouses list using textContent only (clicking a card filters items to that warehouse)
  const renderWarehouses = () => {
    if (warehouses.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent =
        currentUser && currentUser.role === 'admin'
          ? 'No warehouses yet. Click "+ Add Warehouse" to create one.'
          : 'No warehouses available yet. Ask an admin to create a warehouse.';
      warehousesContainer.replaceChildren(empty);
      return;
    }

    const activeWhId = warehouseFilter.value;

    const cards = warehouses.map((wh) => {
      const card = document.createElement('div');
      card.className = activeWhId === wh._id ? 'warehouse-item selected' : 'warehouse-item';
      card.title = 'Click to filter items in this warehouse';

      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        warehouseFilter.value = warehouseFilter.value === wh._id ? '' : wh._id;
        handleDropdownFilterChange();
      });

      const topBlock = document.createElement('div');

      const topRow = document.createElement('div');
      topRow.className = 'warehouse-top';

      const title = document.createElement('div');
      title.className = 'warehouse-name';
      title.textContent = wh.name;

      const count = wh.itemCount ?? 0;
      const badge = document.createElement('span');
      badge.className = count >= 5 ? 'usage-pill full' : 'usage-pill';
      badge.textContent = `${count} / 5 items`;

      topRow.append(title, badge);

      const loc = document.createElement('div');
      loc.className = 'warehouse-meta';
      loc.textContent = `Location: ${wh.location}`;

      topBlock.append(topRow, loc);

      if (wh.managerName || wh.managerEmail) {
        const mgr = document.createElement('div');
        mgr.className = 'warehouse-meta';
        const parts = [wh.managerName, wh.managerEmail].filter(Boolean).join(' • ');
        mgr.textContent = `Manager: ${parts}`;
        topBlock.appendChild(mgr);
      }

      card.appendChild(topBlock);

      if (currentUser && currentUser.role === 'admin') {
        const actions = document.createElement('div');
        actions.className = 'card-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-secondary btn-sm';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => openEditWarehouseModal(wh));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger btn-sm';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => handleDeleteWarehouse(wh));

        actions.append(editBtn, delBtn);
        card.appendChild(actions);
      }

      return card;
    });

    warehousesContainer.replaceChildren(...cards);
  };

  const resetAllFilters = () => {
    clearTimeout(searchTimer);
    searchInput.value = '';
    warehouseFilter.value = '';
    renderCategoryOptions();
    categoryFilter.value = '';
    sortSelect.value = 'name';
    orderSelect.value = 'asc';
    renderWarehouses();
    loadFilteredItems();
  };

  // Renders Items table rows using textContent only
  const renderItemsTable = () => {
    if (visibleItems.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 7;
      td.className = 'empty-state';

      const msg = document.createElement('div');
      const q = searchInput.value.trim();
      if (q) {
        msg.textContent = `No items found matching "${q}".`;
      } else if (warehouseFilter.value || categoryFilter.value) {
        msg.textContent = 'No items match the selected filter.';
      } else {
        msg.textContent = 'No items in inventory yet.';
      }
      td.appendChild(msg);

      if (q || warehouseFilter.value || categoryFilter.value) {
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'btn btn-secondary btn-sm';
        clearBtn.style.marginTop = '10px';
        clearBtn.textContent = 'Show All Items';
        clearBtn.addEventListener('click', resetAllFilters);
        td.appendChild(clearBtn);
      }

      tr.appendChild(td);
      itemsTableBody.replaceChildren(tr);
      return;
    }

    const rows = visibleItems.map((item) => {
      const tr = document.createElement('tr');

      const tdSku = document.createElement('td');
      tdSku.className = 'sku-code';
      tdSku.textContent = item.sku;

      const tdName = document.createElement('td');
      tdName.textContent = item.name;

      const tdCat = document.createElement('td');
      tdCat.textContent = item.category || '-';

      const tdWh = document.createElement('td');
      tdWh.textContent = getItemWarehouseName(item) || '-';

      const tdQty = document.createElement('td');
      tdQty.textContent = String(item.quantity);

      const tdPrice = document.createElement('td');
      tdPrice.textContent = Number(item.unitPrice || 0).toFixed(2);

      const tdActions = document.createElement('td');
      const actionWrap = document.createElement('div');
      actionWrap.className = 'row-actions';

      const stockBtn = document.createElement('button');
      stockBtn.type = 'button';
      stockBtn.className = 'btn btn-secondary btn-sm';
      stockBtn.textContent = 'Stock +/-';
      stockBtn.addEventListener('click', () => openStockModal(item));

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-secondary btn-sm';
      editBtn.textContent = 'Edit / Move';
      editBtn.addEventListener('click', () => openEditItemModal(item));

      actionWrap.append(stockBtn, editBtn);

      if (currentUser && currentUser.role === 'admin') {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger btn-sm';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => handleDeleteItem(item));
        actionWrap.appendChild(delBtn);
      }

      tdActions.appendChild(actionWrap);
      tr.append(tdSku, tdName, tdCat, tdWh, tdQty, tdPrice, tdActions);
      return tr;
    });

    itemsTableBody.replaceChildren(...rows);
  };

  const renderLoadingTable = () => {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7;
    td.className = 'empty-state';
    td.textContent = 'Loading inventory items...';
    tr.appendChild(td);
    itemsTableBody.replaceChildren(tr);
  };

  // Loads only filtered/sorted items from server (guarded against out-of-order responses)
  const loadFilteredItems = async () => {
    const seq = ++filterRequestSeq;
    renderLoadingTable();
    try {
      const qs = buildFilterQueryString();
      const res = await apiFetch(`/api/items${qs}`);
      if (seq !== filterRequestSeq) return;
      visibleItems = res.data;
      renderItemsTable();
    } catch (err) {
      if (seq !== filterRequestSeq) return;
      showBanner(err.message, 'error');
    }
  };

  // Ensures switching Warehouse or Category dropdown clears stale 0-match search text
  const handleDropdownFilterChange = () => {
    renderCategoryOptions();
    renderWarehouses();

    const q = searchInput.value.trim();
    if (q) {
      const whId = warehouseFilter.value;
      const cat = categoryFilter.value;
      const hasMatchInSelection = allItems.some((item) => {
        if (whId && getItemWarehouseId(item) !== whId) return false;
        if (cat && (item.category || '').trim().toLowerCase() !== cat.toLowerCase()) return false;
        return itemMatchesSearchText(item, q);
      });
      if (!hasMatchInSelection) {
        searchInput.value = '';
      }
    }

    loadFilteredItems();
  };

  // Refreshes warehouses, global items summary, and current filtered item view
  const refreshAllData = async (silent = false) => {
    const seq = ++filterRequestSeq;
    if (!silent) showBanner('Loading warehouse data...', 'info');
    renderLoadingTable();

    try {
      const qs = buildFilterQueryString();
      const requests = [apiFetch('/api/warehouses'), apiFetch('/api/items')];
      if (qs) requests.push(apiFetch(`/api/items${qs}`));

      const [whRes, allItemsRes, filteredRes] = await Promise.all(requests);
      if (seq !== filterRequestSeq) return;

      warehouses = whRes.data;
      allItems = allItemsRes.data;
      visibleItems = filteredRes ? filteredRes.data : allItemsRes.data;

      renderStats();
      renderDropdownOptions();
      renderWarehouses();
      renderItemsTable();

      if (!silent) hideBanner();
    } catch (err) {
      if (seq !== filterRequestSeq) return;
      showBanner(err.message, 'error');
    }
  };

  // Warehouse CRUD (Admin)
  openAddWarehouseBtn.addEventListener('click', () => {
    document.getElementById('warehouseModalTitle').textContent = 'Add Warehouse';
    document.getElementById('warehouseEditId').value = '';
    document.getElementById('warehouseForm').reset();
    openModal('warehouseModal', 'warehouseModalError');
  });

  const openEditWarehouseModal = (wh) => {
    document.getElementById('warehouseModalTitle').textContent = 'Edit Warehouse';
    document.getElementById('warehouseEditId').value = wh._id;
    document.getElementById('whName').value = wh.name;
    document.getElementById('whLocation').value = wh.location;
    document.getElementById('whManagerName').value = wh.managerName || '';
    document.getElementById('whManagerEmail').value = wh.managerEmail || '';
    openModal('warehouseModal', 'warehouseModalError');
  };

  document.getElementById('warehouseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('warehouseEditId').value;
    const body = {
      name: document.getElementById('whName').value.trim(),
      location: document.getElementById('whLocation').value.trim(),
      managerName: document.getElementById('whManagerName').value.trim(),
      managerEmail: document.getElementById('whManagerEmail').value.trim(),
    };

    const saveBtn = document.getElementById('warehouseSaveBtn');
    saveBtn.disabled = true;

    try {
      if (editId) {
        await apiFetch(`/api/warehouses/${editId}`, { method: 'PUT', body });
        showBanner('Warehouse updated successfully.', 'success');
      } else {
        await apiFetch('/api/warehouses', { method: 'POST', body });
        showBanner('Warehouse created successfully.', 'success');
      }
      closeModal('warehouseModal');
      await refreshAllData(true);
    } catch (err) {
      showModalError('warehouseModalError', err.message);
    } finally {
      saveBtn.disabled = false;
    }
  });

  const handleDeleteWarehouse = async (wh) => {
    const ok = window.confirm(`Delete warehouse "${wh.name}"?`);
    if (!ok) return;

    try {
      await apiFetch(`/api/warehouses/${wh._id}`, { method: 'DELETE' });
      showBanner(`Warehouse "${wh.name}" deleted.`, 'success');
      await refreshAllData(true);
    } catch (err) {
      showBanner(err.message, 'error');
    }
  };

  // Item Create & Edit / Move
  openAddItemBtn.addEventListener('click', () => {
    if (warehouses.length === 0) {
      showBanner('Please create a warehouse first before adding items.', 'error');
      return;
    }
    document.getElementById('itemModalTitle').textContent = 'Add Item';
    document.getElementById('itemEditId').value = '';
    document.getElementById('itemForm').reset();
    if (warehouseFilter.value) {
      document.getElementById('itemWarehouseSelect').value = warehouseFilter.value;
    }
    document.getElementById('itemSku').disabled = false;
    document.getElementById('itemSkuGroup').classList.remove('hidden');
    document.getElementById('itemQuantityGroup').classList.remove('hidden');
    document.getElementById('itemQuantity').value = '0';
    document.getElementById('itemUnitPrice').value = '0';
    openModal('itemModal', 'itemModalError');
  });

  const openEditItemModal = (item) => {
    document.getElementById('itemModalTitle').textContent = `Edit / Move Item (${item.sku})`;
    document.getElementById('itemEditId').value = item._id;
    document.getElementById('itemWarehouseSelect').value = getItemWarehouseId(item);
    document.getElementById('itemName').value = item.name;
    document.getElementById('itemCategory').value = item.category || '';
    document.getElementById('itemUnitPrice').value = String(item.unitPrice ?? 0);

    // PUT /api/items/:id forbids changing SKU or Quantity
    document.getElementById('itemSkuGroup').classList.add('hidden');
    document.getElementById('itemQuantityGroup').classList.add('hidden');
    openModal('itemModal', 'itemModalError');
  };

  document.getElementById('itemForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('itemEditId').value;
    const warehouseId = document.getElementById('itemWarehouseSelect').value;
    const name = document.getElementById('itemName').value.trim();
    const category = document.getElementById('itemCategory').value.trim();
    const unitPrice = Number(document.getElementById('itemUnitPrice').value);

    const saveBtn = document.getElementById('itemSaveBtn');
    saveBtn.disabled = true;

    try {
      if (editId) {
        await apiFetch(`/api/items/${editId}`, {
          method: 'PUT',
          body: { warehouseId, name, category, unitPrice },
        });
        showBanner('Item updated successfully.', 'success');
      } else {
        const sku = document.getElementById('itemSku').value.trim();
        const quantity = Number(document.getElementById('itemQuantity').value);
        await apiFetch('/api/items', {
          method: 'POST',
          body: { warehouseId, sku, name, category, quantity, unitPrice },
        });
        showBanner('Item added successfully.', 'success');
      }
      closeModal('itemModal');
      await refreshAllData(true);
    } catch (err) {
      showModalError('itemModalError', err.message);
    } finally {
      saveBtn.disabled = false;
    }
  });

  // Stock Adjustment
  const openStockModal = (item) => {
    document.getElementById('stockItemId').value = item._id;
    document.getElementById('stockItemSummary').textContent =
      `${item.name} (${item.sku}) — Current quantity: ${item.quantity}`;
    document.getElementById('stockChangeInput').value = '';
    openModal('stockModal', 'stockModalError');
  };

  document.querySelectorAll('[data-delta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.getAttribute('data-delta'));
      const input = document.getElementById('stockChangeInput');
      const current = Number(input.value) || 0;
      input.value = String(current + delta);
    });
  });

  document.getElementById('stockForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const itemId = document.getElementById('stockItemId').value;
    const rawVal = document.getElementById('stockChangeInput').value;
    const change = Number(rawVal);

    if (!rawVal || !Number.isInteger(change) || change === 0) {
      showModalError('stockModalError', 'Enter a non-zero whole number (e.g. 5 or -3).');
      return;
    }

    const saveBtn = document.getElementById('stockSaveBtn');
    saveBtn.disabled = true;

    try {
      await apiFetch(`/api/items/${itemId}/stock`, {
        method: 'PATCH',
        body: { change },
      });
      closeModal('stockModal');
      showBanner('Stock updated successfully.', 'success');
      await refreshAllData(true);
    } catch (err) {
      showModalError('stockModalError', err.message);
    } finally {
      saveBtn.disabled = false;
    }
  });

  // Delete Item (Admin only)
  const handleDeleteItem = async (item) => {
    const ok = window.confirm(`Delete item "${item.name}" (${item.sku})?`);
    if (!ok) return;

    try {
      await apiFetch(`/api/items/${item._id}`, { method: 'DELETE' });
      showBanner(`Item "${item.sku}" deleted.`, 'success');
      await refreshAllData(true);
    } catch (err) {
      showBanner(err.message, 'error');
    }
  };

  // CSV Download sending Bearer token
  exportCsvBtn.addEventListener('click', async () => {
    exportCsvBtn.disabled = true;
    try {
      const qs = buildFilterQueryString();
      const response = await fetch(`/api/items/export/csv${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 401) {
        handleLogout();
        return;
      }
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'CSV export failed');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'warehouse-items.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showBanner('CSV exported successfully.', 'success');
    } catch (err) {
      showBanner(err.message, 'error');
    } finally {
      exportCsvBtn.disabled = false;
    }
  });

  // Filter & Sort Event Listeners
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadFilteredItems, 200);
  });
  warehouseFilter.addEventListener('change', handleDropdownFilterChange);
  categoryFilter.addEventListener('change', handleDropdownFilterChange);
  sortSelect.addEventListener('change', loadFilteredItems);
  orderSelect.addEventListener('change', loadFilteredItems);
  resetFiltersBtn.addEventListener('click', resetAllFilters);

  // Initial load: verify user session via GET /api/auth/me, then load data
  const init = async () => {
    try {
      const meRes = await apiFetch('/api/auth/me');
      currentUser = meRes.data;

      userNameDisplay.textContent = currentUser.name;
      userRoleDisplay.textContent = currentUser.role;
      userRoleDisplay.className = `role-badge ${currentUser.role}`;

      if (currentUser.role === 'admin') {
        openAddWarehouseBtn.classList.remove('hidden');
      }

      await refreshAllData();
    } catch (err) {
      // 401 is already redirected inside apiFetch
      showBanner(err.message, 'error');
    }
  };

  init();
})();
