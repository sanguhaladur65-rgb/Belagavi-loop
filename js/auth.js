(() => {
  const AUTH_STORAGE_KEY = "belagaviloop_auth_v1";
  const USERS_STORAGE_KEY = "belagaviloop_users_v1";
  const SESSION_PROMPT_KEY = "initial_prompt_shown";
  const DEMO_OTP_CODE = "123456";
  const OTP_RESEND_SECONDS = 30;

  const FLAG_BY_CODE = {
    "+91": "🇮🇳",
    "+1": "🇺🇸",
    "+44": "🇬🇧",
    "+971": "🇦🇪",
    "+65": "🇸🇬"
  };

  function getInitials(name) {
    const parts = String(name || "U").trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0] || "U").slice(0, 2).toUpperCase();
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function loadPersistedAuth() {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) {
        return { authStatus: "guest", user: null };
      }
      const parsed = JSON.parse(raw);
      const validStatuses = ["guest", "authenticated_incomplete", "authenticated_complete"];
      const authStatus = validStatuses.includes(parsed.authStatus) ? parsed.authStatus : "guest";
      if (authStatus === "guest" || !parsed.user) {
        return { authStatus: "guest", user: null };
      }
      const user = { ...parsed.user };
      delete user.isAdmin;
      delete user.role;
      // Never retain unverified mock email defaults during incomplete onboarding
      if (authStatus === "authenticated_incomplete" && !user.isVerifiedGoogleEmail && user.email === "aarav.desai@belagaviworks.in") {
        user.email = "";
        user.fullName = "";
      }
      return { authStatus, user };
    } catch {
      return { authStatus: "guest", user: null };
    }
  }

  function persistAuth(state) {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadRegisteredUsers() {
    try {
      const raw = localStorage.getItem(USERS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function syncUserToRegistry(user) {
    if (!user) return user;
    const users = loadRegisteredUsers();
    const idx = users.findIndex(u =>
      u.id === user.id ||
      (user.email && u.email && u.email.toLowerCase() === user.email.toLowerCase()) ||
      (user.mobile && u.mobile && u.mobile === user.mobile)
    );
    const existing = idx >= 0 ? users[idx] : null;
    const record = {
      id: existing ? existing.id : user.id,
      fullName: user.fullName,
      email: user.email || "",
      mobile: user.mobile || "",
      city: user.city || "",
      authProvider: user.authProvider || "mobile",
      initials: user.initials || getInitials(user.fullName),
      joinedAt: existing && existing.joinedAt ? existing.joinedAt : (user.joinedAt || new Date().toISOString()),
      blocked: existing ? Boolean(existing.blocked) : Boolean(user.blocked)
    };
    if (idx >= 0) {
      users[idx] = record;
    } else {
      users.unshift(record);
    }
    try {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    } catch {
      // Ignore storage quota errors
    }
    return { ...user, id: record.id, joinedAt: record.joinedAt, blocked: record.blocked };
  }

  function isUserBlockedInRegistry(user) {
    if (!user) return false;
    if (user.blocked) return true;
    const users = loadRegisteredUsers();
    const match = users.find(u =>
      u.id === user.id ||
      (user.email && u.email && u.email.toLowerCase() === user.email.toLowerCase()) ||
      (user.mobile && u.mobile && u.mobile === user.mobile)
    );
    return Boolean(match && match.blocked);
  }

  function normalizePhoneDigits(phone) {
    return String(phone || "").replace(/\D/g, "");
  }

  function findRegisteredUserByMobile(countryCode, digits) {
    const targetFull = `${countryCode} ${digits}`.trim();
    const targetDigits = normalizePhoneDigits(targetFull);
    const shortDigits = normalizePhoneDigits(digits);
    const users = loadRegisteredUsers();
    return users.find(u => {
      if (!u.mobile) return false;
      const storedFull = u.mobile.trim();
      const storedDigits = normalizePhoneDigits(storedFull);
      return storedFull === targetFull || storedDigits === targetDigits || (shortDigits.length === 10 && storedDigits.endsWith(shortDigits));
    }) || null;
  }

  function findRegisteredUserByEmail(email) {
    const clean = String(email || "").trim().toLowerCase();
    if (!clean) return null;
    const users = loadRegisteredUsers();
    return users.find(u => u.email && u.email.trim().toLowerCase() === clean) || null;
  }

  function maskIdentifier(user) {
    if (user.authProvider === "google" && user.email) {
      const [local, domain] = user.email.split("@");
      if (!domain) return user.email;
      const head = local.slice(0, 2);
      return `${head}***@${domain}`;
    }
    const digits = normalizePhoneDigits(user.mobile);
    if (digits.length >= 4) {
      return `••••••${digits.slice(-4)}`;
    }
    return user.mobile || "Saved account";
  }

  function markInitialPromptShown() {
    try {
      sessionStorage.setItem(SESSION_PROMPT_KEY, "true");
    } catch {
      // Ignore storage errors
    }
  }

  function wasInitialPromptShown() {
    try {
      return sessionStorage.getItem(SESSION_PROMPT_KEY) === "true";
    } catch {
      return true;
    }
  }

  function createAuthStore() {
    let authState = loadPersistedAuth();
    let currentStep = authState.authStatus === "authenticated_incomplete" ? "profile" : "options";
    let authMode = loadRegisteredUsers().length > 0 ? "signin" : "register";
    let contextMessage = "";
    let pendingAction = null;
    let pendingCountryCode = "+91";
    let pendingPhoneDigits = "";
    let pendingGoogleEmail = "";
    let otpSecondsRemaining = OTP_RESEND_SECONDS;
    let otpTimerId = null;
    let googleTimerId = null;
    let firstTouchBound = false;
    const subscribers = new Set();

    const modal = document.getElementById("authModal");
    const closeBtn = document.getElementById("authCloseBtn");
    const bodyEl = document.getElementById("authModalBody");

    function notifySubscribers() {
      subscribers.forEach(fn => {
        try {
          fn(authState);
        } catch {
          // Keep subscriber notifications resilient
        }
      });
    }

    function clearOtpTimer() {
      if (otpTimerId !== null) {
        clearInterval(otpTimerId);
        otpTimerId = null;
      }
    }

    function clearGoogleTimer() {
      if (googleTimerId !== null) {
        clearTimeout(googleTimerId);
        googleTimerId = null;
      }
    }

    function setAuthState(nextStatus, nextUser) {
      authState = {
        authStatus: nextStatus,
        user: nextUser
      };
      persistAuth(authState);
      notifySubscribers();
    }

    function removeFirstTouchListeners() {
      if (!firstTouchBound) return;
      document.removeEventListener("pointerdown", handleFirstTouch, true);
      document.removeEventListener("keydown", handleFirstTouch, true);
      firstTouchBound = false;
    }

    function handleFirstTouch(e) {
      if (authState.authStatus !== "guest") {
        removeFirstTouchListeners();
        return;
      }
      // Allow users to pull the theme cord without interrupting them
      if (e.target && e.target.closest && (e.target.closest("#themePullSwitch") || e.target.closest("#authModal"))) {
        return;
      }
      markInitialPromptShown();
      removeFirstTouchListeners();
      openAuthModal("Welcome to BelagaviLoop");
    }

    function bindFirstTouchIfNeeded() {
      if (authState.authStatus === "guest" && !wasInitialPromptShown() && !firstTouchBound) {
        document.addEventListener("pointerdown", handleFirstTouch, true);
        document.addEventListener("keydown", handleFirstTouch, true);
        firstTouchBound = true;
      }
    }

    function startOtpCountdown() {
      clearOtpTimer();
      otpSecondsRemaining = OTP_RESEND_SECONDS;
      updateOtpCountdownUI();

      otpTimerId = setInterval(() => {
        otpSecondsRemaining -= 1;
        updateOtpCountdownUI();
        if (otpSecondsRemaining <= 0) {
          clearOtpTimer();
        }
      }, 1000);
    }

    function updateOtpCountdownUI() {
      const resendBtn = document.getElementById("authResendOtpBtn");
      if (!resendBtn) return;
      if (otpSecondsRemaining > 0) {
        resendBtn.disabled = true;
        resendBtn.textContent = `Resend OTP in ${otpSecondsRemaining}s`;
      } else {
        resendBtn.disabled = false;
        resendBtn.textContent = "Resend OTP";
      }
    }

    function setError(msg) {
      const errEl = document.getElementById("authErrorText");
      if (errEl) errEl.textContent = msg || "";
    }

    function showAuthToast(message, variant = "success") {
      const container = document.getElementById("toastContainer");
      if (!container) return;
      const toast = document.createElement("div");
      toast.className = `toast ${variant}`;
      toast.textContent = message;
      container.appendChild(toast);
      setTimeout(() => toast.remove(), 3400);
    }

    function restoreReturningUser(matchedUser) {
      if (!matchedUser) return false;
      if (matchedUser.blocked) {
        setError("Account suspended by administrator.");
        return false;
      }

      const restoredUser = {
        ...matchedUser,
        initials: matchedUser.initials || getInitials(matchedUser.fullName)
      };
      delete restoredUser.isAdmin;
      delete restoredUser.role;

      setAuthState("authenticated_complete", restoredUser);
      const actionToRun = pendingAction;
      pendingAction = null;
      pendingGoogleEmail = "";
      closeAuthModal(true);

      const firstName = String(restoredUser.fullName || "Member").trim().split(/\s+/)[0];
      showAuthToast(`Welcome back, ${firstName}!`);

      if (typeof actionToRun === "function") {
        actionToRun();
      }
      return true;
    }

    function renderStep() {
      if (!modal || !bodyEl) return;

      const isIncompleteProfile = authState.authStatus === "authenticated_incomplete" || currentStep === "profile";
      closeBtn.hidden = isIncompleteProfile;

      if (isIncompleteProfile) {
        renderProfileStep();
      } else if (currentStep === "otp") {
        renderOtpStep();
      } else if (currentStep === "google_email") {
        renderGoogleEmailStep();
      } else {
        renderOptionsStep();
      }
    }

    function renderOptionsStep() {
      const flag = FLAG_BY_CODE[pendingCountryCode] || "🌐";
      const recentUsers = loadRegisteredUsers().slice(0, 2);
      const isSignIn = authMode === "signin";
      const headerPill = contextMessage
        ? `<span class="auth-context-pill">${escapeHtml(contextMessage)}</span>`
        : `<span class="auth-context-pill">BelagaviLoop Account</span>`;

      const recentAccountsHtml = recentUsers.length
        ? `
          <div class="auth-recent-wrap" id="authRecentWrap">
            <div class="auth-recent-label">
              <span>Recent account${recentUsers.length > 1 ? "s" : ""} on this device</span>
              <button type="button" class="auth-text-btn" id="authUseAnotherBtn">Use another</button>
            </div>
            <div class="auth-recent-chips">
              ${recentUsers.map(u => `
                <button
                  type="button"
                  class="auth-recent-chip ${((u.authProvider === "google" && pendingGoogleEmail === u.email) || (u.authProvider !== "google" && pendingPhoneDigits && normalizePhoneDigits(u.mobile).endsWith(pendingPhoneDigits))) ? "selected" : ""}"
                  data-recent-user-id="${escapeHtml(u.id)}"
                >
                  <span class="auth-recent-chip-left">
                    <span class="auth-recent-avatar">${escapeHtml(u.initials || getInitials(u.fullName))}</span>
                    <span>
                      <div class="auth-recent-name">${escapeHtml(u.fullName)}</div>
                      <div class="auth-recent-sub">${escapeHtml(u.authProvider === "google" ? "Google" : "Mobile")} &bull; ${escapeHtml(maskIdentifier(u))}</div>
                    </span>
                  </span>
                  <span class="auth-recent-tag">Quick fill</span>
                </button>
              `).join("")}
            </div>
          </div>
        `
        : "";

      bodyEl.innerHTML = `
        <div class="auth-header">
          ${headerPill}
          <h2 class="auth-title" id="authModalTitle">${contextMessage ? "Sign in to continue" : (isSignIn ? "Welcome back" : "Create your account")}</h2>
          <p class="auth-subtitle">${isSignIn ? "Sign in with your registered Google email or mobile number to restore your profile." : "Connect directly with Belagavi industrial buyers and sellers. Browsing remains open to guests."}</p>
        </div>

        <div class="auth-mode-tabs" role="tablist" aria-label="Account mode">
          <button type="button" class="auth-mode-tab ${isSignIn ? "active" : ""}" data-auth-mode="signin" role="tab" aria-selected="${isSignIn}">Sign In</button>
          <button type="button" class="auth-mode-tab ${!isSignIn ? "active" : ""}" data-auth-mode="register" role="tab" aria-selected="${!isSignIn}">Create Account</button>
        </div>

        ${recentAccountsHtml}

        <button type="button" class="auth-google-btn" id="authGoogleBtn">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/>
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/>
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/>
          </svg>
          <span id="authGoogleLabel">${pendingGoogleEmail ? `Continue as ${escapeHtml(pendingGoogleEmail)}` : "Continue with Google"}</span>
        </button>

        <div class="auth-divider"><span>or</span></div>

        <form id="authMobileForm" novalidate>
          <div class="auth-field">
            <label for="authPhoneInput">Mobile Number</label>
            <div class="auth-phone-row">
              <div style="position:relative;display:flex;align-items:center;">
                <span id="authCountryFlag" style="position:absolute;left:10px;pointer-events:none;font-size:15px;">${flag}</span>
                <input
                  type="text"
                  id="authCountryCode"
                  class="auth-input"
                  value="${escapeHtml(pendingCountryCode)}"
                  list="authCountryCodes"
                  aria-label="Country code"
                  style="padding-left:34px;font-weight:700;"
                  maxlength="5"
                />
                <datalist id="authCountryCodes">
                  <option value="+91">India (+91)</option>
                  <option value="+1">USA (+1)</option>
                  <option value="+44">UK (+44)</option>
                  <option value="+971">UAE (+971)</option>
                  <option value="+65">Singapore (+65)</option>
                </datalist>
              </div>
              <input
                type="tel"
                id="authPhoneInput"
                class="auth-input"
                inputmode="numeric"
                maxlength="10"
                autocomplete="tel-national"
                placeholder="10-digit mobile number"
                value="${escapeHtml(pendingPhoneDigits)}"
                required
              />
            </div>
          </div>

          <div class="auth-error" id="authErrorText" role="alert"></div>

          <button type="submit" class="auth-primary-btn" id="authSendOtpBtn">${isSignIn ? "Send Sign-In OTP" : "Send OTP"}</button>
        </form>

        <div class="auth-mode-switch-hint">
          ${isSignIn
            ? `New here? <button type="button" class="auth-text-btn" id="authSwitchModeBtn">Create Account</button>`
            : `Already registered? <button type="button" class="auth-text-btn" id="authSwitchModeBtn">Sign In</button>`}
        </div>

        <div class="auth-footer-actions" id="authGuestFooter">
          <button type="button" class="auth-guest-btn" id="authContinueGuestBtn">Continue as Guest</button>
        </div>
      `;

      const codeInput = document.getElementById("authCountryCode");
      const flagEl = document.getElementById("authCountryFlag");
      const phoneInput = document.getElementById("authPhoneInput");

      bodyEl.querySelectorAll("[data-auth-mode]").forEach(tabBtn => {
        tabBtn.addEventListener("click", () => {
          authMode = tabBtn.getAttribute("data-auth-mode");
          renderStep();
        });
      });

      document.getElementById("authSwitchModeBtn").addEventListener("click", () => {
        authMode = isSignIn ? "register" : "signin";
        renderStep();
      });

      const useAnotherBtn = document.getElementById("authUseAnotherBtn");
      if (useAnotherBtn) {
        useAnotherBtn.addEventListener("click", () => {
          pendingGoogleEmail = "";
          pendingPhoneDigits = "";
          pendingCountryCode = "+91";
          renderStep();
        });
      }

      bodyEl.querySelectorAll("[data-recent-user-id]").forEach(chip => {
        chip.addEventListener("click", () => {
          const uid = chip.getAttribute("data-recent-user-id");
          const matched = loadRegisteredUsers().find(u => u.id === uid);
          if (!matched) return;
          authMode = "signin";
          if (matched.authProvider === "google" && matched.email) {
            pendingGoogleEmail = matched.email;
            pendingPhoneDigits = "";
            renderStep();
          } else {
            const rawDigits = normalizePhoneDigits(matched.mobile);
            pendingPhoneDigits = rawDigits.length >= 10 ? rawDigits.slice(-10) : rawDigits;
            const codeMatch = String(matched.mobile || "").match(/^\+\d{1,4}/);
            pendingCountryCode = codeMatch ? codeMatch[0] : "+91";
            pendingGoogleEmail = "";
            renderStep();
            const sendBtn = document.getElementById("authSendOtpBtn");
            if (sendBtn) sendBtn.focus();
          }
        });
      });

      codeInput.addEventListener("input", () => {
        let val = codeInput.value.replace(/[^\d+]/g, "");
        if (val && !val.startsWith("+")) val = "+" + val;
        codeInput.value = val;
        pendingCountryCode = val || "+91";
        flagEl.textContent = FLAG_BY_CODE[pendingCountryCode] || "🌐";
      });

      phoneInput.addEventListener("input", () => {
        phoneInput.value = phoneInput.value.replace(/\D/g, "").slice(0, 10);
        pendingPhoneDigits = phoneInput.value;
        setError("");
      });

      document.getElementById("authGoogleBtn").addEventListener("click", handleGoogleSignIn);

      document.getElementById("authMobileForm").addEventListener("submit", e => {
        e.preventDefault();
        const digits = phoneInput.value.replace(/\D/g, "");
        const code = (codeInput.value || "+91").trim();

        if (!/^\+\d{1,4}$/.test(code)) {
          setError("Enter a valid country code (e.g., +91).");
          codeInput.focus();
          return;
        }
        if (!/^\d{10}$/.test(digits)) {
          setError("Please enter a valid 10-digit mobile number.");
          phoneInput.focus();
          return;
        }

        pendingCountryCode = code;
        pendingPhoneDigits = digits;
        currentStep = "otp";
        renderStep();
        startOtpCountdown();
      });

      document.getElementById("authContinueGuestBtn").addEventListener("click", () => {
        continueAsGuest();
      });
    }

    function handleGoogleSignIn() {
      const btn = document.getElementById("authGoogleBtn");
      const label = document.getElementById("authGoogleLabel");
      if (!btn || !label) return;

      // If a remembered Google email was selected, check directory immediately
      if (pendingGoogleEmail) {
        btn.disabled = true;
        label.textContent = "Signing in with Google...";
        setError("");

        clearGoogleTimer();
        googleTimerId = setTimeout(() => {
          googleTimerId = null;
          const existing = findRegisteredUserByEmail(pendingGoogleEmail);
          if (existing) {
            if (!restoreReturningUser(existing)) {
              btn.disabled = false;
              label.textContent = `Continue as ${pendingGoogleEmail}`;
            }
            return;
          }
          setAuthState("authenticated_incomplete", {
            id: "google-" + Date.now(),
            authProvider: "google",
            isVerifiedGoogleEmail: false,
            fullName: "",
            city: "",
            email: pendingGoogleEmail,
            mobile: "",
            initials: ""
          });
          currentStep = "profile";
          renderStep();
        }, 450);
        return;
      }

      // In Sign In mode (or when registered Google accounts exist), ask for Google email to match account
      if (authMode === "signin") {
        currentStep = "google_email";
        renderStep();
        return;
      }

      btn.disabled = true;
      label.textContent = "Connecting to Google...";
      setError("");

      clearGoogleTimer();
      googleTimerId = setTimeout(() => {
        googleTimerId = null;
        // New Google registration without live OAuth provider: keep email empty & editable
        const googleUser = {
          id: "google-" + Date.now(),
          authProvider: "google",
          isVerifiedGoogleEmail: false,
          fullName: "",
          city: "",
          email: "",
          mobile: "",
          initials: ""
        };

        setAuthState("authenticated_incomplete", googleUser);
        currentStep = "profile";
        renderStep();
      }, 600);
    }

    function renderGoogleEmailStep() {
      bodyEl.innerHTML = `
        <div class="auth-header">
          <span class="auth-context-pill">Google Sign-In</span>
          <h2 class="auth-title" id="authModalTitle">Enter your Google email</h2>
          <p class="auth-subtitle">We will look up your saved BelagaviLoop profile automatically.</p>
        </div>

        <form id="authGoogleEmailForm" autocomplete="off" novalidate>
          <div class="auth-field">
            <label for="authGoogleLookupEmail">Google Email Address</label>
            <input
              type="email"
              id="authGoogleLookupEmail"
              name="google_signin_email"
              autocomplete="off"
              class="auth-input"
              required
              placeholder="Enter your email address"
              value="${escapeHtml(pendingGoogleEmail)}"
            />
          </div>

          <div class="auth-error" id="authErrorText" role="alert"></div>

          <button type="submit" class="auth-primary-btn" id="authGoogleLookupBtn">Continue with Google</button>
        </form>

        <div class="auth-mode-switch-hint">
          <button type="button" class="auth-text-btn" id="authBackToOptionsBtn">&larr; Back to sign-in options</button>
        </div>

        <div class="auth-footer-actions" id="authGuestFooter">
          <button type="button" class="auth-guest-btn" id="authContinueGuestBtn">Continue as Guest</button>
        </div>
      `;

      const emailInput = document.getElementById("authGoogleLookupEmail");
      emailInput.focus();
      emailInput.addEventListener("input", () => setError(""));

      document.getElementById("authBackToOptionsBtn").addEventListener("click", () => {
        currentStep = "options";
        renderStep();
      });

      document.getElementById("authContinueGuestBtn").addEventListener("click", () => {
        continueAsGuest();
      });

      document.getElementById("authGoogleEmailForm").addEventListener("submit", e => {
        e.preventDefault();
        const entered = emailInput.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entered)) {
          setError("Please enter a valid Google email address.");
          emailInput.focus();
          return;
        }

        const existing = findRegisteredUserByEmail(entered);
        if (existing) {
          restoreReturningUser(existing);
          return;
        }

        // Not found in directory: proceed to Step 2 profile completion
        setAuthState("authenticated_incomplete", {
          id: "google-" + Date.now(),
          authProvider: "google",
          isVerifiedGoogleEmail: false,
          fullName: "",
          city: "",
          email: entered,
          mobile: "",
          initials: ""
        });
        currentStep = "profile";
        renderStep();
      });
    }

    function renderOtpStep() {
      const maskedPhone = `${pendingCountryCode} ${pendingPhoneDigits}`;
      bodyEl.innerHTML = `
        <div class="auth-header">
          <span class="auth-context-pill">Verify Mobile</span>
          <h2 class="auth-title" id="authModalTitle">Enter 6-digit OTP</h2>
          <p class="auth-subtitle">Sent to <strong>${escapeHtml(maskedPhone)}</strong></p>
        </div>

        <form id="authOtpForm" novalidate>
          <div class="auth-otp-grid" id="authOtpGrid">
            ${Array.from({ length: 6 }, (_, idx) => `
              <input
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                maxlength="1"
                class="auth-otp-box"
                data-otp-index="${idx}"
                aria-label="OTP digit ${idx + 1}"
              />
            `).join("")}
          </div>

          <div class="auth-demo-hint">
            Demo mode: Use <strong>${DEMO_OTP_CODE}</strong> for testing
          </div>

          <div class="auth-otp-meta">
            <button type="button" class="auth-text-btn" id="authChangeNumberBtn">Change number</button>
            <button type="button" class="auth-text-btn" id="authResendOtpBtn">Resend OTP in ${OTP_RESEND_SECONDS}s</button>
          </div>

          <div class="auth-error" id="authErrorText" role="alert"></div>

          <button type="submit" class="auth-primary-btn" id="authVerifyOtpBtn">Verify &amp; Continue</button>
        </form>

        <div class="auth-footer-actions" id="authGuestFooter">
          <button type="button" class="auth-guest-btn" id="authContinueGuestBtn">Continue as Guest</button>
        </div>
      `;

      const boxes = Array.from(document.querySelectorAll(".auth-otp-box"));
      if (boxes[0]) boxes[0].focus();

      function getOtpValue() {
        return boxes.map(b => b.value).join("");
      }

      boxes.forEach((box, idx) => {
        box.addEventListener("input", () => {
          const clean = box.value.replace(/\D/g, "");
          box.value = clean ? clean[0] : "";
          setError("");
          if (clean && idx < boxes.length - 1) {
            boxes[idx + 1].focus();
          }
        });

        box.addEventListener("keydown", e => {
          if (e.key === "Backspace" && !box.value && idx > 0) {
            boxes[idx - 1].focus();
          } else if (e.key === "ArrowLeft" && idx > 0) {
            boxes[idx - 1].focus();
          } else if (e.key === "ArrowRight" && idx < boxes.length - 1) {
            boxes[idx + 1].focus();
          }
        });

        box.addEventListener("paste", e => {
          e.preventDefault();
          const pasted = (e.clipboardData || window.clipboardData).getData("text").replace(/\D/g, "");
          if (!pasted) return;
          pasted.slice(0, 6).split("").forEach((digit, offset) => {
            if (boxes[offset]) boxes[offset].value = digit;
          });
          const focusIndex = Math.min(pasted.length, boxes.length) - 1;
          if (focusIndex >= 0 && boxes[focusIndex]) boxes[focusIndex].focus();
          setError("");
        });
      });

      document.getElementById("authChangeNumberBtn").addEventListener("click", () => {
        clearOtpTimer();
        currentStep = "options";
        renderStep();
      });

      document.getElementById("authResendOtpBtn").addEventListener("click", () => {
        setError("");
        boxes.forEach(b => { b.value = ""; });
        if (boxes[0]) boxes[0].focus();
        startOtpCountdown();
      });

      document.getElementById("authOtpForm").addEventListener("submit", e => {
        e.preventDefault();
        const code = getOtpValue();
        if (code.length < 6) {
          setError("Please enter all 6 digits of the OTP.");
          return;
        }
        if (code !== DEMO_OTP_CODE) {
          setError(`Invalid OTP. Enter ${DEMO_OTP_CODE} in demo mode.`);
          return;
        }

        clearOtpTimer();
        const existingUser = findRegisteredUserByMobile(pendingCountryCode, pendingPhoneDigits);
        if (existingUser) {
          restoreReturningUser(existingUser);
          return;
        }

        const newMobileUser = {
          id: "mobile-" + Date.now(),
          authProvider: "mobile",
          fullName: "",
          city: "",
          email: "",
          mobile: `${pendingCountryCode} ${pendingPhoneDigits}`,
          initials: "BL"
        };

        setAuthState("authenticated_incomplete", newMobileUser);
        currentStep = "profile";
        renderStep();
      });

      document.getElementById("authContinueGuestBtn").addEventListener("click", () => {
        continueAsGuest();
      });
    }

    function renderProfileStep() {
      const user = authState.user || { authProvider: "mobile", isVerifiedGoogleEmail: false, fullName: "", city: "", email: "", mobile: "" };
      const hasVerifiedGoogleEmail = Boolean(user.authProvider === "google" && user.isVerifiedGoogleEmail && user.email);
      const hasVerifiedMobile = Boolean(user.authProvider === "mobile" && user.mobile);
      const isEmailRequired = !hasVerifiedMobile;

      const profileDraft = {
        fullName: user.fullName || "",
        city: user.city || "",
        email: hasVerifiedGoogleEmail ? user.email : (user.email || ""),
        mobile: user.mobile || ""
      };

      bodyEl.innerHTML = `
        <div class="auth-header">
          <span class="auth-context-pill">Step 2 of 2</span>
          <h2 class="auth-title" id="authModalTitle">Complete Your Profile</h2>
          <p class="auth-subtitle">Finish setting up your BelagaviLoop business profile to unlock inquiries, saving, and listings.</p>
        </div>

        <form id="authProfileForm" autocomplete="off" novalidate>
          <div class="auth-field">
            <label for="authFullName">Full Name / Business Contact *</label>
            <input
              type="text"
              id="authFullName"
              name="user_full_name"
              autocomplete="off"
              class="auth-input"
              required
              minlength="2"
              placeholder="Enter your full name"
              value="${escapeHtml(profileDraft.fullName)}"
            />
          </div>

          <div class="auth-field">
            <label for="authCity">City / Industrial Location *</label>
            <div class="auth-city-row">
              <input
                type="text"
                id="authCity"
                name="user_city"
                autocomplete="off"
                class="auth-input"
                required
                placeholder="e.g., Udyambag, Belagavi"
                value="${escapeHtml(profileDraft.city)}"
              />
              <button type="button" class="auth-detect-btn" id="authDetectCityBtn">Use Belagavi</button>
            </div>
          </div>

          <div class="auth-field">
            <label for="authEmail">
              <span>Email Address ${isEmailRequired ? "*" : "(Optional)"}</span>
              ${hasVerifiedGoogleEmail ? '<span class="auth-badge-readonly">Verified via Google</span>' : ""}
            </label>
            <input
              type="email"
              id="authEmail"
              name="user_contact_email"
              autocomplete="off"
              class="auth-input"
              ${isEmailRequired ? "required" : ""}
              placeholder="Enter your email address"
              value="${escapeHtml(profileDraft.email)}"
              ${hasVerifiedGoogleEmail ? "readonly" : ""}
            />
          </div>

          <div class="auth-field">
            <label for="authProfileMobile">
              <span>Mobile Number *</span>
              ${hasVerifiedMobile ? '<span class="auth-badge-readonly">Verified via OTP</span>' : ""}
            </label>
            <input
              type="tel"
              id="authProfileMobile"
              name="user_contact_mobile"
              autocomplete="off"
              class="auth-input"
              required
              placeholder="+91 98xxx xxxxx"
              value="${escapeHtml(profileDraft.mobile)}"
              ${hasVerifiedMobile ? "readonly" : ""}
            />
          </div>

          <div class="auth-error" id="authErrorText" role="alert"></div>

          <button type="submit" class="auth-primary-btn" id="authSaveProfileBtn">Save &amp; Continue</button>
        </form>

        <div class="auth-footer-actions">
          <button type="button" class="auth-text-btn" id="authSwitchAccountBtn">Cancel &amp; switch account</button>
        </div>
      `;

      const fullNameInput = document.getElementById("authFullName");
      const cityInput = document.getElementById("authCity");
      const emailInput = document.getElementById("authEmail");
      const mobileInput = document.getElementById("authProfileMobile");

      fullNameInput.addEventListener("input", e => {
        profileDraft.fullName = e.target.value;
        setError("");
      });

      cityInput.addEventListener("input", e => {
        profileDraft.city = e.target.value;
        setError("");
      });

      emailInput.addEventListener("input", e => {
        profileDraft.email = e.target.value;
        setError("");
      });

      mobileInput.addEventListener("input", e => {
        profileDraft.mobile = e.target.value;
        setError("");
      });

      document.getElementById("authDetectCityBtn").addEventListener("click", () => {
        profileDraft.city = "Udyambag, Belagavi";
        cityInput.value = profileDraft.city;
        setError("");
      });

      document.getElementById("authSwitchAccountBtn").addEventListener("click", () => {
        logout();
        currentStep = "options";
        renderStep();
      });

      document.getElementById("authProfileForm").addEventListener("submit", e => {
        e.preventDefault();
        const fullName = profileDraft.fullName.trim();
        const city = profileDraft.city.trim();
        const email = profileDraft.email.trim();
        const mobile = profileDraft.mobile.trim();

        if (fullName.length < 2) {
          setError("Please enter your full name (at least 2 characters).");
          fullNameInput.focus();
          return;
        }
        if (city.length < 2) {
          setError("Please enter your city or industrial area.");
          cityInput.focus();
          return;
        }
        if ((isEmailRequired || email.length > 0) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          setError("Please enter a valid email address.");
          emailInput.focus();
          return;
        }
        if (mobile.replace(/\D/g, "").length < 10) {
          setError("Please enter a valid 10-digit mobile number.");
          mobileInput.focus();
          return;
        }

        const completeUser = syncUserToRegistry({
          ...user,
          fullName,
          city,
          email,
          mobile,
          initials: getInitials(fullName),
          joinedAt: user.joinedAt || new Date().toISOString()
        });

        if (completeUser.blocked) {
          setError("Account suspended by administrator.");
          return;
        }

        setAuthState("authenticated_complete", completeUser);
        const actionToRun = pendingAction;
        pendingAction = null;
        pendingGoogleEmail = "";
        closeAuthModal(true);

        const firstName = String(completeUser.fullName || "Member").trim().split(/\s+/)[0];
        showAuthToast(`Welcome, ${firstName}!`);

        if (typeof actionToRun === "function") {
          actionToRun();
        }
      });
    }

    function openAuthModal(reason = "", onSuccess = null) {
      if (!modal) return;
      markInitialPromptShown();
      removeFirstTouchListeners();

      contextMessage = reason;
      pendingAction = typeof onSuccess === "function" ? onSuccess : null;
      currentStep = authState.authStatus === "authenticated_incomplete" ? "profile" : "options";
      if (currentStep === "options") {
        authMode = loadRegisteredUsers().length > 0 ? "signin" : "register";
      }

      renderStep();
      modal.classList.add("open");
    }

    function closeAuthModal(force = false) {
      if (!modal) return;
      if (!force && authState.authStatus === "authenticated_incomplete") {
        setError("Please complete your profile or click 'Cancel & switch account'.");
        return;
      }
      clearOtpTimer();
      clearGoogleTimer();
      modal.classList.remove("open");
    }

    function continueAsGuest() {
      pendingAction = null;
      contextMessage = "";
      currentStep = "options";
      markInitialPromptShown();
      closeAuthModal(true);
    }

    function requireAuth(reason, actionFn) {
      if (authState.authStatus === "authenticated_complete") {
        if (isUserBlockedInRegistry(authState.user)) {
          notifyBlocked();
          return false;
        }
        if (typeof actionFn === "function") actionFn();
        return true;
      }
      openAuthModal(reason || "Sign in to continue", actionFn);
      return false;
    }

    function notifyBlocked() {
      const container = document.getElementById("toastContainer");
      if (container) {
        const toast = document.createElement("div");
        toast.className = "toast warning";
        toast.textContent = "Your account has been temporarily restricted by platform moderation.";
        container.appendChild(toast);
        setTimeout(() => toast.remove(), 3500);
      }
    }

    function protectAction(element, reason, handler) {
      if (!element) return () => {};
      const wrapped = e => {
        if (authState.authStatus === "authenticated_complete") {
          if (isUserBlockedInRegistry(authState.user)) {
            e.preventDefault();
            e.stopPropagation();
            notifyBlocked();
            return;
          }
          handler(e);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        openAuthModal(reason, () => handler(e));
      };
      element.addEventListener("click", wrapped);
      return () => element.removeEventListener("click", wrapped);
    }

    function updateProfile(partial) {
      if (authState.authStatus !== "authenticated_complete" || !authState.user) return;
      const updated = syncUserToRegistry({
        ...authState.user,
        ...partial,
        initials: getInitials(partial.fullName || authState.user.fullName)
      });
      setAuthState("authenticated_complete", updated);
    }

    function logout() {
      clearOtpTimer();
      clearGoogleTimer();
      pendingAction = null;
      pendingGoogleEmail = "";
      pendingPhoneDigits = "";
      contextMessage = "";
      currentStep = "options";
      authMode = loadRegisteredUsers().length > 0 ? "signin" : "register";
      setAuthState("guest", null);
    }

    function onModalBackdropClick(e) {
      if (e.target === modal) {
        if (authState.authStatus === "authenticated_incomplete") {
          setError("Please complete your profile to finish signing in.");
          return;
        }
        continueAsGuest();
      }
    }

    function onEscapeKey(e) {
      if (e.key === "Escape" && modal && modal.classList.contains("open")) {
        if (authState.authStatus === "authenticated_incomplete") {
          setError("Please complete your profile to finish signing in.");
          return;
        }
        continueAsGuest();
      }
    }

    if (closeBtn) {
      closeBtn.addEventListener("click", () => continueAsGuest());
    }
    if (modal) {
      modal.addEventListener("click", onModalBackdropClick);
    }
    document.addEventListener("keydown", onEscapeKey);

    function onStorageSync(e) {
      if (e.key === AUTH_STORAGE_KEY || e.key === USERS_STORAGE_KEY) {
        authState = loadPersistedAuth();
        if (authState.user && isUserBlockedInRegistry(authState.user)) {
          authState.user = { ...authState.user, blocked: true };
        }
        notifySubscribers();
      }
    }

    window.addEventListener("storage", onStorageSync);

    // Initialize first-touch gate or resume incomplete onboarding
    if (authState.authStatus === "authenticated_complete" && authState.user) {
      const synced = syncUserToRegistry(authState.user);
      if (synced.blocked !== authState.user.blocked) {
        authState.user = synced;
        persistAuth(authState);
      }
    }
    if (authState.authStatus === "authenticated_incomplete") {
      openAuthModal("Finish setting up your profile");
    } else {
      bindFirstTouchIfNeeded();
    }

    return {
      getStatus: () => authState.authStatus,
      getUser: () => authState.user,
      isAuthenticated: () => authState.authStatus === "authenticated_complete",
      requireAuth,
      protectAction,
      openAuthModal,
      closeAuthModal,
      updateProfile,
      logout,
      subscribe(fn) {
        subscribers.add(fn);
        return () => subscribers.delete(fn);
      },
      destroy() {
        clearOtpTimer();
        clearGoogleTimer();
        removeFirstTouchListeners();
        window.removeEventListener("storage", onStorageSync);
        document.removeEventListener("keydown", onEscapeKey);
        if (modal) modal.removeEventListener("click", onModalBackdropClick);
        subscribers.clear();
      }
    };
  }

  window.AuthStore = createAuthStore();
})();
