(() => {
  const STATE_KEY = "belagaviloop_state_v1";
  const AUTH_KEY = "belagaviloop_auth_v1";
  const USERS_KEY = "belagaviloop_users_v1";
  const THEME_KEY = "site-theme";
  const ADMIN_SESSION_KEY = "belagaviloop_admin_session";

  const ADMIN_ID = "admin";
  const ADMIN_PASSCODE = "admin123";

  const { categories, initialListings, extraListings, createFallbackDataUri } = window.BELAGAVI_DATA;

  let activeView = "overview";
  let statusFilter = "all";
  let inspectionSearch = "";
  let inventoryCatFilter = "ALL";
  let inventorySearch = "";
  let userSearch = "";

  let activeRejectId = null;
  let activeEditId = null;
  let activeDeleteId = null;

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const container = document.getElementById("adminToastContainer");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
  }

  /* ---------------- THEME SYNC ---------------- */
  function getTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function applyTheme(theme, persist = false) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, resolved);
      } catch {
        // Ignore storage errors
      }
    }
    syncThemeButtons();
  }

  function syncThemeButtons() {
    const isDark = getTheme() === "dark";
    const label = isDark ? "Light Mode" : "Dark Mode";
    const headerBtn = document.getElementById("themeBtnText");
    if (headerBtn) headerBtn.textContent = label;
    const gateBtn = document.getElementById("gateThemeToggle");
    if (gateBtn) gateBtn.textContent = label;
  }

  function toggleTheme() {
    applyTheme(getTheme() === "dark" ? "light" : "dark", true);
  }

  /* ---------------- STORAGE BRIDGE ---------------- */
  function hydrateListings(rawListings) {
    const seedById = new Map([...initialListings, ...extraListings].map(item => [item.id, item]));
    return rawListings.map(item => {
      const seed = seedById.get(item.id);
      const images = Array.isArray(item.images) && item.images.length > 0
        ? item.images
        : (item.image ? [item.image] : (seed && seed.images ? [...seed.images] : []));
      return {
        ...item,
        status: item.status || "approved",
        images
      };
    });
  }

  function loadMarketplaceState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) {
        return {
          listings: hydrateListings(structuredClone(initialListings)),
          savedIds: [],
          inquiries: [],
          extraLoadedCount: 0
        };
      }
      const parsed = JSON.parse(raw);
      return {
        listings: Array.isArray(parsed.listings)
          ? hydrateListings(parsed.listings)
          : hydrateListings(structuredClone(initialListings)),
        savedIds: Array.isArray(parsed.savedIds) ? parsed.savedIds : [],
        inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
        extraLoadedCount: Number.isFinite(parsed.extraLoadedCount) ? parsed.extraLoadedCount : 0
      };
    } catch {
      return {
        listings: hydrateListings(structuredClone(initialListings)),
        savedIds: [],
        inquiries: [],
        extraLoadedCount: 0
      };
    }
  }

  function saveMarketplaceState(nextState) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(nextState));
    } catch {
      // Ignore quota errors
    }
  }

  function loadUsersDirectory() {
    let users = [];
    try {
      const raw = localStorage.getItem(USERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) users = parsed;
    } catch {
      users = [];
    }

    // Merge active authenticated user from belagaviloop_auth_v1 if missing from directory
    try {
      const authRaw = localStorage.getItem(AUTH_KEY);
      if (authRaw) {
        const authParsed = JSON.parse(authRaw);
        if (authParsed && authParsed.authStatus === "authenticated_complete" && authParsed.user) {
          const u = authParsed.user;
          const exists = users.some(entry =>
            entry.id === u.id ||
            (u.email && entry.email && entry.email.toLowerCase() === u.email.toLowerCase()) ||
            (u.mobile && entry.mobile && entry.mobile === u.mobile)
          );
          if (!exists) {
            users.unshift({
              id: u.id,
              fullName: u.fullName || "Registered User",
              email: u.email || "",
              mobile: u.mobile || "",
              city: u.city || "",
              authProvider: u.authProvider || "mobile",
              joinedAt: u.joinedAt || new Date().toISOString(),
              blocked: Boolean(u.blocked)
            });
          }
        }
      }
    } catch {
      // Ignore parse errors
    }

    return users;
  }

  function saveUsersDirectory(users) {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch {
      // Ignore quota errors
    }
  }

  function getPrimaryImage(item) {
    if (Array.isArray(item.images) && item.images.length > 0) return item.images[0];
    if (item.image) return item.image;
    return createFallbackDataUri(item.category, item.title);
  }

  function bindFallbacks(root) {
    if (!root) return;
    root.querySelectorAll("img[data-fb-cat]").forEach(img => {
      const applyFb = () => {
        if (img.dataset.fbDone === "1") return;
        img.dataset.fbDone = "1";
        img.src = createFallbackDataUri(
          img.getAttribute("data-fb-cat"),
          img.getAttribute("data-fb-title")
        );
      };
      if (img.complete && img.naturalWidth === 0) {
        applyFb();
        return;
      }
      img.addEventListener("error", applyFb, { once: true });
    });
  }

  function formatStatusLabel(status) {
    if (status === "under_inspection") return "Under Inspection";
    if (status === "rejected") return "Rejected";
    return "Approved";
  }

  function formatDate(item) {
    if (item.createdAt) {
      try {
        return new Date(item.createdAt * 1000).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric"
        });
      } catch {
        return item.date || "—";
      }
    }
    return item.date || "—";
  }

  /* ---------------- ADMIN ACTIONS ---------------- */
  function approveListing(id) {
    const state = loadMarketplaceState();
    const target = state.listings.find(item => item.id === id);
    if (!target) return;
    target.status = "approved";
    delete target.rejectionReason;
    if (target.date === "UNDER INSPECTION" || target.date === "REJECTED") {
      target.date = "JUST NOW";
    }
    saveMarketplaceState(state);
    renderDashboard();
    showToast(`Approved "${target.title}" — now live on BelagaviLoop.`);
  }

  function openRejectModal(id) {
    const state = loadMarketplaceState();
    const target = state.listings.find(item => item.id === id);
    if (!target) return;
    activeRejectId = id;
    document.getElementById("rejectTargetName").textContent = `Rejecting "${target.title}" by ${target.seller || "Seller"}.`;
    document.getElementById("rejectReasonInput").value = target.rejectionReason || "";
    openModal("rejectModal");
  }

  function openEditModal(id) {
    const state = loadMarketplaceState();
    const target = state.listings.find(item => item.id === id);
    if (!target) return;
    activeEditId = id;
    document.getElementById("editTitleInput").value = target.title;
    document.getElementById("editCategorySelect").value = target.category;
    document.getElementById("editPriceInput").value = target.price;
    document.getElementById("editNumericPriceInput").value = target.numericPrice ?? "";
    document.getElementById("editFeaturedCheck").checked = Boolean(target.featured);
    openModal("editModal");
  }

  function openDeleteModal(id) {
    const state = loadMarketplaceState();
    const target = state.listings.find(item => item.id === id);
    if (!target) return;
    activeDeleteId = id;
    document.getElementById("deleteTargetName").textContent =
      `This will permanently delete "${target.title}" from the marketplace database.`;
    openModal("deleteModal");
  }

  function toggleFeatured(id) {
    const state = loadMarketplaceState();
    const target = state.listings.find(item => item.id === id);
    if (!target) return;
    target.featured = !target.featured;
    saveMarketplaceState(state);
    renderDashboard();
    showToast(`${target.featured ? "Featured" : "Unfeatured"} "${target.title}".`);
  }

  function openInspectModal(id) {
    const state = loadMarketplaceState();
    const item = state.listings.find(i => i.id === id);
    if (!item) return;

    const status = item.status || "approved";
    const badge = document.getElementById("inspectStatusBadge");
    badge.className = `status-badge status-badge--${escapeHtml(status)}`;
    badge.textContent = formatStatusLabel(status);
    document.getElementById("inspectTitle").textContent = item.title;

    const imgs = Array.isArray(item.images) && item.images.length > 0
      ? item.images
      : [getPrimaryImage(item)];

    const galleryHtml = imgs.map((src, idx) => `
      <img
        src="${escapeHtml(src)}"
        alt="${escapeHtml(item.title)} image ${idx + 1}"
        data-fb-cat="${escapeHtml(item.category)}"
        data-fb-title="${escapeHtml(item.title)}"
      />
    `).join("");

    const reasonHtml = item.rejectionReason
      ? `<p style="color:var(--danger);font-size:13px;margin-bottom:12px;"><strong>Rejection Reason:</strong> ${escapeHtml(item.rejectionReason)}</p>`
      : "";

    const body = document.getElementById("inspectBody");
    body.innerHTML = `
      <div class="inspect-gallery">${galleryHtml}</div>
      <div class="inspect-meta-grid">
        <div><strong>Category:</strong> ${escapeHtml(item.category)}</div>
        <div><strong>Price:</strong> ${escapeHtml(item.price)}</div>
        <div><strong>Quantity / Grade:</strong> ${escapeHtml(item.meta)}</div>
        <div><strong>Location:</strong> ${escapeHtml(item.location)}</div>
        <div><strong>Seller:</strong> ${escapeHtml(item.seller || "Verified Belagavi Unit")}</div>
        <div><strong>Submitted:</strong> ${escapeHtml(formatDate(item))}</div>
      </div>
      ${reasonHtml}
      <p style="font-size:13.5px;color:var(--text-secondary);margin-bottom:18px;">${escapeHtml(item.description || "No description provided.")}</p>
      <div class="modal-actions">
        ${status !== "approved" ? `<button type="button" class="btn-primary" id="inspectApproveBtn">✓ Approve Listing</button>` : ""}
        ${status !== "rejected" ? `<button type="button" class="btn-outline" id="inspectRejectBtn">✕ Reject Listing</button>` : ""}
        <button type="button" class="btn-danger" id="inspectDeleteBtn">🗑 Delete</button>
      </div>
    `;
    bindFallbacks(body);

    const appBtn = document.getElementById("inspectApproveBtn");
    if (appBtn) {
      appBtn.addEventListener("click", () => {
        closeModal("inspectModal");
        approveListing(item.id);
      });
    }
    const rejBtn = document.getElementById("inspectRejectBtn");
    if (rejBtn) {
      rejBtn.addEventListener("click", () => {
        closeModal("inspectModal");
        openRejectModal(item.id);
      });
    }
    document.getElementById("inspectDeleteBtn").addEventListener("click", () => {
      closeModal("inspectModal");
      openDeleteModal(item.id);
    });

    openModal("inspectModal");
  }

  function toggleUserBlocked(userId) {
    const users = loadUsersDirectory();
    const target = users.find(u => u.id === userId);
    if (!target) return;
    target.blocked = !Boolean(target.blocked);
    saveUsersDirectory(users);

    // Sync block flag onto active belagaviloop_auth_v1 user if matching
    try {
      const authRaw = localStorage.getItem(AUTH_KEY);
      if (authRaw) {
        const authParsed = JSON.parse(authRaw);
        if (authParsed && authParsed.user && (
          authParsed.user.id === target.id ||
          (target.email && authParsed.user.email === target.email) ||
          (target.mobile && authParsed.user.mobile === target.mobile)
        )) {
          authParsed.user.blocked = target.blocked;
          localStorage.setItem(AUTH_KEY, JSON.stringify(authParsed));
        }
      }
    } catch {
      // Ignore storage errors
    }

    renderDashboard();
    showToast(`${target.blocked ? "Blocked" : "Unblocked"} ${target.fullName}.`);
  }

  /* ---------------- RENDER MODULES ---------------- */
  function buildProductRowHtml(item, mode = "inspection") {
    const status = item.status || "approved";
    const thumb = getPrimaryImage(item);
    const actionsHtml = mode === "inventory"
      ? `
        <button type="button" class="act-btn ${item.featured ? "featured-on" : ""}" data-act="feature" data-id="${item.id}">
          ${item.featured ? "★ Featured" : "☆ Feature"}
        </button>
        <button type="button" class="act-btn" data-act="edit" data-id="${item.id}">Edit</button>
        <button type="button" class="act-btn" data-act="inspect" data-id="${item.id}">Inspect</button>
      `
      : `
        ${status !== "approved" ? `<button type="button" class="act-btn approve" data-act="approve" data-id="${item.id}" title="Approve">✓ Approve</button>` : ""}
        ${status !== "rejected" ? `<button type="button" class="act-btn reject" data-act="reject" data-id="${item.id}" title="Reject">✕ Reject</button>` : ""}
        <button type="button" class="act-btn" data-act="inspect" data-id="${item.id}">Inspect</button>
        <button type="button" class="act-btn delete" data-act="delete" data-id="${item.id}" title="Delete">🗑</button>
      `;

    return `
      <tr>
        <td>
          <div class="product-cell">
            <div class="thumb-box">
              <img
                src="${escapeHtml(thumb)}"
                alt="${escapeHtml(item.title)}"
                loading="lazy"
                data-fb-cat="${escapeHtml(item.category)}"
                data-fb-title="${escapeHtml(item.title)}"
              />
            </div>
            <div>
              <div class="cell-title">${escapeHtml(item.title)}</div>
              <div class="cell-sub">${escapeHtml(item.meta || "")}</div>
            </div>
          </div>
        </td>
        <td>${escapeHtml(item.category)}</td>
        <td><strong>${escapeHtml(item.price)}</strong></td>
        <td>
          <div>${escapeHtml(item.seller || "—")}</div>
          <div class="cell-sub">${escapeHtml(item.location)}</div>
        </td>
        <td><span class="status-badge status-badge--${escapeHtml(status)}">${escapeHtml(formatStatusLabel(status))}</span></td>
        <td class="cell-sub">${escapeHtml(formatDate(item))}</td>
        <td><div class="action-group">${actionsHtml}</div></td>
      </tr>
    `;
  }

  function bindTableActions(root) {
    root.querySelectorAll("[data-act]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-id"));
        const act = btn.getAttribute("data-act");
        if (act === "approve") approveListing(id);
        else if (act === "reject") openRejectModal(id);
        else if (act === "inspect") openInspectModal(id);
        else if (act === "delete") openDeleteModal(id);
        else if (act === "edit") openEditModal(id);
        else if (act === "feature") toggleFeatured(id);
      });
    });
  }

  function renderOverview(state, users) {
    const approved = state.listings.filter(i => (i.status || "approved") === "approved");
    const underInspection = state.listings.filter(i => i.status === "under_inspection");
    const rejected = state.listings.filter(i => i.status === "rejected");

    const previewRows = underInspection.length
      ? underInspection.map(item => buildProductRowHtml(item, "inspection")).join("")
      : "";

    return `
      <div class="page-header">
        <div>
          <h2>Marketplace Overview</h2>
          <p>Live inventory health, moderation queue, and registered BelagaviLoop businesses</p>
        </div>
        <button type="button" class="btn-primary" id="jumpQueueBtn">Open Inspection Queue (${underInspection.length})</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Active Public Products</div>
          <div class="kpi-value">${approved.length}</div>
        </div>
        <div class="kpi-card highlight">
          <div class="kpi-label">Under Inspection</div>
          <div class="kpi-value">${underInspection.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Approved Listings</div>
          <div class="kpi-value">${approved.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Rejected Listings</div>
          <div class="kpi-value">${rejected.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Registered Users</div>
          <div class="kpi-value">${users.length}</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Products Awaiting Inspection (${underInspection.length})</h3>
        </div>
        ${underInspection.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Seller</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>${previewRows}</tbody>
            </table>
          </div>
        ` : `<div class="empty-box">No listings currently under inspection. New user submissions from the main site appear here automatically.</div>`}
      </div>
    `;
  }

  function renderInspectionView(state) {
    const q = inspectionSearch.trim().toLowerCase();
    const filtered = state.listings.filter(item => {
      const st = item.status || "approved";
      const matchStatus = statusFilter === "all" || st === statusFilter;
      const matchQuery = !q || `${item.title} ${item.category} ${item.seller || ""} ${item.location}`.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });

    const counts = {
      all: state.listings.length,
      under_inspection: state.listings.filter(i => i.status === "under_inspection").length,
      approved: state.listings.filter(i => (i.status || "approved") === "approved").length,
      rejected: state.listings.filter(i => i.status === "rejected").length
    };

    const rowsHtml = filtered.map(item => buildProductRowHtml(item, "inspection")).join("");

    return `
      <div class="page-header">
        <div>
          <h2>Product Inspection &amp; Approval Queue</h2>
          <p>Approve, reject, inspect, or remove listings synced with the public marketplace</p>
        </div>
      </div>

      <div class="toolbar">
        <div class="filter-pills">
          <button type="button" class="pill-btn ${statusFilter === "all" ? "active" : ""}" data-status-pill="all">All (${counts.all})</button>
          <button type="button" class="pill-btn ${statusFilter === "under_inspection" ? "active" : ""}" data-status-pill="under_inspection">Under Inspection (${counts.under_inspection})</button>
          <button type="button" class="pill-btn ${statusFilter === "approved" ? "active" : ""}" data-status-pill="approved">Approved (${counts.approved})</button>
          <button type="button" class="pill-btn ${statusFilter === "rejected" ? "active" : ""}" data-status-pill="rejected">Rejected (${counts.rejected})</button>
        </div>
        <input type="search" class="search-input" id="inspectionSearchInput" placeholder="Search title, seller, category..." value="${escapeHtml(inspectionSearch)}" />
      </div>

      <div class="panel">
        ${filtered.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Seller</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        ` : `<div class="empty-box">No products match the selected filter.</div>`}
      </div>
    `;
  }

  function renderInventoryView(state) {
    const q = inventorySearch.trim().toLowerCase();
    const filtered = state.listings.filter(item => {
      const matchCat = inventoryCatFilter === "ALL" || item.category === inventoryCatFilter;
      const matchQuery = !q || `${item.title} ${item.category} ${item.seller || ""}`.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });

    const catPills = [
      { label: "All Categories", value: "ALL" },
      ...categories.map(c => ({
        label: c.name === "Wood Waste" ? "Wood Waste / Wood Products" : c.name,
        value: c.name
      }))
    ];

    const rowsHtml = filtered.map(item => buildProductRowHtml(item, "inventory")).join("");

    return `
      <div class="page-header">
        <div>
          <h2>Category &amp; Wood Products Inventory</h2>
          <p>Filter by category, highlight featured batches, or edit pricing &amp; categorization</p>
        </div>
      </div>

      <div class="toolbar">
        <div class="filter-pills">
          ${catPills.map(p => `
            <button type="button" class="pill-btn ${inventoryCatFilter === p.value ? "active" : ""}" data-cat-pill="${escapeHtml(p.value)}">${escapeHtml(p.label)}</button>
          `).join("")}
        </div>
        <input type="search" class="search-input" id="inventorySearchInput" placeholder="Filter inventory..." value="${escapeHtml(inventorySearch)}" />
      </div>

      <div class="panel">
        ${filtered.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Seller</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Manage</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        ` : `<div class="empty-box">No inventory items match this category filter.</div>`}
      </div>
    `;
  }

  function renderUsersView(users) {
    const q = userSearch.trim().toLowerCase();
    const filtered = users.filter(u =>
      !q || `${u.fullName} ${u.email} ${u.mobile} ${u.city}`.toLowerCase().includes(q)
    );

    const rowsHtml = filtered.map(u => {
      const joined = u.joinedAt
        ? new Date(u.joinedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
        : "—";
      const statusBadge = u.blocked
        ? `<span class="status-badge status-badge--blocked">Blocked</span>`
        : `<span class="status-badge status-badge--approved">Active</span>`;

      return `
        <tr>
          <td>
            <div class="cell-title">${escapeHtml(u.fullName)}</div>
            <div class="cell-sub">${escapeHtml(u.city || "Belagavi")}</div>
          </td>
          <td>${escapeHtml(u.email || "—")}</td>
          <td>${escapeHtml(u.mobile || "—")}</td>
          <td>${escapeHtml(u.authProvider === "google" ? "Google" : "Mobile OTP")}</td>
          <td class="cell-sub">${escapeHtml(joined)}</td>
          <td>${statusBadge}</td>
          <td>
            <button type="button" class="act-btn ${u.blocked ? "approve" : "reject"}" data-block-user="${escapeHtml(u.id)}">
              ${u.blocked ? "Unblock User" : "Block User"}
            </button>
          </td>
        </tr>
      `;
    }).join("");

    return `
      <div class="page-header">
        <div>
          <h2>Registered Users Directory</h2>
          <p>View completed business profiles and moderate account access</p>
        </div>
        <input type="search" class="search-input" id="userSearchInput" placeholder="Search name, email, city..." value="${escapeHtml(userSearch)}" />
      </div>

      <div class="panel">
        ${filtered.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>User &amp; City</th>
                  <th>Email</th>
                  <th>Mobile</th>
                  <th>Auth Method</th>
                  <th>Joined</th>
                  <th>Status</th>
                  <th>Moderation</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        ` : `<div class="empty-box">No registered users found yet. Users appear here once they finish profile onboarding on the main site.</div>`}
      </div>
    `;
  }

  function renderDashboard() {
    const main = document.getElementById("adminMain");
    if (!main) return;

    const state = loadMarketplaceState();
    const users = loadUsersDirectory();

    const pendingCount = state.listings.filter(i => i.status === "under_inspection").length;
    document.getElementById("sidebarPendingBadge").textContent = pendingCount;
    document.getElementById("sidebarUsersBadge").textContent = users.length;

    document.querySelectorAll(".nav-item[data-view]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-view") === activeView);
    });

    if (activeView === "inspection") {
      main.innerHTML = renderInspectionView(state);
    } else if (activeView === "inventory") {
      main.innerHTML = renderInventoryView(state);
    } else if (activeView === "users") {
      main.innerHTML = renderUsersView(users);
    } else {
      main.innerHTML = renderOverview(state, users);
    }

    bindFallbacks(main);
    bindTableActions(main);

    const jumpQueueBtn = document.getElementById("jumpQueueBtn");
    if (jumpQueueBtn) {
      jumpQueueBtn.addEventListener("click", () => {
        activeView = "inspection";
        statusFilter = "under_inspection";
        renderDashboard();
      });
    }

    main.querySelectorAll("[data-status-pill]").forEach(btn => {
      btn.addEventListener("click", () => {
        statusFilter = btn.getAttribute("data-status-pill");
        renderDashboard();
      });
    });

    const inspInput = document.getElementById("inspectionSearchInput");
    if (inspInput) {
      inspInput.addEventListener("input", e => {
        inspectionSearch = e.target.value;
        renderDashboard();
        const next = document.getElementById("inspectionSearchInput");
        if (next) {
          next.focus();
          next.setSelectionRange(next.value.length, next.value.length);
        }
      });
    }

    main.querySelectorAll("[data-cat-pill]").forEach(btn => {
      btn.addEventListener("click", () => {
        inventoryCatFilter = btn.getAttribute("data-cat-pill");
        renderDashboard();
      });
    });

    const invInput = document.getElementById("inventorySearchInput");
    if (invInput) {
      invInput.addEventListener("input", e => {
        inventorySearch = e.target.value;
        renderDashboard();
        const next = document.getElementById("inventorySearchInput");
        if (next) {
          next.focus();
          next.setSelectionRange(next.value.length, next.value.length);
        }
      });
    }

    const usrInput = document.getElementById("userSearchInput");
    if (usrInput) {
      usrInput.addEventListener("input", e => {
        userSearch = e.target.value;
        renderDashboard();
        const next = document.getElementById("userSearchInput");
        if (next) {
          next.focus();
          next.setSelectionRange(next.value.length, next.value.length);
        }
      });
    }

    main.querySelectorAll("[data-block-user]").forEach(btn => {
      btn.addEventListener("click", () => {
        toggleUserBlocked(btn.getAttribute("data-block-user"));
      });
    });
  }

  /* ---------------- MODALS & AUTH GATE ---------------- */
  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("open");
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("open");
  }

  function isAdminAuthenticated() {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) === "authenticated";
    } catch {
      return false;
    }
  }

  function enterAdminApp() {
    document.getElementById("adminGate").hidden = true;
    document.getElementById("adminApp").hidden = false;
    renderDashboard();
  }

  function exitAdminApp() {
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // Ignore
    }
    document.getElementById("adminApp").hidden = true;
    document.getElementById("adminGate").hidden = false;
    document.getElementById("adminPassInput").value = "";
  }

  function bindGlobalEvents() {
    syncThemeButtons();

    document.getElementById("gateThemeToggle").addEventListener("click", toggleTheme);
    document.getElementById("headerThemeToggle").addEventListener("click", toggleTheme);

    document.getElementById("adminLoginForm").addEventListener("submit", e => {
      e.preventDefault();
      const id = document.getElementById("adminIdInput").value.trim();
      const pass = document.getElementById("adminPassInput").value;
      const errEl = document.getElementById("adminGateError");

      if (id !== ADMIN_ID || pass !== ADMIN_PASSCODE) {
        errEl.textContent = "Invalid Admin ID or Passcode.";
        return;
      }

      errEl.textContent = "";
      try {
        sessionStorage.setItem(ADMIN_SESSION_KEY, "authenticated");
      } catch {
        // Ignore
      }
      enterAdminApp();
    });

    document.getElementById("adminLogoutBtn").addEventListener("click", () => {
      exitAdminApp();
      showToast("Signed out of Admin Control Center.");
    });

    document.getElementById("mobileSidebarBtn").addEventListener("click", () => {
      document.getElementById("adminSidebar").classList.toggle("open");
    });

    document.querySelectorAll(".nav-item[data-view]").forEach(btn => {
      btn.addEventListener("click", () => {
        activeView = btn.getAttribute("data-view");
        document.getElementById("adminSidebar").classList.remove("open");
        renderDashboard();
      });
    });

    document.querySelectorAll("[data-close-modal]").forEach(btn => {
      btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-modal")));
    });

    document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
      backdrop.addEventListener("click", e => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });

    document.addEventListener("keydown", e => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop.open").forEach(m => closeModal(m.id));
      }
    });

    document.getElementById("rejectForm").addEventListener("submit", e => {
      e.preventDefault();
      if (activeRejectId === null) return;
      const state = loadMarketplaceState();
      const target = state.listings.find(item => item.id === activeRejectId);
      if (target) {
        target.status = "rejected";
        target.rejectionReason = document.getElementById("rejectReasonInput").value.trim();
        saveMarketplaceState(state);
        renderDashboard();
        showToast(`Rejected "${target.title}" — hidden from public feed.`);
      }
      activeRejectId = null;
      closeModal("rejectModal");
    });

    document.getElementById("editForm").addEventListener("submit", e => {
      e.preventDefault();
      if (activeEditId === null) return;
      const state = loadMarketplaceState();
      const target = state.listings.find(item => item.id === activeEditId);
      if (target) {
        target.title = document.getElementById("editTitleInput").value.trim() || target.title;
        target.category = document.getElementById("editCategorySelect").value;
        target.price = document.getElementById("editPriceInput").value.trim() || target.price;
        const numVal = document.getElementById("editNumericPriceInput").value;
        target.numericPrice = numVal !== "" ? Number(numVal) : null;
        target.featured = document.getElementById("editFeaturedCheck").checked;
        saveMarketplaceState(state);
        renderDashboard();
        showToast(`Updated "${target.title}".`);
      }
      activeEditId = null;
      closeModal("editModal");
    });

    document.getElementById("confirmDeleteBtn").addEventListener("click", () => {
      if (activeDeleteId === null) return;
      const state = loadMarketplaceState();
      const removed = state.listings.find(i => i.id === activeDeleteId);
      state.listings = state.listings.filter(i => i.id !== activeDeleteId);
      state.savedIds = state.savedIds.filter(id => id !== activeDeleteId);
      saveMarketplaceState(state);
      activeDeleteId = null;
      closeModal("deleteModal");
      renderDashboard();
      if (removed) showToast(`Deleted "${removed.title}".`);
    });

    // Live cross-tab sync with main site
    window.addEventListener("storage", e => {
      if (e.key === THEME_KEY && (e.newValue === "light" || e.newValue === "dark")) {
        applyTheme(e.newValue, false);
      }
      if ((e.key === STATE_KEY || e.key === USERS_KEY || e.key === AUTH_KEY) && isAdminAuthenticated()) {
        renderDashboard();
      }
    });
  }

  bindGlobalEvents();
  if (isAdminAuthenticated()) {
    enterAdminApp();
  }
})();
