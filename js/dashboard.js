(() => {
  const MAX_IMAGES = 4;

  let activeView = "listings";
  let selectedThreadId = null;
  let editingListingId = null;
  let dashPhotos = [];

  function getDeps() {
    return {
      Auth: window.AuthStore,
      Market: window.BelagaviMarketplace
    };
  }

  function clearDashPhotos() {
    dashPhotos.forEach(p => {
      if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
    });
    dashPhotos = [];
  }

  function updateTrayAndBadges() {
    const { Auth, Market } = getDeps();
    if (!Auth || !Market) return;

    const user = Auth.getUser();
    const state = Market.getState();

    const avatarEl = document.getElementById("dashTrayAvatar");
    const nameEl = document.getElementById("dashTrayName");
    const cityEl = document.getElementById("dashTrayCity");
    if (user) {
      avatarEl.textContent = user.initials || "U";
      nameEl.textContent = user.fullName || "Member";
      cityEl.textContent = user.city || "Belagavi";
    }

    const unreadCount = (state.queries || []).filter(q => q.unread).length;
    const badgeEl = document.getElementById("dashUnreadBadge");
    if (badgeEl) {
      badgeEl.textContent = unreadCount;
      badgeEl.hidden = unreadCount === 0;
    }

    document.querySelectorAll(".win-task-btn[data-dash-view]").forEach(btn => {
      const view = btn.getAttribute("data-dash-view");
      const isActive = view === activeView;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });
  }

  /* ---------------- 1. ADD MATERIAL VIEW ---------------- */
  function renderAddMaterialView(user) {
    return `
      <div class="win-dash-header">
        <div>
          <h1>Add Industrial Material</h1>
          <p>Submit surplus industrial materials or wood products for marketplace inspection</p>
        </div>
      </div>

      <div class="win-dash-card" style="max-width:740px;">
        <form id="dashAddForm" class="modal-form">
          <div class="form-row">
            <div class="form-group">
              <label for="dashCat">Category *</label>
              <select id="dashCat" required>
                <option value="Foundry & Metal">Foundry &amp; Metal</option>
                <option value="Foundry Sand">Foundry Sand</option>
                <option value="Wood Waste">Wood Waste (Wood Products)</option>
                <option value="Plastic & Packaging">Plastic &amp; Packaging</option>
                <option value="Agro Waste">Agro Waste</option>
                <option value="Other Byproducts">Other Byproducts</option>
              </select>
            </div>
            <div class="form-group">
              <label for="dashLoc">Industrial Area *</label>
              <select id="dashLoc" required>
                <option value="Udyambag">Udyambag</option>
                <option value="Machhe">Machhe</option>
                <option value="Kakati">Kakati</option>
                <option value="Honaga">Honaga</option>
                <option value="Auto Nagar">Auto Nagar</option>
                <option value="Other Belagavi">Other Belagavi</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label for="dashTitle">Material / Product Title *</label>
            <input type="text" id="dashTitle" required maxlength="80" placeholder="e.g., Seasoned Teak Wood Offcuts / Heavy Steel Scrap" />
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="dashPriceType">Pricing Mode</label>
              <select id="dashPriceType">
                <option value="fixed">Fixed Price (₹)</option>
                <option value="contact">Contact Seller / Negotiable</option>
              </select>
            </div>
            <div class="form-group" id="dashPriceAmountGroup">
              <label for="dashPriceAmount">Price (₹) *</label>
              <input type="number" id="dashPriceAmount" min="0" step="10" placeholder="e.g., 18000" />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group" id="dashPriceUnitGroup">
              <label for="dashPriceUnit">Per Unit</label>
              <select id="dashPriceUnit">
                <option value="tonne">/ tonne</option>
                <option value="kg">/ kg</option>
                <option value="piece">/ piece</option>
                <option value="lot">/ lot</option>
              </select>
            </div>
            <div class="form-group">
              <label for="dashMeta">Quantity &amp; Condition / Grade *</label>
              <input type="text" id="dashMeta" required placeholder="e.g., 4 TONNES • DRY & SORTED" />
            </div>
          </div>

          <div class="form-group">
            <label for="dashSeller">Business / Unit Name *</label>
            <input type="text" id="dashSeller" required value="${window.BelagaviMarketplace.escapeHtml(user.fullName || "")}" />
          </div>

          <div class="form-group">
            <label for="dashDesc">Description &amp; Pickup Notes</label>
            <textarea id="dashDesc" rows="3" placeholder="Grade details, moisture/contamination notes, pickup timings..."></textarea>
          </div>

          <div class="form-group">
            <div class="upload-label-row">
              <label for="dashImagesInput">Product Photos (Up to 4)</label>
              <span class="upload-count" id="dashUploadCount">0 / 4 selected</span>
            </div>
            <div class="upload-dropzone" id="dashDropzone" tabindex="0" role="button" aria-label="Upload material photos">
              <input type="file" id="dashImagesInput" accept="image/*" multiple hidden />
              <p><strong>Drag &amp; drop photos</strong> or click to browse</p>
              <span>PNG, JPG, WebP • Max 4 images</span>
            </div>
            <div id="dashPreviewGrid" class="upload-preview-grid" hidden></div>
          </div>

          <p class="form-note">
            New submissions enter <strong>Under Inspection</strong> status and automatically sync to the public feed once approved.
          </p>

          <button type="submit" class="submit-btn">Submit Listing for Inspection</button>
        </form>
      </div>
    `;
  }

  function bindAddMaterialEvents(container) {
    const { Auth, Market } = getDeps();
    const { escapeHtml, showToast, compressImageFile, createFallbackDataUri } = Market;

    const priceType = document.getElementById("dashPriceType");
    priceType.addEventListener("change", () => {
      const fixed = priceType.value === "fixed";
      document.getElementById("dashPriceAmountGroup").hidden = !fixed;
      document.getElementById("dashPriceUnitGroup").hidden = !fixed;
    });

    function renderPreviews() {
      const grid = document.getElementById("dashPreviewGrid");
      const count = document.getElementById("dashUploadCount");
      count.textContent = `${dashPhotos.length} / ${MAX_IMAGES} selected`;
      if (dashPhotos.length === 0) {
        grid.hidden = true;
        grid.innerHTML = "";
        return;
      }
      grid.hidden = false;
      grid.innerHTML = dashPhotos
        .map((p, idx) => `
          <div class="upload-preview-tile">
            <img src="${escapeHtml(p.previewUrl)}" alt="Preview ${idx + 1}" />
            <button type="button" class="upload-remove-btn" data-dash-rm-img="${idx}" aria-label="Remove">&times;</button>
          </div>
        `)
        .join("");
      grid.querySelectorAll("[data-dash-rm-img]").forEach(btn => {
        btn.addEventListener("click", () => {
          const i = Number(btn.getAttribute("data-dash-rm-img"));
          const [removed] = dashPhotos.splice(i, 1);
          if (removed && removed.previewUrl) URL.revokeObjectURL(removed.previewUrl);
          renderPreviews();
        });
      });
    }

    function acceptFiles(fileList) {
      const valid = Array.from(fileList || []).filter(f => f.type && f.type.startsWith("image/"));
      if (valid.length === 0) {
        showToast("Please select valid image files.", "warning");
        return;
      }
      const slots = MAX_IMAGES - dashPhotos.length;
      if (slots <= 0) {
        showToast(`Maximum ${MAX_IMAGES} images allowed.`, "warning");
        return;
      }
      valid.slice(0, slots).forEach(file => {
        const previewUrl = URL.createObjectURL(file);
        const entry = { previewUrl, dataUrl: null, readyPromise: null };
        entry.readyPromise = compressImageFile(file, previewUrl).then(res => {
          entry.dataUrl = res;
          return res;
        });
        dashPhotos.push(entry);
      });
      renderPreviews();
    }

    const dz = document.getElementById("dashDropzone");
    const fi = document.getElementById("dashImagesInput");
    dz.addEventListener("click", () => fi.click());
    dz.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fi.click();
      }
    });
    dz.addEventListener("dragover", e => {
      e.preventDefault();
      dz.classList.add("is-dragover");
    });
    dz.addEventListener("dragleave", () => dz.classList.remove("is-dragover"));
    dz.addEventListener("drop", e => {
      e.preventDefault();
      dz.classList.remove("is-dragover");
      acceptFiles(e.dataTransfer ? e.dataTransfer.files : []);
    });
    fi.addEventListener("change", e => {
      acceptFiles(e.target.files);
      fi.value = "";
    });
    renderPreviews();

    document.getElementById("dashAddForm").addEventListener("submit", async e => {
      e.preventDefault();
      const mode = priceType.value;
      const amt = Number(document.getElementById("dashPriceAmount").value);
      const unit = document.getElementById("dashPriceUnit").value;
      if (mode === "fixed" && (!amt || amt <= 0)) {
        showToast("Enter a valid price or switch to Contact Seller.", "warning");
        return;
      }

      await Promise.all(dashPhotos.map(p => p.readyPromise).filter(Boolean));
      const user = Auth.getUser();
      const title = document.getElementById("dashTitle").value.trim();
      const category = document.getElementById("dashCat").value;
      const imgs = dashPhotos.map(p => p.dataUrl).filter(Boolean);

      const newItem = {
        id: Date.now(),
        ownerId: user ? user.id : null,
        userId: user ? user.id : null,
        title,
        price: mode === "fixed" ? `₹ ${amt.toLocaleString("en-IN")} ${unit}` : "Contact Seller",
        numericPrice: mode === "fixed" ? amt : null,
        meta: document.getElementById("dashMeta").value.trim().toUpperCase(),
        category,
        location: document.getElementById("dashLoc").value,
        date: "UNDER INSPECTION",
        createdAt: Math.floor(Date.now() / 1000),
        featured: false,
        status: "under_inspection",
        seller: document.getElementById("dashSeller").value.trim(),
        description: document.getElementById("dashDesc").value.trim(),
        images: imgs.length > 0 ? imgs : [createFallbackDataUri(category, title)]
      };

      const state = Market.getState();
      state.listings.unshift(newItem);
      Market.saveState();
      Market.renderCards();

      clearDashPhotos();
      activeView = "listings";
      renderDashboard();
      showToast(`"${newItem.title}" submitted — status: Under Inspection.`);
    });
  }

  /* ---------------- 2. MY LISTINGS / INVENTORY VIEW ---------------- */
  function renderMyListingsView(user) {
    const { Market } = getDeps();
    const { escapeHtml, getItemImages, buildProductImgHtml } = Market;
    const state = Market.getState();
    const mine = state.listings.filter(i => i.ownerId === user.id || i.userId === user.id);

    const editBoxHtml = editingListingId !== null
      ? (() => {
          const target = mine.find(i => i.id === editingListingId);
          if (!target) return "";
          return `
            <div class="win-dash-card" style="border-color:#3A77FF;">
              <h3 style="margin-bottom:12px;">Edit Listing: ${escapeHtml(target.title)}</h3>
              <form id="dashEditListingForm" class="modal-form">
                <div class="form-row">
                  <div class="form-group">
                    <label for="dashEditTitle">Title</label>
                    <input type="text" id="dashEditTitle" required value="${escapeHtml(target.title)}" />
                  </div>
                  <div class="form-group">
                    <label for="dashEditPrice">Display Price</label>
                    <input type="text" id="dashEditPrice" required value="${escapeHtml(target.price)}" />
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label for="dashEditMeta">Quantity &amp; Grade</label>
                    <input type="text" id="dashEditMeta" required value="${escapeHtml(target.meta)}" />
                  </div>
                  <div class="form-group">
                    <label for="dashEditDesc">Description</label>
                    <input type="text" id="dashEditDesc" value="${escapeHtml(target.description || "")}" />
                  </div>
                </div>
                <div style="display:flex;gap:10px;justify-content:flex-end;">
                  <button type="button" class="reset-filters-btn" id="dashCancelEditBtn">Cancel</button>
                  <button type="submit" class="btn-primary">Save Changes</button>
                </div>
              </form>
            </div>
          `;
        })()
      : "";

    const rowsHtml = mine.length
      ? `<div class="dash-inventory-list">
          ${mine.map(item => {
            const thumb = getItemImages(item)[0];
            const st = item.status || "approved";
            const stLabel = st === "under_inspection"
              ? "Under Inspection"
              : (st === "rejected" ? "Rejected" : "Approved / Live");
            const rejNote = st === "rejected" && item.rejectionReason
              ? `<div class="dashboard-item-meta" style="color:var(--danger);">Reason: ${escapeHtml(item.rejectionReason)}</div>`
              : "";
            return `
              <div class="dash-inventory-row">
                <div class="dashboard-item-main">
                  <div class="dashboard-item-thumb img-skeleton is-loading">
                    ${buildProductImgHtml(thumb, item.title, item.category, item.title, true)}
                  </div>
                  <div>
                    <strong>${escapeHtml(item.title)}</strong>
                    <span class="listing-status-badge listing-status-badge--${escapeHtml(st)}">${escapeHtml(stLabel)}</span>
                    <div class="dashboard-item-meta">${escapeHtml(item.price)} &bull; ${escapeHtml(item.category)} &bull; ${escapeHtml(item.location)}</div>
                    ${rejNote}
                  </div>
                </div>
                <div style="display:flex;gap:8px;">
                  <button type="button" class="reset-filters-btn" data-edit-my="${item.id}">Edit</button>
                  <button type="button" class="btn-danger-outline" data-del-my="${item.id}">Delete</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>`
      : `<div class="win-dash-card" style="text-align:center;padding:38px 20px;">
          <h3 style="margin-bottom:6px;">No Materials Listed Yet</h3>
          <p style="color:var(--text-secondary);font-size:14px;margin-bottom:16px;">Post industrial byproducts or wood materials to reach Belagavi buyers.</p>
          <button type="button" class="btn-primary" id="dashEmptyAddBtn">+ Add Material</button>
        </div>`;

    return `
      <div class="win-dash-header">
        <div>
          <h1>My Listings &amp; Inventory (${mine.length})</h1>
          <p>Track inspection status, update pricing, or manage your posted materials</p>
        </div>
        <button type="button" class="btn-primary" id="dashQuickAddBtn">+ Add Material</button>
      </div>
      ${editBoxHtml}
      ${rowsHtml}
    `;
  }

  function bindMyListingsEvents(container) {
    const { Market } = getDeps();
    const state = Market.getState();

    const quickAdd = document.getElementById("dashQuickAddBtn");
    if (quickAdd) quickAdd.addEventListener("click", () => switchView("add"));
    const emptyAdd = document.getElementById("dashEmptyAddBtn");
    if (emptyAdd) emptyAdd.addEventListener("click", () => switchView("add"));

    container.querySelectorAll("[data-edit-my]").forEach(btn => {
      btn.addEventListener("click", () => {
        editingListingId = Number(btn.getAttribute("data-edit-my"));
        renderDashboard();
      });
    });

    const cancelEdit = document.getElementById("dashCancelEditBtn");
    if (cancelEdit) {
      cancelEdit.addEventListener("click", () => {
        editingListingId = null;
        renderDashboard();
      });
    }

    const editForm = document.getElementById("dashEditListingForm");
    if (editForm) {
      editForm.addEventListener("submit", e => {
        e.preventDefault();
        const target = state.listings.find(i => i.id === editingListingId);
        if (target) {
          target.title = document.getElementById("dashEditTitle").value.trim() || target.title;
          target.price = document.getElementById("dashEditPrice").value.trim() || target.price;
          target.meta = document.getElementById("dashEditMeta").value.trim().toUpperCase() || target.meta;
          target.description = document.getElementById("dashEditDesc").value.trim();
          Market.saveState();
          Market.renderCards();
          Market.showToast("Listing updated.");
        }
        editingListingId = null;
        renderDashboard();
      });
    }

    container.querySelectorAll("[data-del-my]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-del-my"));
        state.listings = state.listings.filter(i => i.id !== id);
        state.savedIds = state.savedIds.filter(sid => sid !== id);
        Market.saveState();
        Market.renderCards();
        renderDashboard();
        Market.showToast("Listing deleted.", "warning");
      });
    });
  }

  /* ---------------- 3. QUERIES & MESSAGES INBOX VIEW ---------------- */
  function renderMessagesView(user) {
    const { Market } = getDeps();
    const { escapeHtml } = Market;
    const state = Market.getState();
    const threads = state.queries || [];

    if (threads.length > 0 && !threads.some(t => t.id === selectedThreadId)) {
      selectedThreadId = threads[0].id;
    }

    const activeThread = threads.find(t => t.id === selectedThreadId) || null;

    if (threads.length === 0) {
      return `
        <div class="win-dash-header">
          <div>
            <h1>Queries &amp; Messages</h1>
            <p>Direct buyer and seller conversations about material batches</p>
          </div>
        </div>
        <div class="win-dash-card" style="text-align:center;padding:42px 20px;">
          <h3 style="margin-bottom:6px;">Inbox Empty</h3>
          <p style="color:var(--text-secondary);font-size:14px;">Open any material listing on the marketplace and send a query to start a conversation.</p>
        </div>
      `;
    }

    const threadListHtml = threads.map(t => {
      const lastMsg = t.messages && t.messages.length ? t.messages[t.messages.length - 1].text : "";
      return `
        <button type="button" class="inbox-thread-btn ${t.id === selectedThreadId ? "active" : ""}" data-thread-id="${t.id}">
          ${t.unread ? '<span class="inbox-unread-dot" aria-label="Unread"></span>' : ""}
          <div style="min-width:0;flex:1;">
            <div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(t.listingTitle)}</div>
            <div class="dashboard-item-meta" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(t.counterparty)} &bull; ${escapeHtml(lastMsg)}</div>
          </div>
        </button>
      `;
    }).join("");

    const messagesHtml = activeThread
      ? (activeThread.messages || []).map(m => `
          <div class="chat-bubble ${m.senderRole === "me" ? "mine" : ""}">
            <div>${escapeHtml(m.text)}</div>
            <div class="chat-bubble-meta">${escapeHtml(m.senderName)} &bull; ${escapeHtml(m.timestamp || "")}</div>
          </div>
        `).join("")
      : "";

    return `
      <div class="win-dash-header">
        <div>
          <h1>Queries &amp; Messages</h1>
          <p>Respond to inquiries and coordinate material pickup in real time</p>
        </div>
      </div>

      <div class="inbox-layout">
        <div class="inbox-threads-pane">
          <div class="inbox-pane-title">Conversations (${threads.length})</div>
          <div class="inbox-thread-list">${threadListHtml}</div>
        </div>

        <div class="inbox-chat-pane">
          ${activeThread ? `
            <div class="inbox-chat-header">
              <div>
                <strong>${escapeHtml(activeThread.listingTitle)}</strong>
                <div class="dashboard-item-meta">${escapeHtml(activeThread.counterparty)} &bull; ${escapeHtml(activeThread.location || "Belagavi")}</div>
              </div>
              <button type="button" class="reset-filters-btn" id="dashMarkReadBtn">${activeThread.unread ? "Mark Read" : "Read"}</button>
            </div>
            <div class="inbox-messages-list" id="dashMessagesList">${messagesHtml}</div>
            <form class="inbox-reply-form" id="dashReplyForm">
              <input type="text" id="dashReplyInput" required placeholder="Type a reply as ${escapeHtml(user.fullName || "Seller")}..." />
              <button type="submit" class="btn-primary">Send</button>
            </form>
          ` : `<div style="padding:30px;color:var(--text-secondary);">Select a conversation to view messages.</div>`}
        </div>
      </div>
    `;
  }

  function bindMessagesEvents(container) {
    const { Auth, Market } = getDeps();
    const state = Market.getState();

    container.querySelectorAll("[data-thread-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        selectedThreadId = Number(btn.getAttribute("data-thread-id"));
        const thread = (state.queries || []).find(t => t.id === selectedThreadId);
        if (thread && thread.unread) {
          thread.unread = false;
          Market.saveState();
        }
        renderDashboard();
      });
    });

    const markBtn = document.getElementById("dashMarkReadBtn");
    if (markBtn) {
      markBtn.addEventListener("click", () => {
        const thread = (state.queries || []).find(t => t.id === selectedThreadId);
        if (thread) {
          thread.unread = false;
          Market.saveState();
          renderDashboard();
        }
      });
    }

    const replyForm = document.getElementById("dashReplyForm");
    if (replyForm) {
      replyForm.addEventListener("submit", e => {
        e.preventDefault();
        const input = document.getElementById("dashReplyInput");
        const text = input.value.trim();
        if (!text) return;
        const thread = (state.queries || []).find(t => t.id === selectedThreadId);
        if (!thread) return;
        const user = Auth.getUser();
        thread.unread = false;
        thread.messages.push({
          id: Date.now(),
          senderRole: "me",
          senderName: user ? user.fullName : "You",
          text,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        });
        Market.saveState();
        renderDashboard();
      });
    }

    const listEl = document.getElementById("dashMessagesList");
    if (listEl) listEl.scrollTop = listEl.scrollHeight;
  }

  /* ---------------- 4. SAVED / WISHLIST VIEW ---------------- */
  function renderSavedView() {
    const { Market } = getDeps();
    const { escapeHtml, getActiveSavedIds, isPublicApproved, getItemImages, buildProductImgHtml } = Market;
    const state = Market.getState();
    const savedIds = getActiveSavedIds();
    const savedItems = state.listings.filter(i => isPublicApproved(i) && savedIds.includes(i.id));

    const gridHtml = savedItems.length
      ? `<div class="dash-wishlist-grid">
          ${savedItems.map(item => {
            const thumb = getItemImages(item)[0];
            return `
              <article class="ad-card">
                <div class="card-thumb img-skeleton is-loading">
                  <span class="badge-cat-tag">${escapeHtml(item.category)}</span>
                  ${buildProductImgHtml(thumb, item.title, item.category, item.title, true)}
                </div>
                <div class="card-body">
                  <div>
                    <div class="card-price">${escapeHtml(item.price)}</div>
                    <div class="card-title">${escapeHtml(item.title)}</div>
                    <div class="dashboard-item-meta" style="margin-bottom:12px;">${escapeHtml(item.location)}</div>
                  </div>
                  <div style="display:flex;gap:8px;">
                    <button type="button" class="reset-filters-btn" style="flex:1;" data-saved-view="${item.id}">View Product</button>
                    <button type="button" class="btn-danger-outline" data-saved-rm="${item.id}">Remove</button>
                  </div>
                </div>
              </article>
            `;
          }).join("")}
        </div>`
      : `<div class="win-dash-card" style="text-align:center;padding:38px 20px;">
          <h3 style="margin-bottom:6px;">No Saved Materials Yet</h3>
          <p style="color:var(--text-secondary);font-size:14px;">Click the heart icon on any marketplace listing to bookmark it here.</p>
        </div>`;

    return `
      <div class="win-dash-header">
        <div>
          <h1>Saved / Wishlist (${savedItems.length})</h1>
          <p>Materials bookmarked to your BelagaviLoop account</p>
        </div>
      </div>
      ${gridHtml}
    `;
  }

  function bindSavedEvents(container) {
    const { Market } = getDeps();
    container.querySelectorAll("[data-saved-view]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-saved-view"));
        Market.openDetailModal(id);
      });
    });
    container.querySelectorAll("[data-saved-rm]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-saved-rm"));
        Market.toggleSave(id);
        renderDashboard();
      });
    });
  }

  /* ---------------- 5. ORDER / OFFER HISTORY VIEW ---------------- */
  function renderOffersView() {
    const { Market } = getDeps();
    const { escapeHtml, getItemImages, buildProductImgHtml } = Market;
    const state = Market.getState();
    const offers = state.offers || [];

    const rowsHtml = offers.map(offer => {
      const listing = state.listings.find(i => i.id === offer.listingId);
      const thumb = listing
        ? getItemImages(listing)[0]
        : Market.createFallbackDataUri(offer.listingCategory || "Other Byproducts", offer.listingTitle);
      const stLower = String(offer.status || "Pending").toLowerCase();
      const canRespond = offer.direction === "incoming" && stLower === "pending";
      const canComplete = offer.direction === "incoming" && stLower === "accepted";

      return `
        <tr>
          <td>
            <div class="dashboard-item-main">
              <div class="dashboard-item-thumb img-skeleton is-loading">
                ${buildProductImgHtml(thumb, offer.listingTitle, offer.listingCategory || "Other Byproducts", offer.listingTitle, true)}
              </div>
              <div>
                <strong>${escapeHtml(offer.listingTitle)}</strong>
                <div class="dashboard-item-meta">${escapeHtml(offer.direction === "incoming" ? "Incoming Offer" : "Outgoing Offer")}</div>
              </div>
            </div>
          </td>
          <td><strong>${escapeHtml(offer.offeredPrice)}</strong></td>
          <td>${escapeHtml(offer.counterparty)}</td>
          <td>${escapeHtml(offer.date)}</td>
          <td><span class="offer-status-pill offer-status-pill--${escapeHtml(stLower)}">${escapeHtml(offer.status)}</span></td>
          <td>
            ${canRespond ? `
              <div style="display:flex;gap:6px;">
                <button type="button" class="reset-filters-btn" data-offer-act="Accepted" data-offer-id="${offer.id}">Accept</button>
                <button type="button" class="btn-danger-outline" data-offer-act="Declined" data-offer-id="${offer.id}">Decline</button>
              </div>
            ` : (canComplete ? `
              <button type="button" class="reset-filters-btn" data-offer-act="Completed" data-offer-id="${offer.id}">Mark Completed</button>
            ` : `<span class="dashboard-item-meta">—</span>`)}
          </td>
        </tr>
      `;
    }).join("");

    return `
      <div class="win-dash-header">
        <div>
          <h1>Order &amp; Offer History (${offers.length})</h1>
          <p>Review incoming buyer price offers and track your outgoing quote requests</p>
        </div>
      </div>

      ${offers.length ? `
        <div class="dash-table-wrap">
          <table class="dash-table">
            <thead>
              <tr>
                <th>Material</th>
                <th>Offered Price</th>
                <th>Counterparty</th>
                <th>Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      ` : `<div class="win-dash-card" style="text-align:center;padding:38px 20px;">
          <h3>No Offers Yet</h3>
          <p style="color:var(--text-secondary);font-size:14px;">Submit an offer price from any material detail modal to track it here.</p>
        </div>`}
    `;
  }

  function bindOffersEvents(container) {
    const { Market } = getDeps();
    const state = Market.getState();

    container.querySelectorAll("[data-offer-act]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-offer-id"));
        const nextStatus = btn.getAttribute("data-offer-act");
        const target = (state.offers || []).find(o => o.id === id);
        if (!target) return;
        target.status = nextStatus;
        Market.saveState();
        renderDashboard();
        Market.showToast(`Offer marked as ${nextStatus}.`);
      });
    });
  }

  /* ---------------- 6. PROFILE & SETTINGS VIEW ---------------- */
  function renderProfileView(user) {
    const { Market } = getDeps();
    const { escapeHtml } = Market;
    const methodLabel = user.authProvider === "google" ? "Google Account" : "Mobile OTP Verified";

    return `
      <div class="win-dash-header">
        <div>
          <h1>Profile &amp; Account Settings</h1>
          <p>Manage your BelagaviLoop contact identity synced with your saved account</p>
        </div>
      </div>

      <div class="win-dash-card" style="max-width:640px;">
        <div class="account-summary" style="margin-bottom:18px;">
          <strong>${escapeHtml(user.fullName || "")}</strong>
          <div class="seller-sub">Verification: ${escapeHtml(methodLabel)}</div>
        </div>

        <form id="dashProfileForm" class="modal-form" autocomplete="off">
          <div class="form-row">
            <div class="form-group">
              <label for="dashProfName">Full Name / Contact *</label>
              <input type="text" id="dashProfName" required minlength="2" value="${escapeHtml(user.fullName || "")}" />
            </div>
            <div class="form-group">
              <label for="dashProfCity">City / Industrial Area *</label>
              <input type="text" id="dashProfCity" required minlength="2" value="${escapeHtml(user.city || "")}" />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="dashProfEmail">Email Address</label>
              <input type="email" id="dashProfEmail" value="${escapeHtml(user.email || "")}" placeholder="Enter your email address" />
            </div>
            <div class="form-group">
              <label for="dashProfMobile">Mobile Number *</label>
              <input type="tel" id="dashProfMobile" required value="${escapeHtml(user.mobile || "")}" />
            </div>
          </div>

          <button type="submit" class="submit-btn">Save Profile Settings</button>
        </form>
      </div>
    `;
  }

  function bindProfileEvents() {
    const { Auth, Market } = getDeps();
    const form = document.getElementById("dashProfileForm");
    if (!form) return;

    form.addEventListener("submit", e => {
      e.preventDefault();
      const fullName = document.getElementById("dashProfName").value.trim();
      const city = document.getElementById("dashProfCity").value.trim();
      const email = document.getElementById("dashProfEmail").value.trim();
      const mobile = document.getElementById("dashProfMobile").value.trim();

      if (fullName.length < 2 || city.length < 2) {
        Market.showToast("Full name and city must be at least 2 characters.", "warning");
        return;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        Market.showToast("Please enter a valid email address.", "warning");
        return;
      }
      if (mobile.replace(/\D/g, "").length < 10) {
        Market.showToast("Please enter a valid 10-digit mobile number.", "warning");
        return;
      }

      Auth.updateProfile({ fullName, city, email, mobile });
      renderDashboard();
      Market.showToast("Profile updated across your session & saved account.");
    });
  }

  /* ---------------- DASHBOARD CONTROLLER ---------------- */
  function renderDashboard() {
    const shell = document.getElementById("userDashboard");
    const main = document.getElementById("dashMainContent");
    const { Auth, Market } = getDeps();
    if (!shell || !main || !Auth || !Market) return;

    const user = Auth.getUser();
    if (!Auth.isAuthenticated() || !user) {
      close();
      return;
    }

    updateTrayAndBadges();

    if (activeView === "add") {
      main.innerHTML = renderAddMaterialView(user);
      bindAddMaterialEvents(main);
    } else if (activeView === "messages") {
      main.innerHTML = renderMessagesView(user);
      bindMessagesEvents(main);
    } else if (activeView === "saved") {
      main.innerHTML = renderSavedView();
      bindSavedEvents(main);
    } else if (activeView === "offers") {
      main.innerHTML = renderOffersView();
      bindOffersEvents(main);
    } else if (activeView === "profile") {
      main.innerHTML = renderProfileView(user);
      bindProfileEvents();
    } else {
      activeView = "listings";
      main.innerHTML = renderMyListingsView(user);
      bindMyListingsEvents(main);
    }

    Market.bindImageLifecycle(main);
  }

  function switchView(view) {
    activeView = view;
    editingListingId = null;
    renderDashboard();
  }

  function open(initialView = "listings") {
    const { Auth } = getDeps();
    if (!Auth || !Auth.isAuthenticated()) return;
    activeView = initialView || "listings";
    editingListingId = null;
    const shell = document.getElementById("userDashboard");
    shell.hidden = false;
    document.body.style.overflow = "hidden";
    renderDashboard();
  }

  function close() {
    const shell = document.getElementById("userDashboard");
    if (!shell) return;
    shell.hidden = true;
    document.body.style.overflow = "";
    clearDashPhotos();
  }

  function isOpen() {
    const shell = document.getElementById("userDashboard");
    return Boolean(shell && !shell.hidden);
  }

  function bindTaskbarEvents() {
    const startBtn = document.getElementById("dashStartBtn");
    const taskbar = document.getElementById("winTaskbar");
    if (startBtn && taskbar) {
      startBtn.addEventListener("click", () => {
        const expanded = taskbar.classList.toggle("is-expanded");
        startBtn.setAttribute("aria-expanded", String(expanded));
      });
    }

    document.querySelectorAll(".win-task-btn[data-dash-view]").forEach(btn => {
      btn.addEventListener("click", () => {
        switchView(btn.getAttribute("data-dash-view"));
      });
    });

    const backBtn = document.getElementById("dashBackToMarketBtn");
    if (backBtn) {
      backBtn.addEventListener("click", () => close());
    }

    const logoutBtn = document.getElementById("dashLogoutBtn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        const { Auth, Market } = getDeps();
        close();
        Auth.logout();
        Market.renderCards();
        Market.showToast("Signed out.", "warning");
      });
    }
  }

  bindTaskbarEvents();
  window.addEventListener("beforeunload", clearDashPhotos);

  window.UserDashboard = {
    open,
    close,
    isOpen,
    refresh: renderDashboard,
    switchView
  };
})();
