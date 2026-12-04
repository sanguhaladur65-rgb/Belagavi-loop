(() => {
  const STORAGE_KEY = "belagaviloop_state_v1";
  const { categories, initialListings, extraListings, createFallbackDataUri } = window.BELAGAVI_DATA;

  const Auth = window.AuthStore;
  const MAX_UPLOAD_IMAGES = 4;

  const defaultQueries = [
    {
      id: 9001,
      listingId: 4,
      listingTitle: "Wooden Packaging Pallets",
      listingCategory: "Wood Waste",
      location: "Udyambag",
      counterparty: "Kaveri Logistics Belagavi",
      direction: "incoming",
      unread: true,
      createdAt: 1733220000,
      messages: [
        {
          id: 1,
          senderRole: "counterparty",
          senderName: "Kaveri Logistics Belagavi",
          text: "Hi, are 40 export pallets available for pickup tomorrow morning at Udyambag Gate 2?",
          timestamp: "10:15 AM"
        }
      ]
    }
  ];

  const defaultOffers = [
    {
      id: 8001,
      listingId: 4,
      listingTitle: "Wooden Packaging Pallets",
      listingCategory: "Wood Waste",
      offeredPrice: "₹ 135 / piece (40 pcs)",
      counterparty: "Belagavi Packaging Co.",
      direction: "incoming",
      date: "TODAY",
      status: "Pending"
    }
  ];

  const defaultState = {
    listings: initialListings,
    savedIds: [],
    savedIdsByUser: {},
    inquiries: [],
    queries: defaultQueries,
    offers: defaultOffers,
    extraLoadedCount: 0
  };

  let state = loadState();
  let activeCategory = "ALL";
  let showSavedOnly = false;
  let currentDetailId = null;
  let activeDetailImages = [];
  let activeDetailImageIndex = 0;
  let uploadedPhotos = [];
  let activeDashboardTab = "profile";

  function hydrateListingImages(rawListings) {
    const seedById = new Map([...initialListings, ...extraListings].map(item => [item.id, item]));
    return rawListings.map(item => {
      const seed = seedById.get(item.id);
      const isWoodItem = /wood|timber|pallet|sawdust/i.test(`${item.category || ""} ${item.title || ""}`);
      if (isWoodItem && seed && seed.image && !item.image) {
        return {
          ...item,
          image: seed.image,
          images: Array.isArray(seed.images) ? [...seed.images] : [seed.image]
        };
      }
      if (Array.isArray(item.images) && item.images.length > 0) {
        return item;
      }
      if (item.image) {
        return { ...item, images: [item.image] };
      }
      if (seed && Array.isArray(seed.images) && seed.images.length > 0) {
        return { ...item, images: [...seed.images] };
      }
      if (item.imageDataUrl) {
        return { ...item, images: [item.imageDataUrl] };
      }
      return { ...item, images: [] };
    });
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        listings: Array.isArray(parsed.listings)
          ? hydrateListingImages(parsed.listings)
          : structuredClone(initialListings),
        savedIds: Array.isArray(parsed.savedIds) ? parsed.savedIds : [],
        savedIdsByUser: parsed.savedIdsByUser && typeof parsed.savedIdsByUser === "object" ? parsed.savedIdsByUser : {},
        inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
        queries: Array.isArray(parsed.queries) ? parsed.queries : structuredClone(defaultQueries),
        offers: Array.isArray(parsed.offers) ? parsed.offers : structuredClone(defaultOffers),
        extraLoadedCount: Number.isFinite(parsed.extraLoadedCount) ? parsed.extraLoadedCount : 0
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  function getActiveSavedIds() {
    const authedUser = Auth && Auth.isAuthenticated() ? Auth.getUser() : null;
    if (authedUser && authedUser.id) {
      if (!Array.isArray(state.savedIdsByUser[authedUser.id])) {
        state.savedIdsByUser[authedUser.id] = Array.isArray(state.savedIds) ? [...state.savedIds] : [];
      }
      state.savedIds = state.savedIdsByUser[authedUser.id];
      return state.savedIds;
    }
    return [];
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors if localStorage is unavailable
    }
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message, variant = "success") {
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    toast.className = `toast ${variant}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3400);
  }

  function getItemImages(item) {
    if (Array.isArray(item.images) && item.images.length > 0) {
      return item.images;
    }
    if (item.image) {
      return [item.image];
    }
    if (item.imageDataUrl) {
      return [item.imageDataUrl];
    }
    return [createFallbackDataUri(item.category, item.title)];
  }

  function buildProductImgHtml(src, alt, category, title, lazy = true) {
    return `<img
      src="${escapeHtml(src)}"
      alt="${escapeHtml(alt)}"
      ${lazy ? 'loading="lazy"' : ""}
      decoding="async"
      data-fallback-cat="${escapeHtml(category)}"
      data-fallback-title="${escapeHtml(title)}"
    />`;
  }

  function bindImageLifecycle(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll("img[data-fallback-cat]").forEach(img => {
      const container = img.closest(".img-skeleton");
      const markDone = () => {
        img.classList.add("is-loaded");
        if (container) container.classList.remove("is-loading");
      };
      const applyFallback = () => {
        if (img.dataset.fallbackApplied === "1") {
          markDone();
          return;
        }
        img.dataset.fallbackApplied = "1";
        img.src = createFallbackDataUri(
          img.getAttribute("data-fallback-cat"),
          img.getAttribute("data-fallback-title")
        );
        markDone();
      };

      if (img.complete) {
        if (img.naturalWidth > 0) {
          markDone();
        } else {
          applyFallback();
        }
        return;
      }

      if (container) container.classList.add("is-loading");
      img.addEventListener("load", markDone, { once: true });
      img.addEventListener("error", applyFallback, { once: true });
    });
  }

  function isPublicApproved(item) {
    return !item.status || item.status === "approved";
  }

  function renderHeaderStats() {
    document.getElementById("savedCount").textContent = getActiveSavedIds().length;
    document.getElementById("statTotalListings").textContent = state.listings.filter(isPublicApproved).length;
    document.getElementById("statInquiries").textContent = state.inquiries.length;

    const accountBtn = document.getElementById("accountBtn");
    const authedUser = Auth && Auth.isAuthenticated() ? Auth.getUser() : null;
    if (authedUser) {
      accountBtn.className = "header-user-pill";
      accountBtn.innerHTML = `
        <span class="header-avatar" aria-hidden="true">${escapeHtml(authedUser.initials || "U")}</span>
        <span class="header-user-name">${escapeHtml(authedUser.fullName)}</span>
      `;
    } else {
      accountBtn.className = "login-link";
      accountBtn.textContent = "Login";
    }

    const wishlistBtn = document.getElementById("wishlistNavBtn");
    wishlistBtn.classList.toggle("active", showSavedOnly);
  }

  function renderCategoryStrip() {
    const buttons = document.querySelectorAll("#categoryStrip [data-category]");
    buttons.forEach(btn => {
      const cat = btn.getAttribute("data-category");
      btn.classList.toggle("active", !showSavedOnly && cat === activeCategory);
    });
  }

  function renderCategories() {
    const grid = document.getElementById("categoryGrid");
    grid.innerHTML = categories.map(cat => {
      const count = state.listings.filter(item => isPublicApproved(item) && item.category === cat.name).length;
      const isActive = !showSavedOnly && activeCategory === cat.name;
      return `
        <button type="button" class="cat-tile ${isActive ? "active" : ""}" data-cat-tile="${escapeHtml(cat.name)}">
          <div class="cat-icon-box" style="background:${cat.bg}; color:${cat.fg};">
            ${cat.iconSvg}
          </div>
          <span class="cat-tile-name">${escapeHtml(cat.name)}</span>
          <span class="cat-tile-count">${count} listing${count === 1 ? "" : "s"}</span>
        </button>
      `;
    }).join("");

    grid.querySelectorAll("[data-cat-tile]").forEach(tile => {
      tile.addEventListener("click", () => {
        const chosen = tile.getAttribute("data-cat-tile");
        selectCategory(activeCategory === chosen ? "ALL" : chosen);
      });
    });
  }

  function getFilteredListings() {
    const query = document.getElementById("searchInput").value.trim().toLowerCase();
    const loc = document.getElementById("locationSelect").value;
    const sortBy = document.getElementById("sortSelect").value;

    const activeSaved = getActiveSavedIds();
    const filtered = state.listings.filter(item => {
      if (!isPublicApproved(item)) return false;
      const matchCat = activeCategory === "ALL" || item.category === activeCategory;
      const matchLoc = loc === "ALL" || item.location === loc;
      const matchSaved = !showSavedOnly || activeSaved.includes(item.id);
      const haystack = `${item.title} ${item.category} ${item.meta} ${item.location} ${item.seller || ""} ${item.description || ""}`.toLowerCase();
      const matchQuery = !query || haystack.includes(query);
      return matchCat && matchLoc && matchSaved && matchQuery;
    });

    filtered.sort((a, b) => {
      if (sortBy === "newest") {
        return (b.createdAt || 0) - (a.createdAt || 0);
      }
      if (sortBy === "price-asc") {
        const pa = a.numericPrice ?? Number.MAX_SAFE_INTEGER;
        const pb = b.numericPrice ?? Number.MAX_SAFE_INTEGER;
        return pa - pb;
      }
      if (sortBy === "price-desc") {
        const pa = a.numericPrice ?? -1;
        const pb = b.numericPrice ?? -1;
        return pb - pa;
      }
      // featured first, then newest
      if (Boolean(b.featured) !== Boolean(a.featured)) {
        return b.featured ? 1 : -1;
      }
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    return filtered;
  }

  function renderCards() {
    const grid = document.getElementById("cardsGrid");
    const filtered = getFilteredListings();
    const query = document.getElementById("searchInput").value.trim();
    const loc = document.getElementById("locationSelect").value;

    const hasActiveFilter = activeCategory !== "ALL" || loc !== "ALL" || query !== "" || showSavedOnly;
    document.getElementById("resetFiltersBtn").hidden = !hasActiveFilter;

    const labelParts = [];
    if (showSavedOnly) labelParts.push("Saved Materials");
    else if (activeCategory !== "ALL") labelParts.push(activeCategory);
    else labelParts.push("All Listings");
    if (loc !== "ALL") labelParts.push(loc);
    if (query) labelParts.push(`"${query}"`);

    document.getElementById("activeFilterLabel").textContent =
      `Showing: ${labelParts.join(" • ")} (${filtered.length})`;

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <h3>No matching industrial materials found</h3>
          <p>Try clearing filters, switching Belagavi industrial zones, or posting a requirement.</p>
          <button type="button" class="load-more-btn" id="emptyResetBtn">Reset All Filters</button>
        </div>
      `;
      document.getElementById("emptyResetBtn").addEventListener("click", resetFilters);
    } else {
      let html = "";
      filtered.forEach((item, index) => {
        if (index === 5) {
          html += `
            <div class="seller-cta-card">
              <div>
                <h3>Have industrial byproducts to sell?</h3>
                <p>Connect directly with Belagavi foundries, brick kilns, and recyclers looking for reusable materials.</p>
              </div>
              <button type="button" id="inlineSellCtaBtn">Start Selling</button>
            </div>
          `;
        }

        const isSaved = getActiveSavedIds().includes(item.id);
        const itemImages = getItemImages(item);
        html += `
          <article class="ad-card ${item.featured ? "featured" : ""}" data-card-id="${item.id}" tabindex="0">
            <div class="card-thumb img-skeleton is-loading">
              ${item.featured ? '<span class="badge-featured">FEATURED</span>' : ""}
              <span class="badge-cat-tag">${escapeHtml(item.category)}</span>
              ${itemImages.length > 1 ? `<span class="badge-photo-count">${itemImages.length} photos</span>` : ""}
              <button
                type="button"
                class="wishlist-heart ${isSaved ? "saved" : ""}"
                data-save-id="${item.id}"
                aria-label="${isSaved ? "Remove from saved" : "Save material"}"
                title="${isSaved ? "Remove from saved" : "Save material"}"
              >
                ${isSaved ? "&#9829;" : "&#9825;"}
              </button>
              ${buildProductImgHtml(itemImages[0], item.title, item.category, item.title, true)}
            </div>
            <div class="card-body">
              <div>
                <div class="card-price">${escapeHtml(item.price)}</div>
                <div class="card-meta">${escapeHtml(item.meta)}</div>
                <div class="card-title">${escapeHtml(item.title)}</div>
              </div>
              <div class="card-footer">
                <span>${escapeHtml(item.location)}</span>
                <span>${escapeHtml(item.date)}</span>
              </div>
            </div>
          </article>
        `;
      });

      grid.innerHTML = html;
      bindImageLifecycle(grid);

      const inlineBtn = document.getElementById("inlineSellCtaBtn");
      if (inlineBtn) {
        Auth.protectAction(inlineBtn, "Sign in to list industrial materials", openPostModal);
      }

      grid.querySelectorAll("[data-card-id]").forEach(card => {
        card.addEventListener("click", e => {
          if (e.target.closest("[data-save-id]")) return;
          openDetailModal(Number(card.getAttribute("data-card-id")));
        });
        card.addEventListener("keydown", e => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openDetailModal(Number(card.getAttribute("data-card-id")));
          }
        });
      });

      grid.querySelectorAll("[data-save-id]").forEach(btn => {
        btn.addEventListener("click", e => {
          e.preventDefault();
          e.stopPropagation();
          const itemId = Number(btn.getAttribute("data-save-id"));
          Auth.requireAuth("Sign in to save materials", () => toggleSave(itemId));
        });
      });
    }

    const loadMoreWrap = document.getElementById("loadMoreWrap");
    const hasMore = state.extraLoadedCount < extraListings.length;
    loadMoreWrap.hidden = !hasMore || showSavedOnly;

    renderHeaderStats();
    renderCategoryStrip();
    renderCategories();
  }

  function selectCategory(cat) {
    activeCategory = cat;
    showSavedOnly = false;
    renderCards();
  }

  function resetFilters() {
    activeCategory = "ALL";
    showSavedOnly = false;
    document.getElementById("searchInput").value = "";
    document.getElementById("locationSelect").value = "ALL";
    document.getElementById("sortSelect").value = "featured";
    renderCards();
  }

  function toggleSave(id) {
    const activeSaved = getActiveSavedIds();
    const exists = activeSaved.includes(id);
    const next = exists ? activeSaved.filter(savedId => savedId !== id) : [...activeSaved, id];
    state.savedIds = next;
    const authedUser = Auth && Auth.isAuthenticated() ? Auth.getUser() : null;
    if (authedUser && authedUser.id) {
      state.savedIdsByUser[authedUser.id] = next;
    }
    if (exists) {
      showToast("Removed from saved materials.", "warning");
    } else {
      showToast("Material saved to your shortlist.");
    }
    saveState();
    renderCards();
    if (currentDetailId === id) {
      syncDetailSaveBtn(id);
    }
    if (window.UserDashboard && window.UserDashboard.isOpen()) {
      window.UserDashboard.refresh();
    }
  }

  function loadMoreMaterials() {
    if (state.extraLoadedCount >= extraListings.length) return;
    const nextBatch = extraListings.slice(state.extraLoadedCount, state.extraLoadedCount + 4);
    const existingIds = new Set(state.listings.map(i => i.id));
    nextBatch.forEach(item => {
      if (!existingIds.has(item.id)) {
        state.listings.push(item);
      }
    });
    state.extraLoadedCount += nextBatch.length;
    saveState();
    renderCards();
    showToast(`Loaded ${nextBatch.length} more Belagavi industrial listings.`);
  }

  function openModal(id) {
    document.getElementById(id).classList.add("open");
  }

  function openPostModal() {
    const authedUser = Auth.getUser();
    if (authedUser) {
      document.getElementById("newSeller").value = authedUser.fullName || "";
    }
    openModal("postModal");
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove("open");
    if (id === "detailModal") currentDetailId = null;
  }

  function syncDetailSaveBtn(id) {
    const btn = document.getElementById("detailSaveBtn");
    const saved = getActiveSavedIds().includes(id);
    btn.classList.toggle("saved", saved);
    btn.innerHTML = saved ? "&#9829; Saved" : "&#9825; Save";
  }

  function renderDetailGallery(item) {
    const mainWrap = document.getElementById("detailMediaMain");
    const thumbsRow = document.getElementById("detailThumbsRow");
    const activeSrc = activeDetailImages[activeDetailImageIndex] || activeDetailImages[0];

    mainWrap.classList.add("is-loading");
    mainWrap.innerHTML = buildProductImgHtml(
      activeSrc,
      `${item.title} photo ${activeDetailImageIndex + 1}`,
      item.category,
      item.title,
      false
    );
    bindImageLifecycle(mainWrap);

    if (activeDetailImages.length <= 1) {
      thumbsRow.hidden = true;
      thumbsRow.innerHTML = "";
      return;
    }

    thumbsRow.hidden = false;
    thumbsRow.innerHTML = activeDetailImages
      .map((src, idx) => `
        <button
          type="button"
          class="detail-thumb-btn img-skeleton is-loading ${idx === activeDetailImageIndex ? "active" : ""}"
          data-thumb-idx="${idx}"
          aria-label="View image ${idx + 1} of ${activeDetailImages.length}"
        >
          ${buildProductImgHtml(src, `${item.title} thumbnail ${idx + 1}`, item.category, item.title, true)}
        </button>
      `)
      .join("");
    bindImageLifecycle(thumbsRow);

    thumbsRow.querySelectorAll("[data-thumb-idx]").forEach(btn => {
      btn.addEventListener("click", () => {
        activeDetailImageIndex = Number(btn.getAttribute("data-thumb-idx"));
        renderDetailGallery(item);
      });
    });
  }

  function openDetailModal(id) {
    const item = state.listings.find(i => i.id === id);
    if (!item) return;
    currentDetailId = id;
    activeDetailImages = getItemImages(item);
    activeDetailImageIndex = 0;

    document.getElementById("detailCategory").textContent = item.category;
    renderDetailGallery(item);
    document.getElementById("detailPrice").textContent = item.price;
    document.getElementById("detailTitle").textContent = item.title;
    document.getElementById("detailDesc").textContent =
      item.description || "Industrial byproduct available for direct pickup and inspection in Belagavi.";
    document.getElementById("detailSeller").textContent = item.seller || "Verified Belagavi Unit";
    document.getElementById("detailLocationDate").textContent = `${item.location} Industrial Area • Posted ${item.date}`;

    const chips = item.meta.split("•").map(s => s.trim()).filter(Boolean);
    document.getElementById("detailMetaChips").innerHTML = chips
      .map(chip => `<span class="meta-chip">${escapeHtml(chip)}</span>`)
      .join("");

    const authedUser = Auth.getUser();
    if (authedUser) {
      document.getElementById("inqCompany").value = authedUser.fullName || "";
      document.getElementById("inqPhone").value = authedUser.mobile || authedUser.email || "";
    }

    syncDetailSaveBtn(id);
    openModal("detailModal");
  }

  function renderAccountModal() {
    const body = document.getElementById("accountBody");
    const authedUser = Auth.getUser();
    if (!Auth.isAuthenticated() || !authedUser) {
      closeModal("accountModal");
      Auth.openAuthModal("Sign in to view your profile", () => {
        renderAccountModal();
        openModal("accountModal");
      });
      return;
    }

    const myListings = state.listings.filter(item => item.ownerId && item.ownerId === authedUser.id);
    const savedListings = state.listings.filter(item => isPublicApproved(item) && state.savedIds.includes(item.id));
    const contactLine = [authedUser.email, authedUser.mobile].filter(Boolean).map(escapeHtml).join(" • ");

    let tabBodyHtml = "";
    if (activeDashboardTab === "listings") {
      tabBodyHtml = myListings.length
        ? `<div class="dashboard-list">
            ${myListings.map(item => {
              const thumb = getItemImages(item)[0];
              const itemStatus = item.status || "approved";
              const statusLabel = itemStatus === "under_inspection"
                ? "Under Inspection"
                : (itemStatus === "rejected" ? "Rejected" : "Approved");
              const reasonHtml = itemStatus === "rejected" && item.rejectionReason
                ? `<div class="dashboard-item-meta" style="color:var(--danger);">Note: ${escapeHtml(item.rejectionReason)}</div>`
                : "";
              return `
                <div class="dashboard-list-item">
                  <div class="dashboard-item-main">
                    <div class="dashboard-item-thumb img-skeleton is-loading">
                      ${buildProductImgHtml(thumb, item.title, item.category, item.title, true)}
                    </div>
                    <div>
                      <strong>${escapeHtml(item.title)}</strong>
                      <span class="listing-status-badge listing-status-badge--${escapeHtml(itemStatus)}">${escapeHtml(statusLabel)}</span>
                      <div class="dashboard-item-meta">${escapeHtml(item.price)} • ${escapeHtml(item.category)} • ${escapeHtml(item.location)}</div>
                      ${reasonHtml}
                    </div>
                  </div>
                  <button type="button" class="btn-danger-outline" data-delete-listing="${item.id}">Remove</button>
                </div>
              `;
            }).join("")}
          </div>`
        : `<div class="empty-state" style="padding:24px;">
            <h3>No Listings Posted Yet</h3>
            <p>Post surplus industrial materials to connect directly with local buyers.</p>
            <button type="button" class="load-more-btn" id="dashPostListingBtn">+ List Material</button>
          </div>`;
    } else if (activeDashboardTab === "saved") {
      tabBodyHtml = savedListings.length
        ? `<div class="dashboard-list">
            ${savedListings.map(item => {
              const thumb = getItemImages(item)[0];
              return `
                <div class="dashboard-list-item">
                  <div class="dashboard-item-main">
                    <div class="dashboard-item-thumb img-skeleton is-loading">
                      ${buildProductImgHtml(thumb, item.title, item.category, item.title, true)}
                    </div>
                    <div>
                      <strong>${escapeHtml(item.title)}</strong>
                      <div class="dashboard-item-meta">${escapeHtml(item.price)} • ${escapeHtml(item.location)}</div>
                    </div>
                  </div>
                  <div style="display:flex;gap:8px;">
                    <button type="button" class="reset-filters-btn" data-open-listing="${item.id}">View</button>
                    <button type="button" class="btn-danger-outline" data-unsave-listing="${item.id}">Remove</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>`
        : `<p class="modal-subtitle" style="margin-bottom:16px;">No saved materials yet. Click the heart icon on any listing to save it here.</p>`;
    } else if (activeDashboardTab === "inquiries") {
      tabBodyHtml = state.inquiries.length
        ? `<div class="dashboard-list">
            ${state.inquiries.map(inq => `
              <div class="dashboard-list-item">
                <div>
                  <strong>${escapeHtml(inq.listingTitle)}</strong> (${escapeHtml(inq.location)})
                  <div class="dashboard-item-meta">${escapeHtml(inq.message)}</div>
                </div>
              </div>
            `).join("")}
          </div>`
        : `<p class="modal-subtitle" style="margin-bottom:16px;">No inquiries sent yet. Open any material listing to message the seller.</p>`;
    } else {
      tabBodyHtml = `
        <div class="account-summary">
          <strong>${escapeHtml(authedUser.fullName)}</strong>
          <div class="seller-sub">${escapeHtml(authedUser.city)} • ${escapeHtml(authedUser.authProvider === "google" ? "Google Account" : "Mobile Verified")}</div>
          <div class="seller-sub">${contactLine}</div>
        </div>
        <div class="dashboard-stats-grid">
          <div class="dashboard-stat-card">
            <strong>${myListings.length}</strong>
            <span>My Listings</span>
          </div>
          <div class="dashboard-stat-card">
            <strong>${savedListings.length}</strong>
            <span>Saved Materials</span>
          </div>
          <div class="dashboard-stat-card">
            <strong>${state.inquiries.length}</strong>
            <span>Sent Inquiries</span>
          </div>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="dashboard-tabs" role="tablist">
        <button type="button" class="dashboard-tab-btn ${activeDashboardTab === "profile" ? "active" : ""}" data-dash-tab="profile">My Profile</button>
        <button type="button" class="dashboard-tab-btn ${activeDashboardTab === "listings" ? "active" : ""}" data-dash-tab="listings">My Listings (${myListings.length})</button>
        <button type="button" class="dashboard-tab-btn ${activeDashboardTab === "saved" ? "active" : ""}" data-dash-tab="saved">Saved (${savedListings.length})</button>
        <button type="button" class="dashboard-tab-btn ${activeDashboardTab === "inquiries" ? "active" : ""}" data-dash-tab="inquiries">Messages (${state.inquiries.length})</button>
      </div>
      ${tabBodyHtml}
      <button type="button" class="reset-filters-btn" id="logoutBtn" style="width:100%;">Sign Out</button>
    `;

    bindImageLifecycle(body);

    body.querySelectorAll("[data-dash-tab]").forEach(tabBtn => {
      tabBtn.addEventListener("click", () => {
        activeDashboardTab = tabBtn.getAttribute("data-dash-tab");
        renderAccountModal();
      });
    });

    const dashPostBtn = document.getElementById("dashPostListingBtn");
    if (dashPostBtn) {
      dashPostBtn.addEventListener("click", () => {
        closeModal("accountModal");
        openPostModal();
      });
    }

    body.querySelectorAll("[data-delete-listing]").forEach(btn => {
      btn.addEventListener("click", () => {
        const removeId = Number(btn.getAttribute("data-delete-listing"));
        state.listings = state.listings.filter(item => item.id !== removeId);
        state.savedIds = state.savedIds.filter(id => id !== removeId);
        saveState();
        renderCards();
        renderAccountModal();
        showToast("Listing removed.", "warning");
      });
    });

    body.querySelectorAll("[data-open-listing]").forEach(btn => {
      btn.addEventListener("click", () => {
        const targetId = Number(btn.getAttribute("data-open-listing"));
        closeModal("accountModal");
        openDetailModal(targetId);
      });
    });

    body.querySelectorAll("[data-unsave-listing]").forEach(btn => {
      btn.addEventListener("click", () => {
        const targetId = Number(btn.getAttribute("data-unsave-listing"));
        toggleSave(targetId);
        renderAccountModal();
      });
    });

    document.getElementById("logoutBtn").addEventListener("click", () => {
      Auth.logout();
      activeDashboardTab = "profile";
      showSavedOnly = false;
      closeModal("accountModal");
      renderCards();
      showToast("Signed out.", "warning");
    });
  }

  function openInfoModal(key) {
    const contentMap = {
      about: {
        title: "About BelagaviLoop",
        html: `
          <p>BelagaviLoop connects manufacturing units across Udyambag, Machhe, Kakati, Honaga, and Auto Nagar to keep reusable industrial byproducts in local circulation.</p>
          <p>Instead of paying landfill or haulage fees for foundry sand, metal turnings, wooden pallets, or clean packaging scrap, units can list surplus batches for fellow Belagavi businesses.</p>
        `
      },
      how: {
        title: "How BelagaviLoop Works",
        html: `
          <ul>
            <li><strong>1. List Surplus:</strong> Generators submit material grade, quantity, location, and pickup terms.</li>
            <li><strong>2. Clear Specifications:</strong> Listings show grade, condition, and pickup details upfront.</li>
            <li><strong>3. Direct Inquiry:</strong> Interested recyclers or manufacturers inspect the batch and coordinate direct pickup.</li>
          </ul>
        `
      },
      business: {
        title: "For Industrial Businesses",
        html: `
          <p>Reduce raw material procurement costs and turn recurring factory offcuts or packaging waste into predictable revenue streams.</p>
          <p>Click <strong>+ LIST MATERIAL</strong> at any time to submit an active or recurring byproduct batch.</p>
        `
      },
      contact: {
        title: "Contact BelagaviLoop",
        html: `
          <p>Industrial Circularity Desk — Belagavi, Karnataka</p>
          <p>Email: support@belagaviloop.local • Industrial Helpline: Mon–Sat, 9:30 AM – 6:00 PM IST</p>
        `
      },
      reuse: {
        title: "Responsible Reuse Guidelines",
        html: `
          <ul>
            <li>Only list non-hazardous, cleanly segregated industrial byproducts and packaging materials.</li>
            <li>Disclose moisture content, oil/coolant residue, and handling requirements accurately.</li>
            <li>Follow Karnataka State Pollution Control Board (KSPCB) transport and manifest norms where applicable.</li>
          </ul>
        `
      },
      terms: {
        title: "Terms & Privacy",
        html: `
          <p>BelagaviLoop acts as a local discovery exchange connecting industrial buyers and sellers in Belagavi. Pricing, material inspection, and logistics are finalized directly between transacting businesses.</p>
        `
      }
    };

    const entry = contentMap[key] || contentMap.about;
    document.getElementById("infoModalTitle").textContent = entry.title;
    document.getElementById("infoModalBody").innerHTML = entry.html;
    openModal("infoModal");
  }

  function bindEvents() {
    document.getElementById("brandLogo").addEventListener("click", e => {
      e.preventDefault();
      resetFilters();
    });

    document.getElementById("locationSelect").addEventListener("change", renderCards);
    document.getElementById("searchInput").addEventListener("input", renderCards);
    document.getElementById("searchBtn").addEventListener("click", renderCards);
    document.getElementById("sortSelect").addEventListener("change", renderCards);
    document.getElementById("resetFiltersBtn").addEventListener("click", resetFilters);
    document.getElementById("clearCategoryBtn").addEventListener("click", resetFilters);

    Auth.protectAction(
      document.getElementById("wishlistNavBtn"),
      "Sign in to view saved materials",
      () => {
        showSavedOnly = !showSavedOnly;
        renderCards();
      }
    );

    document.getElementById("footerBrowseBtn").addEventListener("click", () => {
      document.getElementById("materialsFeed").scrollIntoView({ behavior: "smooth" });
    });

    Auth.protectAction(
      document.getElementById("accountBtn"),
      "Sign in to view your dashboard",
      () => {
        if (window.UserDashboard) {
          window.UserDashboard.open("listings");
        } else {
          activeDashboardTab = "profile";
          renderAccountModal();
          openModal("accountModal");
        }
      }
    );

    Auth.protectAction(
      document.getElementById("openPostModalBtn"),
      "Sign in to list industrial materials",
      openPostModal
    );

    Auth.protectAction(
      document.getElementById("heroSellBtn"),
      "Sign in to list industrial materials",
      openPostModal
    );
    document.getElementById("heroBrowseBtn").addEventListener("click", () => {
      document.getElementById("materialsFeed").scrollIntoView({ behavior: "smooth" });
    });

    document.getElementById("loadMoreBtn").addEventListener("click", loadMoreMaterials);

    document.querySelectorAll("#categoryStrip [data-category]").forEach(btn => {
      btn.addEventListener("click", () => {
        selectCategory(btn.getAttribute("data-category"));
      });
    });

    document.querySelectorAll(".footer-filter-loc").forEach(btn => {
      btn.addEventListener("click", () => {
        document.getElementById("locationSelect").value = btn.getAttribute("data-loc");
        showSavedOnly = false;
        renderCards();
        document.getElementById("materialsFeed").scrollIntoView({ behavior: "smooth" });
      });
    });

    document.querySelectorAll(".footer-filter-cat").forEach(btn => {
      btn.addEventListener("click", () => {
        selectCategory(btn.getAttribute("data-cat"));
        document.getElementById("materialsFeed").scrollIntoView({ behavior: "smooth" });
      });
    });

    document.querySelectorAll(".footer-info-btn").forEach(btn => {
      btn.addEventListener("click", () => openInfoModal(btn.getAttribute("data-info")));
    });

    document.getElementById("footerDemoResetBtn").addEventListener("click", () => {
      localStorage.removeItem(STORAGE_KEY);
      state = structuredClone(defaultState);
      resetFilters();
      showToast("Demo marketplace data restored.");
    });

    // Modal close buttons & backdrop click
    document.querySelectorAll("[data-close]").forEach(btn => {
      btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close")));
    });

    document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
      backdrop.addEventListener("click", e => {
        if (e.target === backdrop) {
          closeModal(backdrop.id);
        }
      });
    });

    document.addEventListener("keydown", e => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop.open").forEach(m => closeModal(m.id));
      }
    });

    // Pricing mode toggle inside Post Material modal
    const priceTypeEl = document.getElementById("newPriceType");
    priceTypeEl.addEventListener("change", () => {
      const isFixed = priceTypeEl.value === "fixed";
      document.getElementById("priceAmountGroup").hidden = !isFixed;
      document.getElementById("priceUnitGroup").hidden = !isFixed;
    });

    function compressImageToDataUrl(file, previewUrl) {
      return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 960;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            try {
              resolve(canvas.toDataURL("image/jpeg", 0.82));
              return;
            } catch {
              // Fall back to FileReader below
            }
          }
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        };
        img.onerror = () => resolve(null);
        img.src = previewUrl;
      });
    }

    function clearUploadedPhotos() {
      uploadedPhotos.forEach(entry => {
        if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
      });
      uploadedPhotos = [];
      renderUploadPreviews();
    }

    function renderUploadPreviews() {
      const grid = document.getElementById("uploadPreviewGrid");
      const countLabel = document.getElementById("uploadCountLabel");
      countLabel.textContent = `${uploadedPhotos.length} / ${MAX_UPLOAD_IMAGES} selected`;

      if (uploadedPhotos.length === 0) {
        grid.hidden = true;
        grid.innerHTML = "";
        return;
      }

      grid.hidden = false;
      grid.innerHTML = uploadedPhotos
        .map((entry, idx) => `
          <div class="upload-preview-tile">
            <img src="${escapeHtml(entry.previewUrl)}" alt="Upload preview ${idx + 1}" />
            <button type="button" class="upload-remove-btn" data-remove-upload="${idx}" aria-label="Remove image ${idx + 1}">&times;</button>
          </div>
        `)
        .join("");

      grid.querySelectorAll("[data-remove-upload]").forEach(btn => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-remove-upload"));
          const [removed] = uploadedPhotos.splice(idx, 1);
          if (removed && removed.previewUrl) {
            URL.revokeObjectURL(removed.previewUrl);
          }
          renderUploadPreviews();
        });
      });
    }

    async function handleSelectedFiles(fileList) {
      const incoming = Array.from(fileList || []).filter(f => f.type && f.type.startsWith("image/"));
      if (incoming.length === 0) {
        showToast("Please select valid image files (PNG, JPG, WebP).", "warning");
        return;
      }

      const remainingSlots = MAX_UPLOAD_IMAGES - uploadedPhotos.length;
      if (remainingSlots <= 0) {
        showToast(`Maximum ${MAX_UPLOAD_IMAGES} photos allowed per listing.`, "warning");
        return;
      }

      const accepted = incoming.slice(0, remainingSlots);
      if (incoming.length > remainingSlots) {
        showToast(`Added ${accepted.length} photo(s); max ${MAX_UPLOAD_IMAGES} per listing.`, "warning");
      }

      for (const file of accepted) {
        const previewUrl = URL.createObjectURL(file);
        const entry = { previewUrl, dataUrl: null, readyPromise: null };
        entry.readyPromise = compressImageToDataUrl(file, previewUrl).then(res => {
          entry.dataUrl = res;
          return res;
        });
        uploadedPhotos.push(entry);
        renderUploadPreviews();
      }
    }

    const dropzone = document.getElementById("imageDropzone");
    const fileInput = document.getElementById("newImages");

    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
      }
    });

    dropzone.addEventListener("dragover", e => {
      e.preventDefault();
      dropzone.classList.add("is-dragover");
    });

    dropzone.addEventListener("dragleave", () => {
      dropzone.classList.remove("is-dragover");
    });

    dropzone.addEventListener("drop", e => {
      e.preventDefault();
      dropzone.classList.remove("is-dragover");
      handleSelectedFiles(e.dataTransfer ? e.dataTransfer.files : []);
    });

    fileInput.addEventListener("change", e => {
      handleSelectedFiles(e.target.files);
      fileInput.value = "";
    });

    window.addEventListener("beforeunload", () => {
      uploadedPhotos.forEach(entry => {
        if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
      });
    });

    // Submit New Material Listing
    document.getElementById("postForm").addEventListener("submit", async e => {
      e.preventDefault();
      const priceType = document.getElementById("newPriceType").value;
      const amountVal = Number(document.getElementById("newPriceAmount").value);
      const unitVal = document.getElementById("newPriceUnit").value;

      if (priceType === "fixed" && (!amountVal || amountVal <= 0)) {
        showToast("Please enter a valid price amount or select Contact Seller.", "warning");
        return;
      }

      await Promise.all(uploadedPhotos.map(entry => entry.readyPromise).filter(Boolean));

      const formattedPrice =
        priceType === "fixed"
          ? `₹ ${amountVal.toLocaleString("en-IN")} ${unitVal}`
          : "Contact Seller";

      const authedUser = Auth.getUser();
      const title = document.getElementById("newTitle").value.trim();
      const category = document.getElementById("newCat").value;
      const persistedImages = uploadedPhotos
        .map(entry => entry.dataUrl)
        .filter(Boolean);

      const newItem = {
        id: Date.now(),
        ownerId: authedUser ? authedUser.id : null,
        userId: authedUser ? authedUser.id : null,
        title,
        price: formattedPrice,
        numericPrice: priceType === "fixed" ? amountVal : null,
        meta: document.getElementById("newMeta").value.trim().toUpperCase(),
        category,
        location: document.getElementById("newLoc").value,
        date: "UNDER INSPECTION",
        createdAt: Math.floor(Date.now() / 1000),
        featured: false,
        status: "under_inspection",
        seller: document.getElementById("newSeller").value.trim(),
        description: document.getElementById("newDesc").value.trim(),
        images: persistedImages.length > 0 ? persistedImages : [createFallbackDataUri(category, title)]
      };

      state.listings.unshift(newItem);
      saveState();
      renderCards();

      e.target.reset();
      clearUploadedPhotos();
      document.getElementById("priceAmountGroup").hidden = false;
      document.getElementById("priceUnitGroup").hidden = false;

      closeModal("postModal");
      showToast(`"${newItem.title}" submitted and is now under inspection.`);
    });

    // Detail Save Button (Gated)
    Auth.protectAction(
      document.getElementById("detailSaveBtn"),
      "Sign in to save materials",
      () => {
        if (currentDetailId !== null) toggleSave(currentDetailId);
      }
    );

    // Inquiry Submit (Gated on button click before HTML validation + on form submit)
    Auth.protectAction(
      document.getElementById("inquirySubmitBtn"),
      "Sign in to contact this seller",
      () => {
        const form = document.getElementById("inquiryForm");
        if (form.requestSubmit) {
          // If fields are still empty after signing in, focus the message box cleanly
          const msgEl = document.getElementById("inqMsg");
          const compEl = document.getElementById("inqCompany");
          const phoneEl = document.getElementById("inqPhone");
          const authedUser = Auth.getUser();
          if (authedUser) {
            if (!compEl.value.trim()) compEl.value = authedUser.fullName || "";
            if (!phoneEl.value.trim()) phoneEl.value = authedUser.mobile || authedUser.email || "";
          }
          if (!msgEl.value.trim()) {
            msgEl.focus();
            showToast("Signed in! Enter your inquiry message and click Send.");
            return;
          }
        }
      }
    );

    document.getElementById("inquiryForm").addEventListener("submit", e => {
      e.preventDefault();
      Auth.requireAuth("Sign in to contact this seller", () => {
        const item = state.listings.find(i => i.id === currentDetailId);
        if (!item) return;

        const authedUser = Auth.getUser();
        const companyInput = document.getElementById("inqCompany");
        const phoneInput = document.getElementById("inqPhone");
        if (!companyInput.value.trim() && authedUser) companyInput.value = authedUser.fullName || "";
        if (!phoneInput.value.trim() && authedUser) phoneInput.value = authedUser.mobile || authedUser.email || "";

        const msgText = document.getElementById("inqMsg").value.trim();
        const offerVal = document.getElementById("inqOfferPrice") ? document.getElementById("inqOfferPrice").value.trim() : "";

        const inquiry = {
          id: Date.now(),
          listingId: item.id,
          listingTitle: item.title,
          location: item.location,
          company: companyInput.value.trim(),
          contact: phoneInput.value.trim(),
          message: msgText
        };

        state.inquiries.unshift(inquiry);

        // Create real message thread in User Dashboard Queries & Messages
        const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        state.queries.unshift({
          id: Date.now() + 1,
          listingId: item.id,
          listingTitle: item.title,
          listingCategory: item.category,
          location: item.location,
          counterparty: item.seller || "Verified Seller",
          direction: "outgoing",
          unread: false,
          createdAt: Math.floor(Date.now() / 1000),
          messages: [
            {
              id: Date.now() + 2,
              senderRole: "me",
              senderName: companyInput.value.trim(),
              text: offerVal ? `[Offer: ₹ ${Number(offerVal).toLocaleString("en-IN")}] ${msgText}` : msgText,
              timestamp: timeStr
            }
          ]
        });

        // If an offer price was entered, log outgoing offer in Order / Offer History
        if (offerVal && Number(offerVal) > 0) {
          state.offers.unshift({
            id: Date.now() + 3,
            listingId: item.id,
            listingTitle: item.title,
            listingCategory: item.category,
            offeredPrice: `₹ ${Number(offerVal).toLocaleString("en-IN")}`,
            counterparty: item.seller || "Verified Seller",
            direction: "outgoing",
            date: "JUST NOW",
            status: "Pending"
          });
        }

        saveState();
        renderHeaderStats();
        e.target.reset();
        closeModal("detailModal");
        if (window.UserDashboard && window.UserDashboard.isOpen()) {
          window.UserDashboard.refresh();
        }
        showToast(offerVal ? `Offer & query sent to ${item.seller || "seller"}!` : `Query sent to ${item.seller || "seller"}!`);
      });
    });

    Auth.subscribe(() => {
      getActiveSavedIds();
      renderCards();
      if (currentDetailId !== null && Auth.isAuthenticated()) {
        const authedUser = Auth.getUser();
        if (authedUser) {
          const companyInput = document.getElementById("inqCompany");
          const phoneInput = document.getElementById("inqPhone");
          if (companyInput && !companyInput.value) companyInput.value = authedUser.fullName || "";
          if (phoneInput && !phoneInput.value) phoneInput.value = authedUser.mobile || authedUser.email || "";
        }
      }
      if (window.UserDashboard && window.UserDashboard.isOpen()) {
        if (!Auth.isAuthenticated()) {
          window.UserDashboard.close();
        } else {
          window.UserDashboard.refresh();
        }
      }
    });
  }

  // Route / hash safety: redirect any accidental admin hash cleanly to home feed
  function sanitizeAdminRoute() {
    if (/admin/i.test(window.location.hash)) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  // Cross-tab storage bridge: reflect approvals, rejections, edits, and deletions live
  window.addEventListener("storage", e => {
    if (e.key === STORAGE_KEY) {
      state = loadState();
      renderCards();
      if (document.getElementById("accountModal").classList.contains("open")) {
        renderAccountModal();
      }
      if (window.UserDashboard && window.UserDashboard.isOpen()) {
        window.UserDashboard.refresh();
      }
    }
  });

  // Expose shared helpers for UserDashboard module
  window.BelagaviMarketplace = {
    getState: () => state,
    saveState,
    reloadState: () => {
      state = loadState();
      return state;
    },
    renderCards,
    openDetailModal,
    toggleSave,
    getActiveSavedIds,
    getItemImages,
    buildProductImgHtml,
    bindImageLifecycle,
    isPublicApproved,
    showToast,
    escapeHtml,
    createFallbackDataUri,
    compressImageFile: (file, previewUrl) => {
      return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 960;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            try {
              resolve(canvas.toDataURL("image/jpeg", 0.82));
              return;
            } catch {
              // Fallback to FileReader
            }
          }
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        };
        img.onerror = () => resolve(null);
        img.src = previewUrl;
      });
    }
  };

  // Ensure initial state is persisted for cross-tab synchronization
  if (!localStorage.getItem(STORAGE_KEY)) {
    saveState();
  }

  window.addEventListener("hashchange", sanitizeAdminRoute);
  sanitizeAdminRoute();
  bindEvents();
  renderCards();
})();
