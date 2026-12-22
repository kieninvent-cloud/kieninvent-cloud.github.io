(() => {
  "use strict";

  // =========================================================================
  // 1. CONSTANTS & STORAGE HELPERS
  // =========================================================================
  const DEFAULT_HUB_URL = "https://xiaozhi-robot-server.onrender.com";
  const DEFAULT_ROBOT_URL = "http://robot.local";
  const DEFAULT_FIRMWARE_URL = "./firmware/xiaozhi-robot-cloud-16mb.bin";
  const UPGRADE_PC_APP_URL = "./firmware/xiaozhi-pc-upgrade-app.bin";
  const UPGRADE_OTA_DATA_URL = "./firmware/ota_data_initial.bin";

  const LS_KEYS = {
    hubUrl: "xz_portal_hub_url",
    robotUrl: "xz_portal_robot_url",
    eyeStyle: "xz_portal_eye_style",
    emotion: "xz_portal_emotion",
    eyeScale: "xz_portal_eye_scale",
    faceOnly: "xz_portal_face_only",
    subtitles: "xz_portal_subtitles",
    reflex: "xz_portal_reflex",
  };

  function lsGet(key, fallback = "") {
    try {
      const v = window.localStorage.getItem(key);
      return v !== null ? v : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function lsSet(key, val) {
    try {
      window.localStorage.setItem(key, String(val));
    } catch (_) {
      // Ignore storage quota / privacy mode errors
    }
  }

  function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[ch]));
  }

  function normalizeBaseUrl(raw, fallback) {
    const trimmed = String(raw || "").trim().replace(/\/+$/, "");
    return trimmed || fallback;
  }

  function formatDuration(sec) {
    const total = Math.max(0, Math.floor(Number(sec) || 0));
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }

  function setCallout(el, kind, htmlContent) {
    if (!el) return;
    if (!htmlContent) {
      el.className = "callout hidden";
      el.innerHTML = "";
      return;
    }
    el.className = `callout ${kind}`;
    el.innerHTML = htmlContent;
  }

  // =========================================================================
  // 2. EXPRESSIONS CATALOG (49 FIRMWARE FACES)
  // =========================================================================
  const EXPRESSIONS = {
    weather: [
      { key: "sun", label: "☀️ Nắng" },
      { key: "partly_cloudy", label: "⛅ Ít mây" },
      { key: "cloudy", label: "☁️ Nhiều mây" },
      { key: "rain", label: "🌧️ Mưa" },
      { key: "thunder", label: "⚡ Dông sét" },
      { key: "storm", label: "🌀 Bão" },
      { key: "fog", label: "🌫️ Sương mù" },
      { key: "wind", label: "💨 Gió mạnh" },
      { key: "snow", label: "❄️ Tuyết" },
      { key: "night", label: "🌙 Ban đêm" },
    ],
    status: [
      { key: "heart", label: "😍 Tim" },
      { key: "music", label: "🎵 Nhạc" },
      { key: "speaking", label: "🗣️ Đang nói" },
      { key: "sleep", label: "💤 Ngủ zZZ" },
      { key: "success", label: "✦ Thành công" },
      { key: "error", label: "😣 Lỗi >_<" },
      { key: "notification", label: "🔔 Chuông" },
      { key: "loading", label: "⏳ Loading" },
      { key: "dizzy", label: "😵 Chóng mặt" },
      { key: "dead", label: "✖️ Xỉu X_X" },
      { key: "battery", label: "🪫 Pin yếu" },
    ],
    eyes: [
      { key: "neutral", label: "Bình thường" },
      { key: "listening", label: "Chăm chú" },
      { key: "pondering", label: "Suy ngẫm" },
      { key: "happy", label: "Vui vẻ" },
      { key: "laughing", label: "Cười lớn" },
      { key: "glee", label: "Hớn hở" },
      { key: "angry", label: "Tức giận" },
      { key: "furious", label: "Thịnh nộ" },
      { key: "frustrated", label: "Bực bội" },
      { key: "sad", label: "Buồn" },
      { key: "crying", label: "Khóc" },
      { key: "sleepy", label: "Lim dim" },
      { key: "tired", label: "Mệt mỏi" },
      { key: "bored", label: "Chán nản" },
      { key: "worried", label: "Lo lắng" },
      { key: "nervous", label: "Hồi hộp" },
      { key: "anxious", label: "Bất an" },
      { key: "surprised", label: "Ngạc nhiên" },
      { key: "shocked", label: "Sốc" },
      { key: "scared", label: "Sợ hãi" },
      { key: "awe", label: "Trầm trồ" },
      { key: "skeptical", label: "Hoài nghi" },
      { key: "suspicious", label: "Dò xét" },
      { key: "focused", label: "Tập trung" },
      { key: "squint", label: "Nheo mắt" },
      { key: "annoyed", label: "Khó chịu" },
      { key: "unimpressed", label: "Chán ngắt" },
      { key: "confused", label: "Bối rối" },
    ],
  };

  // =========================================================================
  // 3. REALISTIC SAMPLE LOGS FOR OFFLINE DIAGNOSTIC REPLAY (EXPLORER 2)
  // =========================================================================
  const SAMPLE_LOG_OK = [
    "ESP-ROM:esp32s3-20210327",
    "Build:Mar 27 2021",
    "rst:0x1 (POWERON),boot:0x8 (SPI_FAST_FLASH_BOOT)",
    "SPIWP:0xee",
    "mode:DIO, clock div:1",
    "load:0x3fce2820,len:0x158c",
    "entry 0x403c88b8",
    "I (26) boot: ESP-IDF v5.5.6 2nd stage bootloader",
    "I (29) boot: compile time Dec 15 2026 12:10:00",
    "I (35) boot: SPI Speed      : 80MHz",
    "I (39) boot: SPI Mode       : DIO",
    "I (43) boot: SPI Flash Size : 16MB",
    "I (295) CompactWifiBoard: HW Config: M=(40,42,2,1) Lamp=3 Touch=17(toggle_chat) OLED=(9,8) ToF=(11,10)",
    "I (304) CompactWifiBoard: OLED I2C idle check: SDA(GPIO9)=1, SCL(GPIO8)=1",
    "I (312) CompactWifiBoard: Install OLED driver",
    "I (325) CompactWifiBoard: OLED driver installed",
    "I (338) OledDisplay: Initialize LVGL",
    "I (342) OledDisplay: Adding OLED display",
    "I (418) VL53L0X: VL53L0X initialized in CONTINUOUS mode on SDA=11, SCL=10",
    "I (424) AutonomousCtrl: Loaded Autonomous Config: x=120 mm, a=38 mm, b=42 mm, speed=32%",
    "I (430) MusicPlayer: On-device streaming MusicPlayer initialized (ZingMP3 direct + MP3 decoder)",
    "I (468) NoAudioCodec: Simplex channels created",
    "I (472) AudioCodec: Audio codec started",
    "I (475) AudioCodec: Set output volume to 70",
    "I (530) AfeWakeWord: Model 0: wn9_hilili_tts",
    "I (552) AfeWakeWord: Audio detection task started, feed size: 512 fetch size: 512",
    "I (565) AfeAudioProcessor: WebRTC NS Pro noise suppressor initialized (10ms, Medium, 16kHz)",
    "I (580) AfeAudioProcessor: Audio communication task started, feed size: 512 fetch size: 512",
    "I (610) WifiBoard: Starting WiFi connection attempt",
    "I (1840) WifiStation: Found AP: KienInvent_2.4G, BSSID: a4:2b:8c:10:44:ef, RSSI: -52, Channel: 6, Authmode: 3",
    "I (2415) WifiStation: Got IP: 192.168.1.45",
    "I (2418) WifiBoard: Connected to WiFi: KienInvent_2.4G",
    "I (2422) Application: Network connected",
    "I (2445) LocalWebApp: Local Control App started: http://robot.local | http://192.168.1.45",
    "I (2510) Ota: Current version: 2.2.6",
    "I (2980) Ota: Ignoring generic upstream OTA (2.2.6) to preserve custom robot firmware",
    "I (3010) Application: Activation done",
    "I (3015) SystemInfo: free sram: 173420 (min: 158100) | free psram: 8192000 (min: 8140000)",
    "W (7425) AutonomousCtrl: Last reset reason: POWERON (1)",
  ].join("\n");

  const SAMPLE_LOG_FAULT = [
    "ESP-ROM:esp32s3-20210327",
    "rst:0x1 (POWERON),boot:0x24 (DOWNLOAD(USB/UART0))",
    "Wrong boot mode (0x24) - check GPIO 46 strapping pin!",
    "rst:0xf (BROWNOUT_RST),boot:0x8 (SPI_FAST_FLASH_BOOT)",
    "Brownout detector was triggered",
    "I (288) CompactWifiBoard: HW Config: M=(40,42,2,1) Lamp=3 Touch=17(toggle_chat) OLED=(9,46) ToF=(11,10)",
    "I (295) CompactWifiBoard: OLED I2C idle check: SDA(GPIO9)=1, SCL(GPIO46)=0",
    "I (302) CompactWifiBoard: Install OLED driver",
    "I (308) CompactWifiBoard: OLED driver installed",
    "W (365) CompactWifiBoard: First OLED init failed, resetting I2C bus and retrying...",
    "E (420) CompactWifiBoard: Failed to initialize display",
    "W (455) VL53L0X: VL53L0X not detected at 0x29 on SDA=11, SCL=10",
    "I (460) AutonomousCtrl: Loaded Autonomous Config: x=120 mm, a=38 mm, b=42 mm, speed=32%",
    "I (466) MusicPlayer: On-device streaming MusicPlayer initialized (ZingMP3 direct + MP3 decoder)",
    "I (490) NoAudioCodec: Simplex channels created",
    "I (495) AudioCodec: Audio codec started",
    "E (512) AfeWakeWord: Failed to initialize wakenet model",
    "W (530) AfeAudioProcessor: Failed to create WebRTC NS Pro instance",
    "I (590) WifiBoard: Starting WiFi connection attempt",
    "I (1920) WifiStation: Found AP: NhaTro_WiFi, BSSID: 10:fe:ed:55:21:09, RSSI: -82, Channel: 11, Authmode: 3",
    "I (3150) WifiStation: WiFi disconnected, reason: 15",
    "I (3155) WifiStation: Reconnecting NhaTro_WiFi (attempt 1 / 5)",
    "W (60590) WifiBoard: WiFi connection timeout, entering config mode",
    "I (60640) WifiConfigurationAp: Access Point started with SSID Xiaozhi-7AEC",
    "E (60710) MQTT: Failed to connect to endpoint, code=-1",
    "I (60725) SystemInfo: free sram: 21400 (min: 18200) | free psram: 0 (min: 0)",
    "W (7430) AutonomousCtrl: Last reset reason: BROWNOUT (9)",
  ].join("\n");

  // =========================================================================
  // 4. APPLICATION STATE & DOM REFERENCES
  // =========================================================================
  const appState = {
    activeTab: "guide",
    hubUrl: normalizeBaseUrl(lsGet(LS_KEYS.hubUrl, DEFAULT_HUB_URL), DEFAULT_HUB_URL),
    hubTools: [],
    robotUrl: normalizeBaseUrl(lsGet(LS_KEYS.robotUrl, DEFAULT_ROBOT_URL), DEFAULT_ROBOT_URL),
    detectedIp: "",
    flashBusy: false,
    localFirmwareFile: null,
    monitorConnected: false,
    monitorPort: null,
    monitorReader: null,
    monitorAbort: null,
    monitorRawLines: [],
    diag: null,
    studio: {
      eye_style: lsGet(LS_KEYS.eyeStyle, "cozmo") || "cozmo",
      emotion: lsGet(LS_KEYS.emotion, "neutral") || "neutral",
      eye_scale: clamp(parseFloat(lsGet(LS_KEYS.eyeScale, "1.0")) || 1.0, 0.5, 2.0),
      face_only: lsGet(LS_KEYS.faceOnly, "0") === "1",
      subtitles: lsGet(LS_KEYS.subtitles, "1") !== "0",
      reflex: lsGet(LS_KEYS.reflex, "1") !== "0",
      tick: 0,
      blinkPhase: 0,
      nextBlinkTick: 28,
      targetLookX: 0,
      targetLookY: 0,
      curLookX: 0,
      curLookY: 0,
      nextSaccadeTick: 18,
    },
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function $(id) {
    return document.getElementById(id);
  }

  // =========================================================================
  // 5. NAVIGATION, DOCS TREE, TOC & CAPABILITY CHECKS
  // =========================================================================
  function switchTab(tabName) {
    appState.activeTab = tabName;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function buildDocToc(articleEl) {
    const tocList = $("docTocList");
    if (!tocList || !articleEl) return;
    tocList.innerHTML = "";
    const headings = articleEl.querySelectorAll("h2, h3");
    headings.forEach((h, idx) => {
      if (!h.id) {
        h.id = `${articleEl.id}-sec-${idx}`;
      }
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = `#${h.id}`;
      a.textContent = h.textContent.trim();
      if (h.tagName === "H3") a.className = "toc-sub";
      a.addEventListener("click", (e) => {
        e.preventDefault();
        h.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      li.appendChild(a);
      tocList.appendChild(li);
    });
  }

  function switchDoc(docId, openDocsTab = true) {
    if (openDocsTab && appState.activeTab !== "docs") {
      switchTab("docs");
    }
    let activeArticle = null;
    document.querySelectorAll(".doc-article").forEach((art) => {
      const match = art.id === `doc-${docId}`;
      art.classList.toggle("active", match);
      if (match) activeArticle = art;
    });
    document.querySelectorAll(".doc-nav-btn").forEach((btn) => {
      const match = btn.dataset.doc === docId;
      btn.classList.toggle("active", match);
      if (match) {
        const grp = btn.closest(".doc-group");
        if (grp) grp.classList.remove("collapsed");
      }
    });
    if (activeArticle) {
      buildDocToc(activeArticle);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function initDocsAndShortcuts() {
    // Collapsible doc groups
    document.querySelectorAll(".doc-group-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const grp = btn.closest(".doc-group");
        if (!grp) return;
        const collapsed = grp.classList.toggle("collapsed");
        btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      });
    });

    // Doc nav buttons
    document.querySelectorAll(".doc-nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchDoc(btn.dataset.doc, false));
    });

    // Cross-links: jump to tab or jump to specific doc page
    document.querySelectorAll("[data-jump-tab]").forEach((el) => {
      el.addEventListener("click", () => switchTab(el.dataset.jumpTab));
    });
    document.querySelectorAll("[data-jump-doc]").forEach((el) => {
      el.addEventListener("click", () => switchDoc(el.dataset.jumpDoc, true));
    });

    // Doc sidebar search filter
    const searchInput = $("docSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        const q = searchInput.value.trim().toLowerCase();
        document.querySelectorAll(".doc-group").forEach((grp) => {
          let visibleCount = 0;
          grp.querySelectorAll(".doc-nav-btn").forEach((btn) => {
            const art = $(`doc-${btn.dataset.doc}`);
            const hay = `${btn.textContent} ${art ? art.textContent : ""}`.toLowerCase();
            const show = !q || hay.includes(q);
            btn.style.display = show ? "" : "none";
            if (show) visibleCount++;
          });
          grp.style.display = visibleCount > 0 ? "" : "none";
          if (q && visibleCount > 0) grp.classList.remove("collapsed");
        });
      });
    }

    // 1-click Copy buttons for Persona prompts
    document.querySelectorAll("[data-copy-target]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const target = $(btn.dataset.copyTarget);
        if (!target) return;
        const text = target.textContent || "";
        const origLabel = btn.textContent;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
          } else {
            const ta = document.createElement("textarea");
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
          }
          btn.textContent = "✅ Đã sao chép!";
          setTimeout(() => { btn.textContent = origLabel; }, 1800);
        } catch (_) {
          btn.textContent = "⚠️ Copy thủ công";
          setTimeout(() => { btn.textContent = origLabel; }, 1800);
        }
      });
    });

    // Build initial TOC for default doc article
    const initialArt = document.querySelector(".doc-article.active");
    if (initialArt) buildDocToc(initialArt);
  }

  function updateSerialSupportUi() {
    const supported = typeof navigator !== "undefined" && "serial" in navigator;
    const badge = $("serialSupportBadge");
    if (supported) {
      badge.className = "badge ok";
      badge.innerHTML = `<span class="dot on"></span>Web Serial Sẵn sàng`;
    } else {
      badge.className = "badge warn";
      badge.innerHTML = `<span class="dot warn"></span>Không có Web Serial`;
    }
    $("flasherSerialWarn").classList.toggle("hidden", supported);
    if ($("upgradeSerialWarn")) $("upgradeSerialWarn").classList.toggle("hidden", supported);
    $("monitorSerialWarn").classList.toggle("hidden", supported);
    $("btnStartFlash").disabled = !supported;
    if ($("btnStartPcUpgrade")) $("btnStartPcUpgrade").disabled = !supported;
    $("btnMonitorConnect").disabled = !supported;
  }

  // =========================================================================
  // 6. TAB 2 — CLOUD MCP HUB STATUS & PENDING REGISTRATION (F13)
  // =========================================================================
  function renderHubTools(filterText = "") {
    const q = filterText.trim().toLowerCase();
    const listEl = $("toolsCatalogList");
    const tools = appState.hubTools.filter((t) => {
      if (!q) return true;
      return (
        String(t.name || "").toLowerCase().includes(q) ||
        String(t.description || "").toLowerCase().includes(q)
      );
    });
    if (!appState.hubTools.length) {
      listEl.innerHTML = `<div class="muted small">Chưa có danh sách công cụ từ Hub.</div>`;
      return;
    }
    if (!tools.length) {
      listEl.innerHTML = `<div class="muted small">Không tìm thấy công cụ nào khớp từ khóa "${esc(filterText)}".</div>`;
      return;
    }
    listEl.innerHTML = tools
      .map(
        (t) => `
      <div class="tool-item">
        <div class="tool-item-name">${esc(t.name)}</div>
        <div class="tool-item-desc">${esc(t.description || "")}</div>
      </div>`
      )
      .join("");
  }

  async function fetchHubStatus() {
    const base = normalizeBaseUrl($("hubUrlInput").value, DEFAULT_HUB_URL);
    appState.hubUrl = base;
    $("hubUrlInput").value = base;
    lsSet(LS_KEYS.hubUrl, base);

    const badge = $("hubLiveBadge");
    const heroBadge = $("heroHubBadge");
    badge.className = "badge neutral";
    badge.innerHTML = `<span class="dot off"></span>Đang kiểm tra...`;

    try {
      const resp = await fetch(`${base}/api/public/status`, {
        method: "GET",
        headers: { Accept: "application/json" },
      });

      if (!resp.ok) {
        let errText = `HTTP ${resp.status}`;
        if (resp.status === 404) {
          errText = "Máy chủ Hub chưa có endpoint /api/public/status (404).";
        }
        throw new Error(errText);
      }

      const data = await resp.json();
      if (!data || data.ok !== true) {
        throw new Error(data?.error || "Phản hồi trạng thái Hub không hợp lệ.");
      }

      const isOnline = String(data.status || "online").toLowerCase() === "online";
      const onlineDevs = Number(data.online_devices ?? 0);
      const totalDevs = Number(data.total_devices ?? 0);
      const toolsCount = Number(data.tools_count ?? (Array.isArray(data.tools) ? data.tools.length : 0));

      badge.className = isOnline ? "badge ok" : "badge warn";
      badge.innerHTML = `<span class="dot ${isOnline ? "on" : "warn"}"></span>${isOnline ? "Hub Trực Tuyến" : esc(data.status)}`;

      heroBadge.className = isOnline ? "badge ok" : "badge warn";
      heroBadge.innerHTML = `<span class="dot ${isOnline ? "on" : "warn"}"></span>MCP Hub: ${toolsCount} công cụ`;

      $("statHubOnline").textContent = isOnline ? "Online" : String(data.status || "Offline");
      $("statDevices").textContent = `${onlineDevs} / ${totalDevs}`;
      $("statToolsCount").textContent = String(toolsCount);
      $("statUptime").textContent = formatDuration(data.uptime_sec);
      $("hubServiceLabel").textContent = `Dịch vụ: ${data.service || "XiaoZhi VN MCP Hub"}`;

      appState.hubTools = Array.isArray(data.tools) ? data.tools : [];
      renderHubTools($("toolFilterInput").value);
      setCallout($("hubStatusMsg"), "", "");
    } catch (err) {
      badge.className = "badge err";
      badge.innerHTML = `<span class="dot err"></span>Không kết nối được`;
      heroBadge.className = "badge err";
      heroBadge.innerHTML = `<span class="dot err"></span>MCP Hub: Offline`;

      $("statHubOnline").textContent = "Offline";
      $("statDevices").textContent = "—";
      $("statToolsCount").textContent = "—";
      $("statUptime").textContent = "—";
      $("hubServiceLabel").textContent = "Dịch vụ: Không phản hồi";

      setCallout(
        $("hubStatusMsg"),
        "err",
        `<b>Không tải được trạng thái Hub:</b> ${esc(err.message || "Lỗi mạng / CORS hoặc máy chủ đang ngủ (Render Free cần ~30s đánh thức).")}`
      );
    }
  }

  function validateMcpRegistration(name, endpoint, note) {
    if (!name) {
      return "Vui lòng nhập Tên khách hàng hoặc Biệt danh Robot.";
    }
    if (name.length > 120) {
      return "Tên khách hàng / Biệt danh không được vượt quá 120 ký tự.";
    }
    if (note.length > 300) {
      return "Ghi chú không được vượt quá 300 ký tự.";
    }
    if (!endpoint) {
      return "Vui lòng dán URL Điểm cuối MCP (wss://api.xiaozhi.me/mcp/?token=...).";
    }
    if (endpoint.length > 512) {
      return "URL Điểm cuối MCP không được vượt quá 512 ký tự.";
    }
    if (/\s/.test(endpoint)) {
      return "URL Điểm cuối MCP không được chứa khoảng trắng.";
    }

    let parsed;
    try {
      parsed = new URL(endpoint);
    } catch (_) {
      return "URL Điểm cuối MCP không đúng định dạng.";
    }

    if (parsed.protocol !== "wss:" && parsed.protocol !== "ws:") {
      return "URL Điểm cuối MCP bắt buộc phải bắt đầu bằng wss:// hoặc ws://.";
    }
    if (!parsed.hostname) {
      return "URL Điểm cuối MCP thiếu tên miền máy chủ.";
    }
    const host = parsed.hostname.toLowerCase();
    if (host === "xiaozhi.me" || host.endsWith(".xiaozhi.me")) {
      const tok = parsed.searchParams.get("token");
      if (!tok || !tok.trim()) {
        return "URL thuộc xiaozhi.me bắt buộc phải có tham số ?token=... ở cuối.";
      }
    }
    return null;
  }

  async function handleMcpRegisterSubmit(ev) {
    ev.preventDefault();
    const name = $("regName").value.trim();
    const endpoint = $("regEndpoint").value.trim();
    const note = $("regNote").value.trim();
    const resultEl = $("regResult");

    const validationErr = validateMcpRegistration(name, endpoint, note);
    if (validationErr) {
      setCallout(resultEl, "err", `❌ ${esc(validationErr)}`);
      return;
    }

    const base = normalizeBaseUrl($("hubUrlInput").value, DEFAULT_HUB_URL);
    const btn = $("btnSubmitRegister");
    btn.disabled = true;
    btn.textContent = "⏳ Đang gửi yêu cầu...";

    try {
      const resp = await fetch(`${base}/api/public/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint, name, note }),
      });

      let data = null;
      try {
        data = await resp.json();
      } catch (_) {
        data = null;
      }

      if (resp.status === 429) {
        setCallout(
          resultEl,
          "warn",
          `⏳ <b>Hàng chờ hoặc giới hạn gửi đang đầy (HTTP 429):</b> ${esc(data?.error || "Vui lòng đợi vài phút rồi thử lại hoặc liên hệ trực tiếp chủ shop.")}`
        );
        return;
      }

      if (resp.status === 400 || (!resp.ok && resp.status !== 200)) {
        setCallout(
          resultEl,
          "err",
          `❌ <b>Không thể gửi yêu cầu (HTTP ${resp.status}):</b> ${esc(data?.error || "Dữ liệu không hợp lệ hoặc máy chủ chưa hỗ trợ /api/public/register.")}`
        );
        return;
      }

      if (data && data.status === "already_active") {
        setCallout(
          resultEl,
          "info",
          `ℹ️ <b>${esc(data.message || "Thiết bị này đã được kích hoạt trước đó.")}</b> Bạn có thể nói chuyện với robot ngay mà không cần gửi lại.`
        );
        return;
      }

      if (data && data.ok && data.status === "pending") {
        const reqId = data.request_id ? `<code>${esc(data.request_id)}</code>` : "—";
        setCallout(
          resultEl,
          "ok",
          `✅ <b>${esc(data.message || "Đã gửi yêu cầu kích hoạt thành công!")}</b><br />Mã theo dõi (Request ID): ${reqId}`
        );
        $("regEndpoint").value = "";
        return;
      }

      setCallout(resultEl, "err", `❌ ${esc(data?.error || "Phản hồi không xác định từ Cloud MCP Hub.")}`);
    } catch (err) {
      setCallout(
        resultEl,
        "err",
        `❌ <b>Lỗi kết nối tới MCP Hub:</b> ${esc(err.message || "Không thể kết nối máy chủ.")}`
      );
    } finally {
      btn.disabled = false;
      btn.textContent = "📨 Gửi yêu cầu kích hoạt";
    }
  }

  // =========================================================================
  // 7. TAB 3 — WEB FLASHER (LAZY ESPTOOL-JS@0.6.1 UINT8ARRAY, F14)
  // =========================================================================
  function appendFlashLog(text, cls = "") {
    const term = $("flashTerminal");
    const div = document.createElement("div");
    if (cls) div.className = cls;
    div.textContent = text;
    term.appendChild(div);
    term.scrollTop = term.scrollHeight;
  }

  function updateFlashProgress(pct, written = 0, total = 0) {
    const safePct = clamp(Math.round(pct), 0, 100);
    $("flashProgressBar").style.width = `${safePct}%`;
    $("flashProgressPct").textContent = `${safePct}%`;
    if (total > 0) {
      const mbDone = (written / (1024 * 1024)).toFixed(2);
      const mbTotal = (total / (1024 * 1024)).toFixed(2);
      $("flashProgressLabel").textContent = `Đang nạp vào Flash: ${mbDone} / ${mbTotal} MB`;
    }
  }

  async function importEsptoolJs() {
    try {
      return await import("https://cdn.jsdelivr.net/npm/esptool-js@0.6.1/bundle.js");
    } catch (primaryErr) {
      appendFlashLog(
        `[CDN] Tải esptool-js từ jsDelivr thất bại (${primaryErr.message}), thử unpkg...`,
        "line-warn"
      );
      return await import("https://unpkg.com/esptool-js@0.6.1/bundle.js");
    }
  }

  async function checkDefaultFirmwareAvailability() {
    const statusEl = $("defaultBinStatus");
    statusEl.textContent = "Đang kiểm tra ./firmware/xiaozhi-robot-cloud-16mb.bin...";
    try {
      const resp = await fetch(DEFAULT_FIRMWARE_URL, { method: "HEAD" });
      if (resp.ok) {
        const len = Number(resp.headers.get("content-length") || 0);
        const sizeStr = len > 0 ? ` (${(len / (1024 * 1024)).toFixed(2)} MB)` : "";
        statusEl.textContent = `✅ Đã sẵn sàng${sizeStr}.`;
      } else if (resp.status === 404) {
        statusEl.textContent = "⚠️ Chưa có file trên máy chủ (404). Hãy dùng tùy chọn nạp file .bin từ máy tính.";
      } else {
        statusEl.textContent = `⚠️ Máy chủ trả về HTTP ${resp.status}.`;
      }
    } catch (err) {
      statusEl.textContent = `⚠️ Không kiểm tra được file mặc định (${err.message}).`;
    }
  }

  async function loadFirmwarePayload() {
    const mode = $("flashSourceMode").value;
    if (mode === "local") {
      const file = appState.localFirmwareFile;
      if (!file) {
        throw new Error("Bạn chưa chọn file .bin từ máy tính.");
      }
      appendFlashLog(`[FILE] Đọc tệp nội bộ: ${file.name} (${file.size} bytes)...`, "line-info");
      const buf = await file.arrayBuffer();
      return new Uint8Array(buf);
    }

    appendFlashLog(`[HTTP] Đang tải ${DEFAULT_FIRMWARE_URL}...`, "line-info");
    const resp = await fetch(DEFAULT_FIRMWARE_URL);
    if (!resp.ok) {
      if (resp.status === 404) {
        throw new Error(
          "Không tìm thấy ./firmware/xiaozhi-robot-cloud-16mb.bin (404). Vui lòng chuyển sang chế độ 'Chọn file .bin thủ công từ máy tính'."
        );
      }
      throw new Error(`Tải firmware thất bại (HTTP ${resp.status}).`);
    }
    const buf = await resp.arrayBuffer();
    return new Uint8Array(buf);
  }

  async function startWebFlash() {
    if (!("serial" in navigator)) {
      setCallout($("flashStatusBanner"), "err", "❌ Trình duyệt không hỗ trợ Web Serial API.");
      return;
    }
    if (appState.flashBusy) return;

    appState.flashBusy = true;
    const btn = $("btnStartFlash");
    btn.disabled = true;
    setCallout($("flashStatusBanner"), "", "");
    $("flashTerminal").textContent = "";
    updateFlashProgress(0);
    $("flashProgressLabel").textContent = "Đang chuẩn bị...";

    let transport = null;
    try {
      // Single-port exclusivity: release Web Monitor serial connection if active
      if (appState.monitorConnected) {
        appendFlashLog("[SERIAL] Tự động ngắt Web Monitor để nhường cổng COM cho Web Flasher...", "line-warn");
        await disconnectMonitor();
      }

      const firmwareData = await loadFirmwarePayload();
      if (!(firmwareData instanceof Uint8Array) || firmwareData.byteLength < 1024) {
        throw new Error("Dữ liệu file .bin không hợp lệ hoặc quá nhỏ.");
      }
      appendFlashLog(`[BIN] Sẵn sàng ${firmwareData.byteLength.toLocaleString("vi-VN")} bytes (Uint8Array).`, "line-ok");

      appendFlashLog("[LIB] Đang nạp module esptool-js@0.6.1...", "line-info");
      const esptoolMod = await importEsptoolJs();
      const ESPLoader = esptoolMod.ESPLoader;
      const Transport = esptoolMod.Transport;
      if (!ESPLoader || !Transport) {
        throw new Error("Module esptool-js thiếu ESPLoader/Transport.");
      }

      $("flashProgressLabel").textContent = "Vui lòng chọn cổng COM (CH343 / ESP32-S3) trên hộp thoại...";
      const port = await navigator.serial.requestPort();
      transport = new Transport(port, true);

      const baudrate = parseInt($("flashBaudSelect").value, 10) || 460800;
      const esploader = new ESPLoader({
        transport,
        baudrate,
        terminal: {
          clean() {},
          writeLine(data) {
            appendFlashLog(String(data));
          },
          write(data) {
            const s = String(data).replace(/\r/g, "");
            if (s.trim()) appendFlashLog(s.trimEnd());
          },
        },
      });

      $("flashProgressLabel").textContent = "Đang kết nối bootloader ESP32-S3...";
      const chip = await esploader.main("default_reset");
      appendFlashLog(`[CHIP] Đã nhận diện chip: ${chip}`, "line-ok");

      $("flashProgressLabel").textContent = "Đang nạp firmware vào Flash 16MB (0x0)...";
      await esploader.writeFlash({
        fileArray: [{ data: firmwareData, address: 0x0 }],
        flashSize: "16MB",
        flashMode: "dio",
        flashFreq: "80m",
        eraseAll: false,
        compress: true,
        reportProgress: (_fileIndex, written, total) => {
          const pct = total > 0 ? Math.round((written / total) * 100) : 0;
          updateFlashProgress(pct, written, total);
        },
      });

      updateFlashProgress(100, firmwareData.byteLength, firmwareData.byteLength);
      $("flashProgressLabel").textContent = "Đang khởi động lại robot (hard_reset)...";
      await esploader.after("hard_reset");
      appendFlashLog("[DONE] Nạp firmware thành công & đã reset cứng ESP32-S3!", "line-ok");
      $("flashProgressLabel").textContent = "Hoàn tất nạp firmware (100%)";

      setCallout(
        $("flashStatusBanner"),
        "ok",
        "✅ <b>Nạp firmware thành công!</b> Robot đang khởi động lại. Nhớ kiểm tra Wi-Fi <code>Xiaozhi-XXXX</code> (do NVS <code>0x9000</code> đã được ghi mới), và nếu dùng mạch cũ chân OLED SCL 46 hãy đổi lại ở Web Robot Tab 5."
      );
    } catch (err) {
      const msg = String(err?.message || err || "Lỗi không xác định");
      appendFlashLog(`[ERROR] ${msg}`, "line-err");
      $("flashProgressLabel").textContent = "Nạp thất bại";
      const hint0x24 = /0x24|boot mode|timeout|connect/i.test(msg)
        ? "<br />Gợi ý: Nếu dùng mạch cũ OLED SCL = GPIO 46, giữ nút <b>BOOT</b> + bấm <b>RST</b> (hoặc rút tạm dây SCL) rồi thử nạp lại."
        : "";
      setCallout($("flashStatusBanner"), "err", `❌ <b>Nạp firmware thất bại:</b> ${esc(msg)}${hint0x24}`);
    } finally {
      if (transport) {
        await transport.disconnect().catch(() => {});
      }
      appState.flashBusy = false;
      btn.disabled = !("serial" in navigator);
      if ($("btnStartPcUpgrade")) $("btnStartPcUpgrade").disabled = !("serial" in navigator);
    }
  }

  // =========================================================================
  // 7B. TAB NÂNG CẤP TÍNH NĂNG — FAST APP UPGRADE (0x1d000 + 0x20000, GIỮ NVS)
  // =========================================================================
  function appendUpgradeLog(text, cls = "") {
    const term = $("upgradeTerminal");
    if (!term) return;
    const span = document.createElement("div");
    if (cls) span.className = cls;
    span.textContent = text;
    term.appendChild(span);
    term.scrollTop = term.scrollHeight;
  }

  function updateUpgradeProgress(pct, written = 0, total = 0) {
    const safePct = Math.max(0, Math.min(100, Math.round(pct)));
    if ($("upgradeProgressBar")) $("upgradeProgressBar").style.width = `${safePct}%`;
    if ($("upgradeProgressPct")) $("upgradeProgressPct").textContent = `${safePct}%`;
    if (total > 0 && $("upgradeProgressLabel")) {
      const mbDone = (written / (1024 * 1024)).toFixed(2);
      const mbTotal = (total / (1024 * 1024)).toFixed(2);
      $("upgradeProgressLabel").textContent = `Đang nạp gói nâng cấp: ${mbDone} / ${mbTotal} MB`;
    }
  }

  async function fetchBinaryUint8(url, label) {
    appendUpgradeLog(`[HTTP] Đang tải ${label} (${url})...`, "line-info");
    const resp = await fetch(url, { cache: "no-store" });
    if (!resp.ok) {
      throw new Error(`Không tải được ${label} (HTTP ${resp.status}).`);
    }
    const buf = await resp.arrayBuffer();
    return new Uint8Array(buf);
  }

  async function startPcUpgradeFlash() {
    if (!("serial" in navigator)) {
      setCallout($("upgradeStatusBanner"), "err", "Trình duyệt không hỗ trợ Web Serial API. Hãy dùng Google Chrome hoặc Microsoft Edge trên máy tính.");
      return;
    }
    if (appState.flashBusy) return;

    appState.flashBusy = true;
    const btn = $("btnStartPcUpgrade");
    btn.disabled = true;
    $("btnStartFlash").disabled = true;
    setCallout($("upgradeStatusBanner"), "", "");
    $("upgradeTerminal").textContent = "";
    updateUpgradeProgress(0);
    $("upgradeProgressLabel").textContent = "Đang chuẩn bị gói nâng cấp Điều khiển máy tính...";

    let transport = null;
    try {
      if (appState.monitorConnected) {
        appendUpgradeLog("[SERIAL] Tự động ngắt Web Monitor để nhường cổng COM...", "line-warn");
        await disconnectMonitor();
      }

      const [otaData, appData] = await Promise.all([
        fetchBinaryUint8(UPGRADE_OTA_DATA_URL, "ota_data_initial.bin"),
        fetchBinaryUint8(UPGRADE_PC_APP_URL, "xiaozhi-pc-upgrade-app.bin"),
      ]);
      if (appData.byteLength < 100000) {
        throw new Error("Tệp nâng cấp xiaozhi-pc-upgrade-app.bin không hợp lệ.");
      }
      const totalBytes = otaData.byteLength + appData.byteLength;
      appendUpgradeLog(
        `[BIN] Sẵn sàng nạp giữ NVS: ota_data (${otaData.byteLength} B @ 0x1d000) + app (${appData.byteLength.toLocaleString("vi-VN")} B @ 0x20000).`,
        "line-ok"
      );

      appendUpgradeLog("[LIB] Đang nạp module esptool-js@0.6.1...", "line-info");
      const esptoolMod = await importEsptoolJs();
      const ESPLoader = esptoolMod.ESPLoader;
      const Transport = esptoolMod.Transport;
      if (!ESPLoader || !Transport) {
        throw new Error("Module esptool-js thiếu ESPLoader/Transport.");
      }

      $("upgradeProgressLabel").textContent = "Vui lòng chọn cổng COM của robot (CH343 / ESP32-S3)...";
      const port = await navigator.serial.requestPort();
      transport = new Transport(port, true);

      const baudrate = parseInt($("upgradeBaudSelect").value, 10) || 460800;
      const esploader = new ESPLoader({
        transport,
        baudrate,
        terminal: {
          clean() {},
          writeLine(data) {
            appendUpgradeLog(String(data));
          },
          write(data) {
            const s = String(data).replace(/\r/g, "");
            if (s.trim()) appendUpgradeLog(s.trimEnd());
          },
        },
      });

      $("upgradeProgressLabel").textContent = "Đang kết nối bootloader ESP32-S3...";
      const chip = await esploader.main("default_reset");
      appendUpgradeLog(`[CHIP] Đã nhận diện chip: ${chip}`, "line-ok");

      $("upgradeProgressLabel").textContent = "Đang nạp gói nâng cấp Điều khiển máy tính (giữ nguyên Wi-Fi/NVS)...";
      await esploader.writeFlash({
        fileArray: [
          { data: otaData, address: 0x1d000 },
          { data: appData, address: 0x20000 },
        ],
        flashSize: "16MB",
        flashMode: "dio",
        flashFreq: "80m",
        eraseAll: false,
        compress: true,
        reportProgress: (fileIndex, written, total) => {
          const prevBytes = fileIndex === 1 ? otaData.byteLength : 0;
          const overallWritten = prevBytes + written;
          const pct = totalBytes > 0 ? Math.round((overallWritten / totalBytes) * 100) : 0;
          updateUpgradeProgress(pct, overallWritten, totalBytes);
        },
      });

      updateUpgradeProgress(100, totalBytes, totalBytes);
      $("upgradeProgressLabel").textContent = "Đang khởi động lại robot (hard_reset)...";
      await esploader.after("hard_reset");
      appendUpgradeLog("[DONE] Nâng cấp tính năng Điều khiển máy tính thành công! Wi-Fi và cài đặt NVS được giữ nguyên.", "line-ok");
      $("upgradeProgressLabel").textContent = "Hoàn tất nâng cấp (100%)";

      setCallout(
        $("upgradeStatusBanner"),
        "ok",
        "✅ <b>Nâng cấp thành công!</b> Robot của bạn đã có tính năng <b>Điều khiển máy tính Windows</b> (kèm chống sụt áp Brownout &amp; tự dò IP UDP) mà <b>không mất Wi-Fi hay cài đặt cũ</b>. Tiếp theo, hãy tải gói <b>PC Agent Windows (.zip)</b> ở Bước 2 để chạy trên máy tính!"
      );
    } catch (err) {
      const msg = String(err?.message || err || "Lỗi không xác định");
      appendUpgradeLog(`[ERROR] ${msg}`, "line-err");
      $("upgradeProgressLabel").textContent = "Nâng cấp thất bại";
      const hint0x24 = /0x24|boot mode|timeout|connect/i.test(msg)
        ? "<br />Gợi ý: Nếu dùng mạch cũ OLED SCL = GPIO 46, giữ nút <b>BOOT</b> + bấm <b>RST</b> (hoặc rút tạm dây SCL) rồi thử lại."
        : "";
      setCallout($("upgradeStatusBanner"), "err", `❌ <b>Nâng cấp thất bại:</b> ${esc(msg)}${hint0x24}`);
    } finally {
      if (transport) {
        await transport.disconnect().catch(() => {});
      }
      appState.flashBusy = false;
      btn.disabled = !("serial" in navigator);
      $("btnStartFlash").disabled = !("serial" in navigator);
    }
  }

  // =========================================================================
  // 8. TAB 4 — WEB MONITOR & DETERMINISTIC DIAGNOSTIC ENGINE (F15)
  // =========================================================================
  function createDiagState() {
    return {
      linesParsed: 0,
      hwConfigSeen: false,
      oledSda: null,
      oledScl: null,
      tofSda: null,
      tofScl: null,
      touchMode: "",
      inmp441: {
        status: "idle",
        message: "Chờ log khởi tạo I2S RX & WakeNet...",
        channelsOk: false,
        wakeWordModel: "",
        nsPro: "",
        hardError: false,
      },
      max98357a: {
        status: "idle",
        message: "Chờ log khởi tạo AudioCodec / I2S TX...",
        codecStarted: false,
        musicReady: false,
        volume: null,
        hardError: false,
      },
      sh1106: {
        status: "idle",
        message: "Chờ kiểm tra I2C 0x3C & driver SH1106...",
        idleSda: null,
        idleScl: null,
        installed: false,
        lvglAdded: false,
        hardError: false,
      },
      vl53l0x: {
        status: "idle",
        message: "Chờ khởi tạo cảm biến Laser ToF 0x29...",
        autoConfig: "",
        hardError: false,
      },
      wifi: {
        status: "idle",
        message: "Chờ kết nối Wi-Fi & LocalWebApp...",
        ssid: "",
        rssi: null,
        ip: "",
        localWebOk: false,
        disconnectReason: null,
        apSsid: "",
      },
      system: {
        status: "idle",
        message: "Chờ thông số RAM / PSRAM / Reset...",
        freeSram: null,
        freePsram: null,
        resetReason: "",
        brownout: false,
        bootMode0x24: false,
      },
      cloud: {
        status: "idle",
        message: "Chờ OTA / kích hoạt / kết nối xiaozhi.me...",
      },
    };
  }

  function stripAnsi(line) {
    // eslint-disable-next-line no-control-regex
    return String(line || "").replace(/\x1b\[[0-9;]*m/g, "").trimEnd();
  }

  function processDiagLine(st, rawLine) {
    const line = stripAnsi(rawLine);
    if (!line) return;
    st.linesParsed += 1;

    // 1. HW Config
    let m = line.match(
      /CompactWifiBoard:\s*HW Config:\s*M=\(([^)]+)\)\s*Lamp=(-?\d+)\s*Touch=(-?\d+)\(([^)]+)\)\s*OLED=\((-?\d+),(-?\d+)\)\s*ToF=\((-?\d+),(-?\d+)\)/
    );
    if (m) {
      st.hwConfigSeen = true;
      st.touchMode = m[4];
      st.oledSda = Number(m[5]);
      st.oledScl = Number(m[6]);
      st.tofSda = Number(m[7]);
      st.tofScl = Number(m[8]);
      if (st.oledScl === 46 && st.system.status === "idle") {
        st.system.status = "warn";
        st.system.message = "Đang dùng GPIO 46 cho OLED SCL (mạch cũ) — lưu ý strapping pin khi nạp USB.";
      }
    }

    // 2. Boot Mode 0x24 trap
    if (/boot:0x24\b/i.test(line) || /Wrong boot mode/i.test(line) || /waiting for download/i.test(line)) {
      st.system.bootMode0x24 = true;
      st.system.status = "error";
      st.system.message =
        "Lỗi Strapping Pin (boot:0x24)! Chân GPIO 46 đang bị kéo lên cao khi khởi động (rút tạm dây OLED SCL hoặc chuyển sang GPIO 8).";
    }

    // 3. Brownout / Reset reason
    if (/Brownout detector was triggered/i.test(line)) {
      st.system.brownout = true;
      st.system.status = "error";
      st.system.message =
        "Sụt áp nguồn (BROWNOUT)! Kiểm tra pin 18350 / mạch sạc 5V 2A / dây nguồn cấp cho L298N.";
    }
    m = line.match(
      /AutonomousCtrl:\s*Last reset reason:\s*(BROWNOUT|PANIC|INT_WDT|TASK_WDT|WDT|POWERON|SOFTWARE|DEEPSLEEP|OTHER)\s*\((\d+)\)/
    );
    if (m) {
      st.system.resetReason = `${m[1]} (${m[2]})`;
      if (m[1] === "BROWNOUT") {
        st.system.brownout = true;
        st.system.status = "error";
        st.system.message = `Sụt áp nguồn (${st.system.resetReason})! Kiểm tra pin 18350 / mạch tăng áp 5V 2A / dây nguồn L298N.`;
      } else if (["PANIC", "INT_WDT", "TASK_WDT", "WDT"].includes(m[1])) {
        st.system.status = "error";
        st.system.message = `Robot từng reset bất thường do ${st.system.resetReason}.`;
      } else if (st.system.status === "idle") {
        st.system.status = "ok";
        st.system.message = `Reset gần nhất: ${st.system.resetReason}`;
      }
    }

    // 4. SystemInfo (SRAM / PSRAM)
    m = line.match(/SystemInfo:\s*free sram:\s*(\d+)\s*\(min:\s*(\d+)\)\s*\|\s*free psram:\s*(\d+)\s*\(min:\s*(\d+)\)/);
    if (m) {
      st.system.freeSram = Number(m[1]);
      st.system.freePsram = Number(m[3]);
      if (st.system.freePsram === 0) {
        st.system.status = "error";
        st.system.message =
          "PSRAM = 0 bytes! Firmware sai cấu hình Octal PSRAM hoặc lỗi chip N16R8." +
          (st.system.brownout ? " Kèm lỗi sụt áp BROWNOUT." : "") +
          (st.system.bootMode0x24 ? " Phát hiện boot:0x24." : "");
      } else if (st.system.freeSram < 25000 && st.system.status !== "error") {
        st.system.status = "warn";
        st.system.message = `SRAM thấp (${st.system.freeSram} bytes), PSRAM ${(st.system.freePsram / 1048576).toFixed(2)} MB.`;
      } else if (st.system.status !== "error") {
        st.system.status = st.oledScl === 46 ? "warn" : "ok";
        const sramKb = Math.round(st.system.freeSram / 1024);
        const psramMb = (st.system.freePsram / (1024 * 1024)).toFixed(2);
        st.system.message = `SRAM trống ~${sramKb} KB • PSRAM trống ${psramMb} MB${
          st.system.resetReason ? ` • Reset: ${st.system.resetReason}` : ""
        }${st.oledScl === 46 ? " • Lưu ý OLED SCL=46" : ""}`;
      }
    }

    // 5. INMP441 (Mic + WakeNet + NS Pro)
    if (/NoAudioCodec:\s*(Simplex|Duplex)\s*channels created/.test(line)) {
      st.inmp441.channelsOk = true;
      if (!st.inmp441.hardError && st.inmp441.status === "idle") {
        st.inmp441.status = "ok";
        st.inmp441.message = "Đã tạo kênh I2S Simplex; chờ WakeNet & NS Pro...";
      }
      if (!st.max98357a.hardError && st.max98357a.status === "idle") {
        st.max98357a.status = "ok";
        st.max98357a.message = "Đã tạo kênh I2S TX 24kHz...";
      }
    }
    m = line.match(/AfeWakeWord:\s*Model\s+(\d+):\s*(\S+)/);
    if (m) {
      st.inmp441.wakeWordModel = m[2];
    }
    if (/AfeAudioProcessor:\s*WebRTC NS Pro noise suppressor initialized/.test(line)) {
      st.inmp441.nsPro = "active";
    }
    if (/AfeAudioProcessor:\s*Failed to create WebRTC NS Pro instance/.test(line)) {
      st.inmp441.nsPro = "failed";
      if (!st.inmp441.hardError) {
        st.inmp441.status = "warn";
        st.inmp441.message = "Không khởi tạo được bộ lọc ồn WebRTC NS Pro (mic vẫn chạy không lọc tầng 2).";
      }
    }
    if (
      /AfeWakeWord:\s*Audio detection task started/.test(line) ||
      /AfeAudioProcessor:\s*Audio communication task started/.test(line)
    ) {
      if (!st.inmp441.hardError) {
        st.inmp441.status = st.inmp441.nsPro === "failed" ? "warn" : "ok";
        st.inmp441.message = `INMP441 I2S RX + WakeNet (${st.inmp441.wakeWordModel || "wn9_hilili_tts"}) + NS Pro hoạt động.`;
      }
    }
    m = line.match(/Application:\s*Wake word detected:\s*(.+)/);
    if (m && !st.inmp441.hardError) {
      st.inmp441.status = "ok";
      st.inmp441.message = `Đã thu được từ khóa đánh thức: ${m[1]}`;
    }
    if (
      /AfeWakeWord:\s*Failed to initialize wakenet model/.test(line) ||
      /AudioService:\s*Failed to create (?:audio encoder|input resampler),\s*error code:\s*(-?\d+)/.test(line) ||
      /NoAudioCodec:\s*Read Failed!/.test(line) ||
      /AfeAudioProcessor:\s*Device AEC is not supported/.test(line)
    ) {
      st.inmp441.hardError = true;
      st.inmp441.status = "error";
      st.inmp441.message =
        "Lỗi WakeNet / I2S RX INMP441! Kiểm tra dây INMP441 (WS=4, SCK=5, SD=6, VDD=3.3V, L/R=GND) hoặc phân vùng assets 0xa00000.";
    }

    // 6. MAX98357A (Speaker + Codec + MusicPlayer)
    if (/AudioCodec:\s*Audio codec started/.test(line)) {
      st.max98357a.codecStarted = true;
      if (!st.max98357a.hardError) {
        st.max98357a.status = "ok";
        st.max98357a.message = "MAX98357A I2S TX & AudioCodec đã khởi động.";
      }
    }
    m = line.match(/AudioCodec:\s*Set output volume to (\d+)/);
    if (m) {
      st.max98357a.volume = Number(m[1]);
      if (!st.max98357a.hardError) {
        st.max98357a.status = "ok";
        st.max98357a.message = `MAX98357A I2S TX sẵn sàng (Âm lượng ${st.max98357a.volume}%${
          st.max98357a.musicReady ? ", ZingMP3 OK" : ""
        }).`;
      }
    }
    if (/MusicPlayer:\s*On-device streaming MusicPlayer initialized/.test(line)) {
      st.max98357a.musicReady = true;
      if (!st.max98357a.hardError && st.max98357a.codecStarted) {
        st.max98357a.status = "ok";
        st.max98357a.message = `MAX98357A I2S TX & ZingMP3 MP3 Decoder sẵn sàng${
          st.max98357a.volume !== null ? ` (${st.max98357a.volume}%)` : ""
        }.`;
      }
    }
    m = line.match(/AudioCodec:\s*Output volume value \((\d+)\) is too small/);
    if (m && !st.max98357a.hardError) {
      st.max98357a.status = "warn";
      st.max98357a.message = `Âm lượng loa quá nhỏ (${m[1]}%), đã tự nâng lên mức tối thiểu.`;
    }
    if (/MusicPlayer:\s*Song lookup failed/.test(line) && !st.max98357a.hardError) {
      st.max98357a.status = "warn";
      st.max98357a.message = "Không tìm thấy bài hát ZingMP3 vừa yêu cầu.";
    }
    m = line.match(/AudioService:\s*Failed to create (?:audio decoder|output resampler),\s*error code:\s*(-?\d+)/);
    if (m || /MusicPlayer:\s*(?:Unexpected MP3 HTTP status \d+|Failed to open MP3 stream)/.test(line)) {
      st.max98357a.hardError = true;
      st.max98357a.status = "error";
      st.max98357a.message = `Lỗi bộ giải mã âm thanh / luồng MP3${m ? ` (mã ${m[1]})` : ""}.`;
    }

    // 7. SH1106 (OLED 128x64 I2C 0x3C)
    m = line.match(/CompactWifiBoard:\s*OLED I2C idle check:\s*SDA\(GPIO(\d+)\)=([01]),\s*SCL\(GPIO(\d+)\)=([01])/);
    if (m) {
      st.sh1106.idleSda = Number(m[2]);
      st.sh1106.idleScl = Number(m[4]);
      if (st.sh1106.idleSda === 0 || st.sh1106.idleScl === 0) {
        st.sh1106.hardError = true;
        st.sh1106.status = "error";
        st.sh1106.message = `Bus I2C OLED bị kéo xuống 0 (SDA=${m[2]}, SCL=${m[4]} trên GPIO ${m[1]}/${m[3]})! Kiểm tra chập dây hoặc quên tháo dây nối tạm 46-GND.`;
      }
    }
    if (/CompactWifiBoard:\s*OLED driver installed/.test(line)) {
      st.sh1106.installed = true;
      if (!st.sh1106.hardError) {
        st.sh1106.status = "ok";
        st.sh1106.message = "Driver OLED SH1106 đã cài đặt, chờ LVGL...";
      }
    }
    if (/OledDisplay:\s*Adding OLED display/.test(line)) {
      st.sh1106.lvglAdded = true;
      if (!st.sh1106.hardError) {
        st.sh1106.status = "ok";
        st.sh1106.message = `SH1106 128×64 @ 0x3C khởi tạo thành công (SDA=${st.oledSda ?? 9}, SCL=${st.oledScl ?? 8}).`;
      }
    }
    m = line.match(/lcd_panel\.sh1106:\s*SH1106 I2C draw error \(([^)]+)\),\s*consec=(\d+)/);
    if (m && !st.sh1106.hardError) {
      st.sh1106.status = "warn";
      st.sh1106.message = `Nhiễu I2C SH1106 (${m[1]}, consec=${m[2]}) — driver đang tự phục hồi bus.`;
    } else if (
      (/CompactWifiBoard:\s*First OLED init failed, resetting I2C bus/.test(line) ||
        /lcd_panel\.sh1106:\s*Recovering stuck OLED I2C bus/.test(line) ||
        /Display:\s*Failed to lock display within (\d+)ms/.test(line)) &&
      !st.sh1106.hardError
    ) {
      st.sh1106.status = "warn";
      st.sh1106.message = "Bus I2C OLED có nhiễu/khựng — driver đang thử phục hồi.";
    }
    if (/lcd_panel\.sh1106:\s*OLED I2C bus recovered successfully/.test(line)) {
      st.sh1106.hardError = false;
      st.sh1106.status = "ok";
      st.sh1106.message = "Bus I2C SH1106 đã tự phục hồi thành công.";
    }
    if (
      /CompactWifiBoard:\s*Failed to initialize display/.test(line) ||
      /OledDisplay:\s*Failed to add display/.test(line)
    ) {
      st.sh1106.hardError = true;
      st.sh1106.status = "error";
      const extra =
        st.sh1106.idleScl === 0 ? " (Phát hiện SCL=0 khi kiểm tra rảnh)" : "";
      st.sh1106.message = `Không tìm thấy OLED SH1106 tại 0x3C${extra}! Kiểm tra SDA/SCL (GPIO ${st.oledSda ?? 9} & ${st.oledScl ?? 8}), nguồn 3.3V.`;
    }

    // 8. VL53L0X (Laser ToF 0x29)
    m = line.match(/VL53L0X:\s*VL53L0X initialized in CONTINUOUS mode on SDA=(\d+),\s*SCL=(\d+)/);
    if (m) {
      st.vl53l0x.hardError = false;
      st.vl53l0x.status = "ok";
      st.vl53l0x.message = `VL53L0X @ 0x29 (SDA=${m[1]}, SCL=${m[2]}) chế độ 50Hz sẵn sàng.`;
    }
    m = line.match(/AutonomousCtrl:\s*Loaded Autonomous Config:\s*x=(\d+) mm,\s*a=(\d+) mm,\s*b=(\d+) mm,\s*speed=(\d+)%/);
    if (m) {
      st.vl53l0x.autoConfig = `x=${m[1]}mm, a=${m[2]}mm, b=${m[3]}mm, speed=${m[4]}%`;
      if (st.vl53l0x.status === "ok") {
        st.vl53l0x.message = `VL53L0X @ 0x29 sẵn sàng (${st.vl53l0x.autoConfig}).`;
      }
    }
    m = line.match(/VL53L0X:\s*(?:VL53L0X not detected at 0x29|Failed to create I2C bus 1) on SDA=(\d+),\s*SCL=(\d+)/);
    if (
      m ||
      /VL53L0X:\s*VL53L0X register init failed/.test(line) ||
      /AutonomousCtrl:\s*Loi:\s*Chua thay VL53L0X!/.test(line)
    ) {
      st.vl53l0x.hardError = true;
      st.vl53l0x.status = "error";
      st.vl53l0x.message = m
        ? `Không nhận cảm biến VL53L0X tại 0x29 (SDA=${m[1]}, SCL=${m[2]}). Kiểm tra dây 4 chân VIN/GND/SDA/SCL.`
        : "Lỗi cảm biến VL53L0X! Kiểm tra kết nối I2C 0x29.";
    }

    // 9. Wi-Fi & LocalWebApp
    m = line.match(/WifiStation:\s*Found AP:\s*(.+?),\s*BSSID:\s*([0-9a-f:]+),\s*RSSI:\s*(-?\d+)/i);
    if (m) {
      st.wifi.ssid = m[1];
      st.wifi.rssi = Number(m[3]);
      if (st.wifi.rssi < -78 && st.wifi.status === "idle") {
        st.wifi.status = "warn";
        st.wifi.message = `Tín hiệu Wi-Fi "${m[1]}" yếu (${m[3]} dBm).`;
      }
    }
    m = line.match(/WifiStation:\s*Got IP:\s*(\d+\.\d+\.\d+\.\d+)/);
    if (m) {
      st.wifi.ip = m[1];
      st.wifi.status = "ok";
      st.wifi.message = `Đã nhận IP ${m[1]}${st.wifi.ssid ? ` (${st.wifi.ssid})` : ""}.`;
    }
    m = line.match(/WifiBoard:\s*Connected to WiFi:\s*(.+)/);
    if (m) {
      st.wifi.ssid = m[1];
      st.wifi.status = "ok";
      st.wifi.message = `Đã kết nối Wi-Fi "${m[1]}"${st.wifi.ip ? ` — IP: ${st.wifi.ip}` : ""}.`;
    }
    m = line.match(/LocalWebApp:\s*Local Control App started:\s*http:\/\/robot\.local\s*\|\s*http:\/\/(\d+\.\d+\.\d+\.\d+)/);
    if (m) {
      st.wifi.ip = m[1];
      st.wifi.localWebOk = true;
      st.wifi.status = "ok";
      st.wifi.message = `Wi-Fi OK (${st.wifi.ssid || "STA"}) • LocalWebApp: http://robot.local | http://${m[1]}`;
    }
    m = line.match(/WifiStation:\s*WiFi disconnected,\s*reason:\s*(\d+)/);
    if (m) {
      st.wifi.disconnectReason = Number(m[1]);
      st.wifi.status = "warn";
      const hint =
        st.wifi.disconnectReason === 15 || st.wifi.disconnectReason === 202
          ? " (sai mật khẩu / lỗi xác thực)"
          : st.wifi.disconnectReason === 201
            ? " (không tìm thấy mạng Wi-Fi)"
            : "";
      st.wifi.message = `Mất kết nối Wi-Fi (reason: ${m[1]})${hint}.`;
    } else if (/WifiBoard:\s*WiFi disconnected$/.test(line) && !st.wifi.ip) {
      st.wifi.status = "warn";
      st.wifi.message = "Wi-Fi bị ngắt kết nối.";
    }
    m = line.match(/WifiConfigurationAp:\s*Access Point started with SSID (\S+)/);
    if (m) {
      st.wifi.apSsid = m[1];
      st.wifi.status = "warn";
      st.wifi.message = `Robot đang phát Wi-Fi cấu hình ${m[1]}${
        st.wifi.disconnectReason !== null ? ` (disconnect reason: ${st.wifi.disconnectReason})` : ""
      } — kết nối vào SSID này và mở 192.168.4.1.`;
    } else if (/WifiBoard:\s*WiFi connection timeout, entering config mode/.test(line)) {
      st.wifi.status = "warn";
      st.wifi.message = `Quá thời gian kết nối Wi-Fi${
        st.wifi.disconnectReason !== null ? ` (reason: ${st.wifi.disconnectReason})` : ""
      } — đang vào chế độ phát AP cấu hình.`;
    }
    if (/LocalWebApp:\s*Failed to start local HTTP server/.test(line)) {
      st.wifi.status = "error";
      st.wifi.message = "Không khởi động được LocalWebApp trên cổng 80.";
    }

    // 10. Cloud / OTA / MQTT / WS
    if (
      /Application:\s*Activation done/.test(line) ||
      /Ota:\s*Activation successful/.test(line) ||
      /MQTT:\s*Connected to endpoint/.test(line) ||
      /WS:\s*Session ID:\s*(\S+)/.test(line)
    ) {
      st.cloud.status = "ok";
      st.cloud.message = "Kết nối & kích hoạt Cloud xiaozhi.me thành công.";
    }
    if (
      /Ota:\s*Failed to (?:open HTTP connection|check version|activate)/.test(line) ||
      /(?:MQTT|WS):\s*Failed to connect to (?:endpoint|websocket server),\s*code=(-?\d+)/.test(line) ||
      /Application:\s*Too many retries, exit version check/.test(line)
    ) {
      st.cloud.status = "error";
      st.cloud.message = "Không kết nối được xiaozhi.me (kiểm tra Internet / DNS / mã kích hoạt).";
    }
  }

  function parseSerialLog(text) {
    const st = createDiagState();
    const lines = String(text || "").split(/\r?\n/);
    for (const ln of lines) {
      processDiagLine(st, ln);
    }
    return st;
  }

  function statusLabel(status) {
    if (status === "ok") return { cls: "ok", text: "OK" };
    if (status === "warn") return { cls: "warn", text: "CẢNH BÁO" };
    if (status === "error") return { cls: "err", text: "LỖI" };
    return { cls: "neutral", text: "CHỜ LOG" };
  }

  function renderDiagnostics() {
    const st = appState.diag || createDiagState();
    const cards = [
      { id: "inmp441", title: "🎙️ INMP441 (Mic I2S RX)", data: st.inmp441 },
      { id: "max98357a", title: "🔊 MAX98357A (Loa I2S TX)", data: st.max98357a },
      { id: "sh1106", title: "🖥️ SH1106 (OLED 0x3C)", data: st.sh1106 },
      { id: "vl53l0x", title: "📏 VL53L0X (Laser ToF 0x29)", data: st.vl53l0x },
      { id: "wifi", title: "📶 Wi-Fi & LocalWebApp", data: st.wifi },
      { id: "system", title: "🧠 RAM / PSRAM / Nguồn", data: st.system },
      { id: "cloud", title: "☁️ Cloud xiaozhi.me / OTA", data: st.cloud },
    ];

    $("diagCards").innerHTML = cards
      .map((c) => {
        const badge = statusLabel(c.data.status);
        return `
          <div class="diag-card state-${esc(c.data.status)}" data-diag="${esc(c.id)}" data-status="${esc(c.data.status)}">
            <div class="diag-head">
              <span class="diag-title">${c.title}</span>
              <span class="badge ${badge.cls}">${badge.text}</span>
            </div>
            <div class="diag-msg">${esc(c.data.message)}</div>
          </div>`;
      })
      .join("");

    // Extracted IP callout
    const ipCallout = $("monitorIpCallout");
    if (st.wifi.ip) {
      appState.detectedIp = st.wifi.ip;
      $("detectedIpText").textContent = `http://${st.wifi.ip}`;
      $("detectedSclText").textContent = st.oledScl !== null ? ` • OLED SCL = GPIO ${st.oledScl}` : "";
      ipCallout.classList.remove("hidden");

      const presetBtn = $("btnPresetDetectedIp");
      presetBtn.textContent = st.wifi.ip;
      presetBtn.classList.remove("hidden");
    } else {
      ipCallout.classList.add("hidden");
    }
  }

  function appendMonitorLine(rawLine) {
    const clean = stripAnsi(rawLine);
    if (!clean) return;
    appState.monitorRawLines.push(clean);
    if (appState.monitorRawLines.length > 2000) {
      appState.monitorRawLines.shift();
    }

    if (!appState.diag) appState.diag = createDiagState();
    processDiagLine(appState.diag, clean);

    const term = $("monitorTerminal");
    const div = document.createElement("div");
    if (/^E\s*\(|Failed|Brownout|boot:0x24|Wrong boot mode/i.test(clean)) {
      div.className = "line-err";
    } else if (/^W\s*\(|disconnected|timeout|not detected/i.test(clean)) {
      div.className = "line-warn";
    } else if (/Got IP:|Local Control App started|Activation done|OLED driver installed|VL53L0X initialized|Audio detection task started/i.test(clean)) {
      div.className = "line-ok";
    }
    div.textContent = clean;
    term.appendChild(div);
    if (term.childElementCount > 1500) {
      term.removeChild(term.firstChild);
    }
    if ($("chkMonitorAutoScroll").checked) {
      term.scrollTop = term.scrollHeight;
    }
  }

  function runLogReplayOrPaste(logText, sourceLabel) {
    appState.monitorRawLines = [];
    appState.diag = createDiagState();
    const term = $("monitorTerminal");
    term.textContent = "";
    appendMonitorLine(`=== ${sourceLabel} ===`);
    for (const line of String(logText || "").split(/\r?\n/)) {
      appendMonitorLine(line);
    }
    renderDiagnostics();
  }

  async function connectMonitor() {
    if (!("serial" in navigator)) return;
    if (appState.flashBusy) {
      alert("Web Flasher đang nạp firmware, vui lòng chờ nạp xong.");
      return;
    }
    if (appState.monitorConnected) return;

    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      appState.monitorPort = port;
      appState.monitorConnected = true;

      $("btnMonitorConnect").classList.add("hidden");
      $("btnMonitorDisconnect").classList.remove("hidden");
      $("monitorConnBadge").className = "badge ok";
      $("monitorConnBadge").innerHTML = `<span class="dot on"></span>Đang đọc 115200 bps`;

      if (!appState.diag) appState.diag = createDiagState();
      if ($("monitorTerminal").textContent.includes("Sẵn sàng nhận dữ liệu")) {
        $("monitorTerminal").textContent = "";
      }
      appendMonitorLine("=== Đã kết nối Serial Monitor 115200 bps ===");

      const decoder = new TextDecoderStream();
      const abortController = new AbortController();
      appState.monitorAbort = abortController;
      const pipeDone = port.readable.pipeTo(decoder.writable, { signal: abortController.signal }).catch(() => {});
      const reader = decoder.readable.getReader();
      appState.monitorReader = reader;

      let buffer = "";
      while (appState.monitorConnected) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          buffer += value;
          const parts = buffer.split(/\r?\n/);
          buffer = parts.pop() || "";
          for (const part of parts) {
            appendMonitorLine(part);
          }
          renderDiagnostics();
        }
      }
      if (buffer.trim()) {
        appendMonitorLine(buffer);
        renderDiagnostics();
      }
      await pipeDone;
    } catch (err) {
      if (err?.name !== "NotFoundError") {
        appendMonitorLine(`E (0) WebMonitor: Lỗi Serial - ${err?.message || err}`);
        renderDiagnostics();
      }
      await disconnectMonitor();
    }
  }

  async function disconnectMonitor() {
    appState.monitorConnected = false;
    try {
      if (appState.monitorReader) {
        await appState.monitorReader.cancel().catch(() => {});
        appState.monitorReader.releaseLock();
      }
    } catch (_) {}
    appState.monitorReader = null;

    try {
      if (appState.monitorAbort) {
        appState.monitorAbort.abort();
      }
    } catch (_) {}
    appState.monitorAbort = null;

    try {
      if (appState.monitorPort) {
        await appState.monitorPort.close().catch(() => {});
      }
    } catch (_) {}
    appState.monitorPort = null;

    $("btnMonitorConnect").classList.remove("hidden");
    $("btnMonitorDisconnect").classList.add("hidden");
    $("monitorConnBadge").className = "badge neutral";
    $("monitorConnBadge").innerHTML = `<span class="dot off"></span>Chưa kết nối Serial`;
  }

  function downloadMonitorLog() {
    const content = appState.monitorRawLines.join("\n") || $("monitorTerminal").textContent || "";
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `xiaozhi-serial-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // =========================================================================
  // 9. TAB 5 — 128x64 OLED CANVAS RENDERER (5 STYLES x 49 EXPRESSIONS, F16)
  // =========================================================================
  const OLED_W = 128;
  const OLED_H = 64;
  const eyeBuf = new Uint8Array(OLED_W * OLED_H);
  let oledImageData = null;

  // Compact 5x7 font subset for Top Bar & Subtitle preview
  const MINI_FONT_5X7 = {
    " ": [0x00, 0x00, 0x00, 0x00, 0x00],
    "!": [0x00, 0x00, 0x5f, 0x00, 0x00],
    ",": [0x00, 0x50, 0x30, 0x00, 0x00],
    ".": [0x00, 0x60, 0x60, 0x00, 0x00],
    "A": [0x7e, 0x11, 0x11, 0x11, 0x7e],
    "C": [0x3e, 0x41, 0x41, 0x41, 0x22],
    "H": [0x7f, 0x08, 0x08, 0x08, 0x7f],
    "I": [0x00, 0x41, 0x7f, 0x41, 0x00],
    "L": [0x7f, 0x40, 0x40, 0x40, 0x40],
    "N": [0x7f, 0x04, 0x08, 0x10, 0x7f],
    "O": [0x3e, 0x41, 0x41, 0x41, 0x3e],
    "T": [0x01, 0x01, 0x7f, 0x01, 0x01],
    "X": [0x63, 0x14, 0x08, 0x14, 0x63],
    "Z": [0x61, 0x51, 0x49, 0x45, 0x43],
    "a": [0x20, 0x54, 0x54, 0x54, 0x78],
    "c": [0x38, 0x44, 0x44, 0x44, 0x20],
    "h": [0x7f, 0x08, 0x04, 0x04, 0x78],
    "i": [0x00, 0x44, 0x7d, 0x40, 0x00],
    "l": [0x00, 0x41, 0x7f, 0x40, 0x00],
    "n": [0x7c, 0x08, 0x04, 0x04, 0x78],
    "o": [0x38, 0x44, 0x44, 0x44, 0x38],
    "t": [0x04, 0x3f, 0x44, 0x40, 0x20],
    "x": [0x44, 0x28, 0x10, 0x28, 0x44],
  };

  function putPx(buf, bw, bh, x, y, c) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix >= 0 && ix < bw && iy >= 0 && iy < bh) {
      buf[iy * bw + ix] = c ? 1 : 0;
    }
  }

  function fillRect(buf, bw, bh, rx, ry, rw, rh, c) {
    const x0 = Math.max(0, Math.round(rx));
    const y0 = Math.max(0, Math.round(ry));
    const x1 = Math.min(bw, Math.round(rx + rw));
    const y1 = Math.min(bh, Math.round(ry + rh));
    const val = c ? 1 : 0;
    for (let y = y0; y < y1; y++) {
      const row = y * bw;
      for (let x = x0; x < x1; x++) buf[row + x] = val;
    }
  }

  function fillRoundedRect(buf, bw, bh, rx, ry, rw, rh, rad, c) {
    rx = Math.round(rx);
    ry = Math.round(ry);
    rw = Math.round(rw);
    rh = Math.round(rh);
    if (rw <= 0 || rh <= 0) return;
    const r = Math.min(Math.round(rad), Math.floor(rw / 2), Math.floor(rh / 2));
    if (r <= 1) {
      fillRect(buf, bw, bh, rx, ry, rw, rh, c);
      return;
    }
    const x0 = Math.max(0, rx);
    const y0 = Math.max(0, ry);
    const x1 = Math.min(bw, rx + rw);
    const y1 = Math.min(bh, ry + rh);
    const r2 = r * r;
    const val = c ? 1 : 0;
    for (let y = y0; y < y1; y++) {
      let dy = 0;
      if (y < ry + r) dy = ry + r - 1 - y;
      else if (y >= ry + rh - r) dy = y - (ry + rh - r);
      const row = y * bw;
      for (let x = x0; x < x1; x++) {
        let dx = 0;
        if (x < rx + r) dx = rx + r - 1 - x;
        else if (x >= rx + rw - r) dx = x - (rx + rw - r);
        if (dx * dx + dy * dy <= r2) buf[row + x] = val;
      }
    }
  }

  function fillCircle(buf, bw, bh, cx, cy, r, c) {
    cx = Math.round(cx);
    cy = Math.round(cy);
    r = Math.round(r);
    const r2 = r * r;
    const val = c ? 1 : 0;
    for (let y = cy - r; y <= cy + r; y++) {
      if (y < 0 || y >= bh) continue;
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || x >= bw) continue;
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) buf[y * bw + x] = val;
      }
    }
  }

  function drawLineThick(buf, bw, bh, x0, y0, x1, y1, thick, c) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0);
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    const r = Math.floor(thick / 2);
    while (true) {
      for (let oy = -r; oy <= r; oy++) {
        for (let ox = -r; ox <= r; ox++) {
          if (ox * ox + oy * oy <= r * r + 1) putPx(buf, bw, bh, x0 + ox, y0 + oy, c);
        }
      }
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  function drawText5x7(buf, bw, bh, x, y, str, c) {
    let cx = Math.round(x);
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      const glyph = MINI_FONT_5X7[ch] || MINI_FONT_5X7[" "];
      for (let col = 0; col < 5; col++) {
        const bits = glyph[col];
        for (let row = 0; row < 7; row++) {
          if ((bits >> row) & 1) putPx(buf, bw, bh, cx + col, y + row, c);
        }
      }
      cx += ch === "." || ch === "," ? 4 : 6;
    }
  }

  function maskSlantedTop(buf, bw, bh, rx, ry, rw, rh, leftDrop, rightDrop) {
    if (rw <= 1) return;
    for (let x = rx; x < rx + rw; x++) {
      if (x < 0 || x >= bw) continue;
      const t = (x - rx) / (rw - 1);
      const cutY = ry + Math.round(leftDrop * (1 - t) + rightDrop * t);
      for (let y = ry; y <= cutY && y < ry + rh; y++) {
        putPx(buf, bw, bh, x, y, 0);
      }
    }
  }

  function drawHappyArchEye(buf, bw, bh, cx, cy, ew, eh, archThick, style) {
    const rx = Math.round(cx - ew / 2);
    const ry = Math.round(cy - eh / 2);
    if (style === "pixel") {
      const qx = rx & ~1;
      const qy = ry & ~1;
      const qw = Math.max(4, ew & ~1);
      const qh = Math.max(4, eh & ~1);
      fillRect(buf, bw, bh, qx, qy, qw, qh, 1);
      fillRect(buf, bw, bh, qx + 2, qy + Math.max(2, archThick - 1), Math.max(2, qw - 4), qh, 0);
      return;
    }
    if (style === "minimal") {
      drawLineThick(buf, bw, bh, cx - ew / 2 + 2, cy + 2, cx, cy - eh / 2 + 2, 2, 1);
      drawLineThick(buf, bw, bh, cx, cy - eh / 2 + 2, cx + ew / 2 - 2, cy + 2, 2, 1);
      return;
    }
    if (style === "cyber") {
      fillRoundedRect(buf, bw, bh, rx, ry, ew, eh, 2, 1);
      fillRoundedRect(buf, bw, bh, rx + 2, ry + Math.max(3, Math.round(archThick * 0.7)), ew - 4, eh, 2, 0);
      putPx(buf, bw, bh, rx - 2, cy, 1);
      putPx(buf, bw, bh, rx + ew + 1, cy, 1);
      return;
    }
    fillRoundedRect(buf, bw, bh, rx, ry, ew, eh, Math.floor(eh / 2), 1);
    fillRoundedRect(buf, bw, bh, rx - 2, ry + archThick, ew + 4, eh + 4, Math.floor((eh + 2) / 2), 0);
    if (style === "kawaii") {
      fillRect(buf, bw, bh, cx - ew / 2, cy + 3, 4, 2, 1);
      fillRect(buf, bw, bh, cx + ew / 2 - 4, cy + 3, 4, 2, 1);
    }
  }

  function drawSleepClosedArc(buf, bw, bh, cx, cy, ew) {
    for (let dx = -Math.floor(ew / 2); dx <= Math.floor(ew / 2); dx++) {
      const t = dx / Math.max(1, ew / 2);
      const dy = Math.round((1 - t * t) * 4.5);
      putPx(buf, bw, bh, cx + dx, cy + dy, 1);
      putPx(buf, bw, bh, cx + dx, cy + dy + 1, 1);
    }
  }

  function drawSweatDrop(buf, bw, bh, x, y) {
    fillCircle(buf, bw, bh, x, y + 3, 2, 1);
    putPx(buf, bw, bh, x, y, 1);
    putPx(buf, bw, bh, x - 1, y + 1, 1);
    putPx(buf, bw, bh, x, y + 1, 1);
    putPx(buf, bw, bh, x + 1, y + 1, 1);
  }

  function drawMusicNote(buf, bw, bh, x, y) {
    fillCircle(buf, bw, bh, x, y + 7, 2, 1);
    fillRect(buf, bw, bh, x + 1, y, 2, 7, 1);
    drawLineThick(buf, bw, bh, x + 2, y, x + 6, y + 2, 2, 1);
  }

  function drawTinyZ(buf, bw, bh, x, y, sz) {
    for (let i = 0; i < sz; i++) {
      putPx(buf, bw, bh, x + i, y, 1);
      putPx(buf, bw, bh, x + (sz - 1 - i), y + i, 1);
      putPx(buf, bw, bh, x + i, y + sz - 1, 1);
    }
  }

  function drawHeart(buf, bw, bh, cx, cy, scale, c) {
    const r = Math.round(13 * scale) + 2;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = dx / (10 * scale);
        const ny = -dy / (10 * scale) + 0.15;
        const a = nx * nx + ny * ny - 1;
        if (a * a * a - nx * nx * ny * ny * ny <= 0) {
          putPx(buf, bw, bh, cx + dx, cy + dy, c);
        }
      }
    }
  }

  function drawStar4(buf, bw, bh, cx, cy, size, c) {
    for (let dy = -size; dy <= size; dy++) {
      for (let dx = -size; dx <= size; dx++) {
        const nx = Math.abs(dx) / Math.max(1, size);
        const ny = Math.abs(dy) / Math.max(1, size);
        if (Math.sqrt(nx) + Math.sqrt(ny) <= 1.02) {
          putPx(buf, bw, bh, cx + dx, cy + dy, c);
        }
      }
    }
  }

  function drawSpiralEye(buf, bw, bh, cx, cy, maxR, phase) {
    for (let t = 0; t < 15; t += 0.08) {
      const r = (t / 15) * maxR;
      const ang = t + phase;
      const px = cx + Math.round(r * Math.cos(ang));
      const py = cy + Math.round(r * Math.sin(ang));
      putPx(buf, bw, bh, px, py, 1);
      putPx(buf, bw, bh, px + 1, py, 1);
    }
  }

  function drawFluffyCloud(buf, bw, bh, cx, cy, sc = 1) {
    const w = Math.round(44 * sc);
    const h = Math.round(13 * sc);
    fillRoundedRect(buf, bw, bh, cx - Math.floor(w / 2), cy, w, h, Math.floor(h / 2), 1);
    fillCircle(buf, bw, bh, cx - Math.round(9 * sc), cy - Math.round(2 * sc), Math.round(9 * sc), 1);
    fillCircle(buf, bw, bh, cx + Math.round(3 * sc), cy - Math.round(5 * sc), Math.round(11 * sc), 1);
    fillCircle(buf, bw, bh, cx + Math.round(13 * sc), cy + Math.round(1 * sc), Math.round(7 * sc), 1);
  }

  function drawSunIcon(buf, bw, bh, cx, cy, rCore, rIn, rOut, angOff) {
    fillCircle(buf, bw, bh, cx, cy, rCore, 1);
    for (let i = 0; i < 8; i++) {
      const a = angOff + i * (Math.PI / 4);
      const x0 = cx + Math.round(Math.cos(a) * rIn);
      const y0 = cy + Math.round(Math.sin(a) * rIn);
      const x1 = cx + Math.round(Math.cos(a) * rOut);
      const y1 = cy + Math.round(Math.sin(a) * rOut);
      drawLineThick(buf, bw, bh, x0, y0, x1, y1, 2, 1);
    }
  }

  function drawSnowflake(buf, bw, bh, cx, cy, r) {
    for (let i = 0; i < 3; i++) {
      const a = i * (Math.PI / 3);
      const dx = Math.round(Math.cos(a) * r);
      const dy = Math.round(Math.sin(a) * r);
      drawLineThick(buf, bw, bh, cx - dx, cy - dy, cx + dx, cy + dy, 1, 1);
    }
  }

  // Stylized Eye Box Renderer across all 5 styles
  function drawStyledEyeBox(buf, bw, bh, x, y, w, h, rad, style, sc, opts = {}) {
    const {
      leftDrop = 0,
      rightDrop = 0,
      isLeft = true,
      allowKawaiiExtras = true,
    } = opts;

    if (style === "cozmo") {
      fillRoundedRect(buf, bw, bh, x, y, w, h, rad, 1);
      if (leftDrop > 0 || rightDrop > 0) maskSlantedTop(buf, bw, bh, x, y, w, h, leftDrop, rightDrop);
      return;
    }

    if (style === "kawaii") {
      const eh = Math.min(bh - 2, h + Math.round(4 * sc));
      const ey = Math.round(y - (eh - h) / 2);
      const kRad = Math.min(Math.floor(w / 2), Math.floor(eh / 2));
      fillRoundedRect(buf, bw, bh, x, ey, w, eh, kRad, 1);
      if (leftDrop > 0 || rightDrop > 0) maskSlantedTop(buf, bw, bh, x, ey, w, eh, leftDrop, rightDrop);
      // Specular catchlights
      if (eh >= 10 && w >= 12) {
        const rBig = Math.max(2, Math.round(3.2 * sc));
        const rSmall = Math.max(1, Math.round(1.5 * sc));
        fillCircle(buf, bw, bh, x + Math.round(w * 0.68), ey + Math.round(eh * 0.30), rBig, 0);
        fillCircle(buf, bw, bh, x + Math.round(w * 0.32), ey + Math.round(eh * 0.68), rSmall, 0);
      }
      if (allowKawaiiExtras && eh >= 8) {
        const blushX = isLeft ? x - 2 : x + w - 4;
        fillRect(buf, bw, bh, blushX, ey + eh + 1, 5, 2, 1);
      }
      return;
    }

    if (style === "pixel") {
      const qx = x & ~1;
      const qy = y & ~1;
      const qw = Math.max(4, w & ~1);
      const qh = Math.max(4, h & ~1);
      fillRect(buf, bw, bh, qx, qy, qw, qh, 1);
      if (leftDrop > 0 || rightDrop > 0) {
        for (let px = qx; px < qx + qw; px += 2) {
          const t = (px - qx) / Math.max(1, qw - 2);
          const cut = qy + (Math.round(leftDrop * (1 - t) + rightDrop * t) & ~1);
          fillRect(buf, bw, bh, px, qy, 2, Math.min(qh, Math.max(0, cut - qy)), 0);
        }
      }
      // Retro pixel pupil block cutout + scanlines
      if (qh >= 10 && qw >= 12) {
        const pw = Math.max(4, Math.round(qw * 0.32) & ~1);
        const ph = Math.max(4, Math.round(qh * 0.34) & ~1);
        fillRect(
          buf,
          bw,
          bh,
          qx + Math.floor((qw - pw) / 2),
          qy + Math.floor((qh - ph) / 2),
          pw,
          ph,
          0
        );
      }
      return;
    }

    if (style === "cyber") {
      const cRad = Math.min(3, Math.floor(rad / 2));
      fillRoundedRect(buf, bw, bh, x, y, w, h, cRad, 1);
      if (w >= 8 && h >= 8) {
        fillRoundedRect(buf, bw, bh, x + 2, y + 2, w - 4, h - 4, 1, 0);
        // Inner visor scanner slit
        const barH = Math.max(2, Math.round(2.5 * sc));
        const barY = y + Math.floor((h - barH) / 2);
        fillRect(buf, bw, bh, x + 4, barY, Math.max(2, w - 8), barH, 1);
      }
      if (leftDrop > 0 || rightDrop > 0) {
        maskSlantedTop(buf, bw, bh, x, y, w, h, leftDrop, rightDrop);
        // Redraw slanted top visor rim
        drawLineThick(buf, bw, bh, x, y + leftDrop, x + w - 1, y + rightDrop, 1, 1);
      }
      // Corner HUD reticles
      putPx(buf, bw, bh, x - 2, y, 1);
      putPx(buf, bw, bh, x - 2, y + 1, 1);
      putPx(buf, bw, bh, x + w + 1, y + h - 1, 1);
      putPx(buf, bw, bh, x + w + 1, y + h - 2, 1);
      return;
    }

    // minimal: slender geometric pill outline
    const mw = Math.max(8, Math.round(w * 0.84));
    const mx = x + Math.floor((w - mw) / 2);
    const mRad = Math.min(Math.floor(mw / 2), Math.floor(h / 2));
    fillRoundedRect(buf, bw, bh, mx, y, mw, h, mRad, 1);
    if (mw >= 8 && h >= 7) {
      fillRoundedRect(buf, bw, bh, mx + 2, y + 2, mw - 4, h - 4, Math.max(1, mRad - 2), 0);
    }
    if (leftDrop > 0 || rightDrop > 0) {
      maskSlantedTop(buf, bw, bh, mx, y, mw, h, leftDrop, rightDrop);
      drawLineThick(buf, bw, bh, mx, y + leftDrop, mx + mw - 1, y + rightDrop, 1, 1);
    }
  }

  function renderOledFrame(advanceAnim = true) {
    const canvas = $("oledCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const st = appState.studio;
    if (advanceAnim) {
      st.tick += 1;
      if (st.tick >= st.nextBlinkTick) {
        st.blinkPhase += 1;
        if (st.blinkPhase > 3) {
          st.blinkPhase = 0;
          st.nextBlinkTick = st.tick + 25 + Math.floor(Math.random() * 35);
        }
      }
      if (st.tick >= st.nextSaccadeTick) {
        if (Math.random() < 0.48) {
          st.targetLookX = 0;
          st.targetLookY = 0;
        } else {
          st.targetLookX = Math.floor(Math.random() * 17) - 8;
          st.targetLookY = Math.floor(Math.random() * 7) - 3;
        }
        st.nextSaccadeTick = st.tick + 15 + Math.floor(Math.random() * 25);
      }
      st.curLookX += (st.targetLookX - st.curLookX) * 0.3;
      st.curLookY += (st.targetLookY - st.curLookY) * 0.3;
    }

    const faceOnly = st.face_only;
    const subVisible = !faceOnly && st.subtitles;
    const yOff = faceOnly ? 0 : 16;
    const kEyeH = faceOnly ? 64 : 48;
    const sc = clamp(st.eye_scale, 0.5, 2.0);
    const S = (v) => Math.round(v * sc);

    eyeBuf.fill(0);
    const frameBuf = new Uint8Array(OLED_W * OLED_H);

    // 1. Top Status Bar (y = 0..15) if !face_only
    if (!faceOnly) {
      // Wi-Fi bars left
      fillRect(frameBuf, OLED_W, OLED_H, 4, 9, 2, 3, 1);
      fillRect(frameBuf, OLED_W, OLED_H, 7, 7, 2, 5, 1);
      fillRect(frameBuf, OLED_W, OLED_H, 10, 5, 2, 7, 1);
      // Status label center
      drawText5x7(frameBuf, OLED_W, OLED_H, 42, 4, "XIAOZHI", 1);
      // Battery icon right
      fillRect(frameBuf, OLED_W, OLED_H, 108, 5, 14, 7, 1);
      fillRect(frameBuf, OLED_W, OLED_H, 109, 6, 12, 5, 0);
      fillRect(frameBuf, OLED_W, OLED_H, 110, 7, 9, 3, 1);
      fillRect(frameBuf, OLED_W, OLED_H, 122, 7, 2, 3, 1);
    }

    // 2. Render Eye/Icon Area into eyeBuf (128 x kEyeH)
    const stageCy = faceOnly ? 32 : subVisible ? 16 : 23;
    const baseW = clamp(Math.round((subVisible ? 29 : 33) * sc), 12, 56);
    const baseH = clamp(Math.round((subVisible ? 19 : 24) * sc), 8, kEyeH - (subVisible ? 18 : 4));
    const spacing = clamp(Math.round(44 * sc), baseW + 6, Math.max(baseW + 6, 128 - baseW - 6));

    const maxGx = Math.max(0, Math.min(8, Math.floor((128 - (spacing + baseW)) / 2) - 1));
    const maxGy = Math.max(0, Math.min(4, Math.floor((kEyeH - baseH) / 2) - 2));
    const gx = clamp(Math.round(st.curLookX), -maxGx, maxGx);
    const gy = clamp(Math.round(st.curLookY), -maxGy, maxGy);
    const bob = Math.round(Math.sin(st.tick * 0.14) * (sc > 1.25 ? 1.5 : 1.1));

    const lCx = 64 - Math.floor(spacing / 2) + gx;
    const rCx = 64 + Math.floor(spacing / 2) + gx;
    const cy = stageCy + gy + bob;

    const em = st.emotion;
    const style = st.eye_style;
    const tick = st.tick;

    // GROUP C: 10 Weather Icons
    if (em === "sun") {
      drawSunIcon(eyeBuf, OLED_W, kEyeH, 64, stageCy, subVisible ? 7 : S(9), subVisible ? 10 : S(12), subVisible ? 15 : S(19), tick * 0.05);
    } else if (em === "cloudy") {
      drawFluffyCloud(eyeBuf, OLED_W, kEyeH, 64, stageCy + S(3), subVisible ? 0.85 : 1.05 * sc);
      fillRect(eyeBuf, OLED_W, kEyeH, 64 - S(24), stageCy + (subVisible ? 15 : S(19)), S(48), S(2), 1);
    } else if (em === "partly_cloudy") {
      drawSunIcon(eyeBuf, OLED_W, kEyeH, 64 - S(14), stageCy - S(5), S(5), S(7), S(11), tick * 0.04);
      fillCircle(eyeBuf, OLED_W, kEyeH, 64 + S(5), stageCy + S(3), S(14), 0);
      drawFluffyCloud(eyeBuf, OLED_W, kEyeH, 64 + S(6), stageCy + S(5), subVisible ? 0.78 : 0.92 * sc);
    } else if (em === "rain") {
      drawFluffyCloud(eyeBuf, OLED_W, kEyeH, 64, stageCy - S(3), subVisible ? 0.8 : 0.95 * sc);
      const dropShift = (tick * 2) % 8;
      for (let i = 0; i < 4; i++) {
        const dx = 64 - S(16) + i * S(11) - Math.floor(dropShift / 2);
        const dy = stageCy + S(10) + ((dropShift + i * 3) % Math.max(2, S(7)));
        drawLineThick(eyeBuf, OLED_W, kEyeH, dx, dy, dx - S(3), dy + S(5), faceOnly ? 2 : 1, 1);
      }
    } else if (em === "thunder") {
      drawFluffyCloud(eyeBuf, OLED_W, kEyeH, 64, stageCy - S(4), subVisible ? 0.8 : 0.95 * sc);
      if (tick % 10 !== 7) {
        drawLineThick(eyeBuf, OLED_W, kEyeH, 64 + S(1), stageCy + S(8), 64 - S(5), stageCy + S(15), S(2), 1);
        drawLineThick(eyeBuf, OLED_W, kEyeH, 64 - S(5), stageCy + S(15), 64 + S(2), stageCy + S(15), S(2), 1);
        drawLineThick(eyeBuf, OLED_W, kEyeH, 64 + S(2), stageCy + S(15), 64 - S(4), stageCy + S(22), S(2), 1);
      }
    } else if (em === "snow") {
      drawSnowflake(eyeBuf, OLED_W, kEyeH, 64, stageCy + 1, subVisible ? 9 : S(12));
      const tw = Math.floor(tick / 5) % 2;
      drawSnowflake(eyeBuf, OLED_W, kEyeH, 64 - S(22), stageCy - S(6) + tw, S(3));
      drawSnowflake(eyeBuf, OLED_W, kEyeH, 64 + S(22), stageCy - S(4) - tw, S(3));
      drawSnowflake(eyeBuf, OLED_W, kEyeH, 64 + S(16), stageCy + S(9) + tw, S(2));
    } else if (em === "fog") {
      const drift = Math.round(Math.sin(tick * 0.12) * 3 * sc);
      fillRoundedRect(eyeBuf, OLED_W, kEyeH, 64 - S(26) + drift, stageCy - S(9), S(52), S(3), 1, 1);
      fillRoundedRect(eyeBuf, OLED_W, kEyeH, 64 - S(30) - drift, stageCy - S(3), S(60), S(3), 1, 1);
      fillRoundedRect(eyeBuf, OLED_W, kEyeH, 64 - S(24) + drift, stageCy + S(3), S(50), S(3), 1, 1);
      fillRoundedRect(eyeBuf, OLED_W, kEyeH, 64 - S(18) - drift, stageCy + S(9), S(36), S(2), 1, 1);
    } else if (em === "wind") {
      const slide = ((tick * 2) % 10) - 5;
      fillRect(eyeBuf, OLED_W, kEyeH, 64 - S(30) + slide, stageCy - S(6), S(44), S(2), 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, 64 + S(14) + slide, stageCy - S(6), 64 + S(20) + slide, stageCy - S(11), S(2), 1);
      fillRect(eyeBuf, OLED_W, kEyeH, 64 - S(20) - Math.floor(slide / 2), stageCy + S(1), S(48), S(2), 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, 64 + S(28) - Math.floor(slide / 2), stageCy + S(1), 64 + S(33) - Math.floor(slide / 2), stageCy - S(3), S(2), 1);
      fillRect(eyeBuf, OLED_W, kEyeH, 64 - S(34) + Math.floor(slide / 2), stageCy + S(8), S(38), S(2), 1);
    } else if (em === "storm") {
      const ph = -tick * 0.35;
      for (let arm = 0; arm < 3; arm++) {
        const baseA = ph + arm * ((2 * Math.PI) / 3);
        for (let t = 0.3; t < 4.2; t += 0.22) {
          const r = t * (subVisible ? 3.3 : 4.2 * sc);
          const px = 64 + Math.round(Math.cos(baseA + t) * r);
          const py = stageCy + Math.round(Math.sin(baseA + t) * r * 0.85);
          fillCircle(eyeBuf, OLED_W, kEyeH, px, py, faceOnly ? 2 : 1, 1);
        }
      }
    } else if (em === "night") {
      const mr = subVisible ? 9 : S(11);
      fillCircle(eyeBuf, OLED_W, kEyeH, 64 - S(10), stageCy + 1, mr, 1);
      fillCircle(eyeBuf, OLED_W, kEyeH, 64 - S(5), stageCy - S(3), Math.max(2, mr - 1), 0);
      const pulse = tick % 16 < 8 ? S(5) : S(4);
      drawStar4(eyeBuf, OLED_W, kEyeH, 64 + S(15), stageCy - S(5), pulse, 1);
      drawStar4(eyeBuf, OLED_W, kEyeH, 64 + S(8), stageCy + S(8), S(3), 1);
      putPx(eyeBuf, OLED_W, kEyeH, 64 + S(22), stageCy + S(5), 1);

    // GROUP B: 11 State & Special Icons
    } else if (em === "speaking") {
      const ew = S(22);
      const eh = subVisible ? 12 : S(15);
      const ey = stageCy - (subVisible ? 6 : S(8));
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, 64 - S(24), Math.round(ey - eh / 2), ew, eh, S(5), style, sc, { isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, 64 + S(2), Math.round(ey - eh / 2), ew, eh, S(5), style, sc, { isLeft: false, allowKawaiiExtras: false });
      const wy = stageCy + (subVisible ? 8 : S(11));
      const wx0 = 64 - S(30);
      const wx1 = 64 + S(30);
      for (let x = wx0; x <= wx1; x++) {
        const ang = (x - wx0) * (0.34 / sc) - tick * 0.55;
        const y = wy + Math.round(Math.sin(ang) * 3.5 * sc);
        putPx(eyeBuf, OLED_W, kEyeH, x, y, 1);
        putPx(eyeBuf, OLED_W, kEyeH, x, y + 1, 1);
        if (faceOnly) putPx(eyeBuf, OLED_W, kEyeH, x, y + 2, 1);
      }
    } else if (em === "music") {
      const bounce = Math.round(Math.sin(tick * 0.35) * 2 * sc);
      drawHappyArchEye(eyeBuf, OLED_W, kEyeH, 64 - S(19), stageCy + S(3) + bounce, S(24), S(16), S(6), style);
      drawHappyArchEye(eyeBuf, OLED_W, kEyeH, 64 + S(19), stageCy + S(3) - bounce, S(24), S(16), S(6), style);
      const ny1 = stageCy - S(11) - (Math.floor(tick / 3) % Math.max(2, S(5)));
      const ny2 = stageCy - S(8) - (Math.floor((tick + 6) / 3) % Math.max(2, S(5)));
      drawMusicNote(eyeBuf, OLED_W, kEyeH, faceOnly ? 10 : 26, ny1);
      drawMusicNote(eyeBuf, OLED_W, kEyeH, faceOnly ? 110 : 95, ny2);
    } else if (em === "sleep") {
      drawSleepClosedArc(eyeBuf, OLED_W, kEyeH, 64 - S(18), stageCy + S(2), S(22));
      drawSleepClosedArc(eyeBuf, OLED_W, kEyeH, 64 + S(18), stageCy + S(2), S(22));
      const zStep = Math.floor(tick / 7) % 3;
      drawTinyZ(eyeBuf, OLED_W, kEyeH, faceOnly ? 92 : 86, stageCy - S(4), S(4));
      if (zStep >= 1) drawTinyZ(eyeBuf, OLED_W, kEyeH, faceOnly ? 102 : 93, stageCy - S(10), S(5));
      if (zStep >= 2) drawTinyZ(eyeBuf, OLED_W, kEyeH, faceOnly ? 113 : 101, stageCy - S(17), S(6));
    } else if (em === "success") {
      const s1 = tick % 12 < 6 ? S(10) : S(8);
      const s2 = tick % 12 < 6 ? S(8) : S(10);
      drawStar4(eyeBuf, OLED_W, kEyeH, 64 - S(14), stageCy, s1, 1);
      drawStar4(eyeBuf, OLED_W, kEyeH, 64 + S(14), stageCy, s2, 1);
      drawStar4(eyeBuf, OLED_W, kEyeH, 64 - S(30), stageCy + S(8), S(2), 1);
      drawStar4(eyeBuf, OLED_W, kEyeH, 64 + S(29), stageCy + S(7), S(2), 1);
    } else if (em === "error") {
      drawLineThick(eyeBuf, OLED_W, kEyeH, 64 - S(24), stageCy - S(7), 64 - S(14), stageCy - S(2), S(2), 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, 64 - S(14), stageCy - S(2), 64 - S(24), stageCy + S(3), S(2), 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, 64 + S(22), stageCy - S(7), 64 + S(12), stageCy - S(2), S(2), 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, 64 + S(12), stageCy - S(2), 64 + S(22), stageCy + S(3), S(2), 1);
      fillRect(eyeBuf, OLED_W, kEyeH, 64 - S(6), stageCy + S(9), S(12), S(2), 1);
      drawSweatDrop(eyeBuf, OLED_W, kEyeH, 64 + S(28), stageCy + S(2));
    } else if (em === "notification") {
      const sw = tick % 4 < 2 ? -S(2) : S(2);
      const bx = 64 + sw;
      fillCircle(eyeBuf, OLED_W, kEyeH, bx, stageCy - S(3), S(8), 1);
      fillRect(eyeBuf, OLED_W, kEyeH, bx - S(8), stageCy - S(3), S(16), S(10), 1);
      fillRoundedRect(eyeBuf, OLED_W, kEyeH, bx - S(11), stageCy + S(6), S(22), S(3), 1, 1);
      fillCircle(eyeBuf, OLED_W, kEyeH, bx, stageCy + S(11), S(2), 1);
      fillCircle(eyeBuf, OLED_W, kEyeH, bx, stageCy - S(12), S(2), 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, 64 - S(20), stageCy - S(5), 64 - S(22), stageCy, faceOnly ? 2 : 1, 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, 64 - S(22), stageCy, 64 - S(20), stageCy + S(5), faceOnly ? 2 : 1, 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, 64 + S(20), stageCy - S(5), 64 + S(22), stageCy, faceOnly ? 2 : 1, 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, 64 + S(22), stageCy, 64 + S(20), stageCy + S(5), faceOnly ? 2 : 1, 1);
    } else if (em === "loading") {
      const head = Math.floor(tick / 2) % 8;
      const rr = subVisible ? 10 : S(12);
      for (let i = 0; i < 8; i++) {
        const a = i * (Math.PI / 4) - Math.PI / 2;
        const px = 64 + Math.round(Math.cos(a) * rr);
        const py = stageCy + Math.round(Math.sin(a) * rr);
        const dist = (head - i + 8) % 8;
        const dotR = dist === 0 ? S(3) : dist <= 2 ? S(2) : faceOnly ? 2 : 1;
        fillCircle(eyeBuf, OLED_W, kEyeH, px, py, dotR, 1);
      }
    } else if (em === "heart") {
      drawHappyArchEye(eyeBuf, OLED_W, kEyeH, lCx, cy + S(3), baseW - S(2), baseH - S(3), S(7), style);
      drawHappyArchEye(eyeBuf, OLED_W, kEyeH, rCx, cy + S(3), baseW - S(2), baseH - S(3), S(7), style);
      const p = (0.42 + 0.06 * Math.sin(tick * 0.3)) * (faceOnly ? 1.25 : 1.0);
      drawHeart(eyeBuf, OLED_W, kEyeH, faceOnly ? 11 : 23, stageCy - S(10), p, 1);
      drawHeart(eyeBuf, OLED_W, kEyeH, faceOnly ? 117 : 105, stageCy - S(10), p, 1);
    } else if (em === "dizzy") {
      const rad = subVisible ? 10 : S(13);
      const ph = tick * 0.38;
      drawSpiralEye(eyeBuf, OLED_W, kEyeH, lCx, stageCy, rad, ph);
      drawSpiralEye(eyeBuf, OLED_W, kEyeH, rCx, stageCy, rad, -ph);
    } else if (em === "dead") {
      const s = subVisible ? 7 : S(9);
      drawLineThick(eyeBuf, OLED_W, kEyeH, lCx - s, stageCy - S(4) - s, lCx + s, stageCy - S(4) + s, S(2), 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, lCx + s, stageCy - S(4) - s, lCx - s, stageCy - S(4) + s, S(2), 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, rCx - s, stageCy - S(4) - s, rCx + s, stageCy - S(4) + s, S(2), 1);
      drawLineThick(eyeBuf, OLED_W, kEyeH, rCx + s, stageCy - S(4) - s, rCx - s, stageCy - S(4) + s, S(2), 1);
      const mx0 = 64 - S(12);
      const mx1 = 64 + S(12);
      for (let x = mx0; x <= mx1; x++) {
        const wy = stageCy + S(11) + Math.round(Math.sin((x - mx0) * (0.5 / sc)) * 2 * sc);
        putPx(eyeBuf, OLED_W, kEyeH, x, wy, 1);
        putPx(eyeBuf, OLED_W, kEyeH, x, wy + 1, 1);
      }
    } else if (em === "battery") {
      const by = subVisible ? 2 : S(4);
      fillRect(eyeBuf, OLED_W, kEyeH, 64 - S(18), by, S(32), S(11), 1);
      fillRect(eyeBuf, OLED_W, kEyeH, 64 - S(16), by + S(2), S(28), S(7), 0);
      fillRect(eyeBuf, OLED_W, kEyeH, 64 + S(14), by + S(3), S(2), S(5), 1);
      if (tick % 14 < 10) fillRect(eyeBuf, OLED_W, kEyeH, 64 - S(14), by + S(3), S(4), S(5), 1);
      fillRect(eyeBuf, OLED_W, kEyeH, 64 + S(20), by + S(1), S(2), S(6), 1);
      fillRect(eyeBuf, OLED_W, kEyeH, 64 + S(20), by + S(9), S(2), S(2), 1);
      const ey = by + (subVisible ? 16 : S(21));
      const eh = subVisible ? 11 : S(14);
      const ew = S(26);
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, 64 - S(30), ey, ew, eh, S(5), style, sc, { leftDrop: S(5), rightDrop: 0, isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, 64 + S(4), ey, ew, eh, S(5), style, sc, { leftDrop: 0, rightDrop: S(5), isLeft: false, allowKawaiiExtras: false });

    // GROUP A: 28 Cozmo / Emo Eye Expressions (Styled across 5 Eye Styles)
    } else if (em === "happy") {
      drawHappyArchEye(eyeBuf, OLED_W, kEyeH, lCx, cy + S(2), baseW, baseH - S(2), S(8), style);
      drawHappyArchEye(eyeBuf, OLED_W, kEyeH, rCx, cy + S(2), baseW, baseH - S(2), S(8), style);
    } else if (em === "laughing") {
      const bounce = Math.round(Math.abs(Math.sin(tick * 0.45)) * 3 * sc);
      drawHappyArchEye(eyeBuf, OLED_W, kEyeH, lCx, cy - bounce + S(2), baseW + S(5), baseH - S(2), S(8), style);
      drawHappyArchEye(eyeBuf, OLED_W, kEyeH, rCx, cy - bounce + S(2), baseW + S(5), baseH - S(2), S(8), style);
    } else if (em === "glee") {
      drawHappyArchEye(eyeBuf, OLED_W, kEyeH, lCx, cy + S(3), baseW + S(2), baseH - S(4), S(5), style);
      drawHappyArchEye(eyeBuf, OLED_W, kEyeH, rCx, cy + S(3), baseW + S(2), baseH - S(4), S(5), style);
    } else if (em === "angry" || em === "furious" || em === "frustrated") {
      const shake = em === "frustrated" || em === "furious" ? (tick % 4 < 2 ? 1 : -1) : 0;
      const lx = Math.round(lCx - baseW / 2 + shake);
      const rx = Math.round(rCx - baseW / 2 + shake);
      const eh = em === "frustrated" ? baseH - S(4) : baseH;
      const ly = Math.round(cy - eh / 2);
      const drop = em === "furious" ? (subVisible ? 11 : S(14)) : (subVisible ? 8 : S(11));
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, lx, ly, baseW, eh, S(6), style, sc, { leftDrop: 1, rightDrop: drop, isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, rx, ly, baseW, eh, S(6), style, sc, { leftDrop: drop, rightDrop: 1, isLeft: false, allowKawaiiExtras: false });
    } else if (em === "sad" || em === "crying" || em === "tired") {
      const lx = Math.round(lCx - baseW / 2);
      const rx = Math.round(rCx - baseW / 2);
      const eh = em === "tired" ? baseH - S(4) : baseH - S(2);
      const ly = Math.round(cy - eh / 2 + S(2));
      const drop = subVisible ? 8 : S(10);
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, lx, ly, baseW, eh, S(6), style, sc, { leftDrop: drop, rightDrop: 0, isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, rx, ly, baseW, eh, S(6), style, sc, { leftDrop: 0, rightDrop: drop, isLeft: false, allowKawaiiExtras: false });
      if (em === "crying") {
        drawSweatDrop(eyeBuf, OLED_W, kEyeH, Math.min(124, Math.round(rCx + baseW / 2 + S(3))), ly + S(2) + (Math.floor(tick / 3) % Math.max(2, S(6))));
      }
    } else if (em === "worried" || em === "nervous" || em === "anxious") {
      const jit = em === "anxious" && tick % 3 === 0 ? 1 : 0;
      const lx = Math.round(lCx - baseW / 2 + jit);
      const rx = Math.round(rCx - baseW / 2 - jit);
      const ly = Math.round(cy - baseH / 2 + 1);
      const drop = subVisible ? 5 : S(7);
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, lx, ly, baseW, baseH - S(2), S(6), style, sc, { leftDrop: 0, rightDrop: drop, isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, rx, ly, baseW, baseH - S(2), S(6), style, sc, { leftDrop: drop, rightDrop: 0, isLeft: false, allowKawaiiExtras: false });
      if (em === "nervous" || em === "anxious") {
        drawSweatDrop(eyeBuf, OLED_W, kEyeH, Math.min(124, Math.round(rCx + baseW / 2 + S(3))), ly - 1);
      }
    } else if (em === "bored") {
      const eh = subVisible ? 11 : S(14);
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - baseW / 2), cy, baseW, eh, S(5), style, sc, { isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - baseW / 2), cy, baseW, eh, S(5), style, sc, { isLeft: false, allowKawaiiExtras: false });
    } else if (em === "sleepy") {
      const eh = S(5);
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - baseW / 2), cy + S(3), baseW, eh, S(2), style, sc, { leftDrop: S(2), rightDrop: 0, isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - baseW / 2), cy + S(3), baseW, eh, S(2), style, sc, { leftDrop: 0, rightDrop: S(2), isLeft: false, allowKawaiiExtras: false });
    } else if (em === "squint") {
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - baseW / 2 + S(2)), cy, baseW - S(4), S(5), S(2), style, sc, { isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - baseW / 2 + S(2)), cy, baseW - S(4), S(5), S(2), style, sc, { isLeft: false, allowKawaiiExtras: false });
    } else if (em === "surprised" || em === "shocked" || em === "scared" || em === "awe") {
      const jit = em === "scared" ? (tick % 2 === 0 ? -2 : 2) : 0;
      if (em === "awe") {
        const rad = subVisible ? 12 : S(16);
        drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, lCx - rad, stageCy - rad, rad * 2, rad * 2, rad, style, sc, { isLeft: true, allowKawaiiExtras: true });
        drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, rCx - rad, stageCy - rad, rad * 2, rad * 2, rad, style, sc, { isLeft: false, allowKawaiiExtras: true });
      } else {
        const ew = baseW + (em === "shocked" ? S(4) : S(1));
        const eh = baseH + (em === "shocked" ? S(8) : S(5));
        drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - ew / 2 + jit), Math.round(stageCy - eh / 2), ew, eh, S(10), style, sc, { isLeft: true, allowKawaiiExtras: false });
        drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - ew / 2 + jit), Math.round(stageCy - eh / 2), ew, eh, S(10), style, sc, { isLeft: false, allowKawaiiExtras: false });
      }
    } else if (em === "skeptical") {
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - baseW / 2), Math.round(cy - baseH / 2), baseW, baseH, S(7), style, sc, { isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - baseW / 2), cy - S(3), baseW - S(2), S(7), S(3), style, sc, { isLeft: false, allowKawaiiExtras: false });
    } else if (em === "suspicious") {
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - baseW / 2), cy - S(5), baseW, S(12), S(4), style, sc, { leftDrop: S(5), rightDrop: 0, isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - baseW / 2), cy - S(2), baseW, S(8), S(3), style, sc, { leftDrop: 0, rightDrop: S(4), isLeft: false, allowKawaiiExtras: false });
    } else if (em === "focused") {
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - baseW / 2), cy - S(4), baseW - S(2), S(8), S(3), style, sc, { isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - baseW / 2), cy - S(6), baseW, S(12), S(5), style, sc, { isLeft: false, allowKawaiiExtras: false });
    } else if (em === "annoyed") {
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - baseW / 2), cy - S(4), baseW, S(10), S(4), style, sc, { leftDrop: S(4), rightDrop: 0, isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - baseW / 2), cy - S(6), baseW, S(14), S(5), style, sc, { leftDrop: 0, rightDrop: S(7), isLeft: false, allowKawaiiExtras: false });
    } else if (em === "unimpressed") {
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - baseW / 2), cy - S(3), baseW, S(9), S(3), style, sc, { leftDrop: S(3), rightDrop: 0, isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - baseW / 2), cy - S(3), baseW, S(8), S(3), style, sc, { leftDrop: 0, rightDrop: S(3), isLeft: false, allowKawaiiExtras: false });
    } else if (em === "confused") {
      const sh = Math.round(Math.sin(tick * 0.45) * 2 * sc);
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - baseW / 2 + sh), Math.round(cy - baseH / 2 + S(2)), baseW - S(2), baseH - S(4), S(6), style, sc, { isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - baseW / 2 + sh), Math.round(cy - baseH / 2 - S(2)), baseW, baseH, S(7), style, sc, { isLeft: false, allowKawaiiExtras: false });
    } else if (em === "pondering") {
      const ew = baseW - S(3);
      const eh = baseH - S(4);
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(64 - spacing / 2 - ew / 2 + S(4)), Math.round(stageCy - eh / 2 - S(2)), ew, eh, S(6), style, sc, { isLeft: true, allowKawaiiExtras: false });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(64 + spacing / 2 - ew / 2 + S(4)), Math.round(stageCy - eh / 2 - S(2)), ew, eh, S(6), style, sc, { isLeft: false, allowKawaiiExtras: false });
    } else if (em === "listening") {
      const eh = st.blinkPhase === 2 ? S(3) : baseH - 1;
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(64 - spacing / 2 - baseW / 2), Math.round(stageCy - eh / 2 + bob), baseW, eh, S(9), style, sc, { isLeft: true, allowKawaiiExtras: true });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(64 + spacing / 2 - baseW / 2), Math.round(stageCy - eh / 2 + bob), baseW, eh, S(9), style, sc, { isLeft: false, allowKawaiiExtras: true });
    } else {
      // Neutral default living eyes with 3D perspective & smooth blink
      const persp = Math.trunc(gx / 3);
      let ehL = baseH - persp;
      let ehR = baseH + persp;
      if (st.blinkPhase === 1 || st.blinkPhase === 3) {
        ehL = Math.max(S(4), Math.floor(ehL / 2));
        ehR = Math.max(S(4), Math.floor(ehR / 2));
      } else if (st.blinkPhase === 2) {
        ehL = S(3);
        ehR = S(3);
      }
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(lCx - baseW / 2), Math.round(cy - ehL / 2), baseW, ehL, S(7), style, sc, { isLeft: true, allowKawaiiExtras: st.blinkPhase === 0 });
      drawStyledEyeBox(eyeBuf, OLED_W, kEyeH, Math.round(rCx - baseW / 2), Math.round(cy - ehR / 2), baseW, ehR, S(7), style, sc, { isLeft: false, allowKawaiiExtras: st.blinkPhase === 0 });
    }

    // Blit eyeBuf into frameBuf at yOff
    for (let y = 0; y < kEyeH; y++) {
      const dstY = y + yOff;
      if (dstY >= OLED_H) break;
      const srcRow = y * OLED_W;
      const dstRow = dstY * OLED_W;
      for (let x = 0; x < OLED_W; x++) {
        if (eyeBuf[srcRow + x]) frameBuf[dstRow + x] = 1;
      }
    }

    // 3. Subtitle Strip (y = 49..63) if !face_only && subtitles
    if (subVisible) {
      fillRect(frameBuf, OLED_W, OLED_H, 0, 49, OLED_W, 15, 0);
      fillRect(frameBuf, OLED_W, OLED_H, 6, 49, OLED_W - 12, 1, 1);
      drawText5x7(frameBuf, OLED_W, OLED_H, 16, 53, "Xin chao, XiaoZhi!", 1);
    }

    // Paint 128x64 monochrome buffer to Canvas (OLED Cyan #38bdf8 on #030712)
    if (!oledImageData) {
      oledImageData = ctx.createImageData(OLED_W, OLED_H);
    }
    const px = oledImageData.data;
    for (let i = 0; i < OLED_W * OLED_H; i++) {
      const p = i * 4;
      if (frameBuf[i]) {
        px[p] = 56;
        px[p + 1] = 189;
        px[p + 2] = 248;
        px[p + 3] = 255;
      } else {
        px[p] = 3;
        px[p + 1] = 7;
        px[p + 2] = 18;
        px[p + 3] = 255;
      }
    }
    ctx.putImageData(oledImageData, 0, 0);
  }

  function buildFacePayload() {
    return {
      emotion: appState.studio.emotion,
      eye_style: appState.studio.eye_style,
      eye_scale: Number(appState.studio.eye_scale.toFixed(2)),
      face_only: Boolean(appState.studio.face_only),
      subtitles: Boolean(appState.studio.subtitles),
      reflex: Boolean(appState.studio.reflex),
    };
  }

  function syncStudioControlsFromState() {
    const st = appState.studio;
    $("previewStyleLabel").textContent = st.eye_style;
    $("previewEmotionLabel").textContent = st.emotion;
    $("previewScaleLabel").textContent = st.eye_scale.toFixed(2);
    $("eyeScaleVal").textContent = st.eye_scale.toFixed(2);
    $("eyeScaleRange").value = st.eye_scale.toFixed(2);
    $("eyeScaleInput").value = st.eye_scale.toFixed(2);
    $("chkFaceOnly").checked = st.face_only;
    $("chkSubtitles").checked = st.subtitles;
    $("chkReflex").checked = st.reflex;

    document.querySelectorAll("#eyeStyleSelector .style-btn").forEach((btn) => {
      btn.classList.toggle("active-pill", btn.dataset.style === st.eye_style);
    });
    document.querySelectorAll(".expr-btn").forEach((btn) => {
      btn.classList.toggle("active-pill", btn.dataset.emotion === st.emotion);
    });

    lsSet(LS_KEYS.eyeStyle, st.eye_style);
    lsSet(LS_KEYS.emotion, st.emotion);
    lsSet(LS_KEYS.eyeScale, st.eye_scale.toFixed(2));
    lsSet(LS_KEYS.faceOnly, st.face_only ? "1" : "0");
    lsSet(LS_KEYS.subtitles, st.subtitles ? "1" : "0");
    lsSet(LS_KEYS.reflex, st.reflex ? "1" : "0");

    renderOledFrame(false);
  }

  function updateMixedContentNotice() {
    const robotUrl = normalizeBaseUrl($("robotUrlInput").value, DEFAULT_ROBOT_URL);
    appState.robotUrl = robotUrl;
    lsSet(LS_KEYS.robotUrl, robotUrl);
    $("btnOpenRobotTab").href = robotUrl;

    const isMixed =
      typeof window !== "undefined" &&
      window.location &&
      window.location.protocol === "https:" &&
      /^http:\/\//i.test(robotUrl);
    $("mixedContentBox").classList.toggle("hidden", !isMixed);
  }

  async function loadStateFromRobot() {
    updateMixedContentNotice();
    const base = appState.robotUrl;
    const msgEl = $("robotSyncMsg");
    const badge = $("robotSyncBadge");
    badge.className = "badge neutral";
    badge.textContent = "Đang đọc trạng thái...";

    try {
      const resp = await fetch(`${base}/api/state`, { method: "GET" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const d = await resp.json();

      if (typeof d.emotion === "string" && d.emotion) appState.studio.emotion = d.emotion;
      appState.studio.eye_style =
        typeof d.eye_style === "string" && d.eye_style ? d.eye_style : "cozmo";
      if (typeof d.eye_scale === "number") {
        appState.studio.eye_scale = clamp(d.eye_scale, 0.5, 2.0);
      }
      if (typeof d.face_only === "boolean") appState.studio.face_only = d.face_only;
      if (typeof d.subtitles === "boolean") appState.studio.subtitles = d.subtitles;
      if (typeof d.reflex === "boolean") appState.studio.reflex = d.reflex;

      syncStudioControlsFromState();
      badge.className = "badge ok";
      badge.textContent = "Đã kết nối Robot";
      setCallout(
        msgEl,
        "ok",
        `✅ Đã đọc cấu hình hiện tại từ <code>${esc(base)}</code> (Style: <b>${esc(appState.studio.eye_style)}</b>, Face: <b>${esc(appState.studio.emotion)}</b>).`
      );
    } catch (err) {
      badge.className = "badge warn";
      badge.textContent = "Xem trước Offline";
      setCallout(
        msgEl,
        "warn",
        `⚠️ Không kết nối được tới <code>${esc(base)}</code> (${esc(err.message || "Mixed Content / Mạng LAN")}). Bạn vẫn có thể xem trước bình thường hoặc bấm "Mở Robot trong tab mới".`
      );
    }
  }

  async function pushFaceToRobot() {
    updateMixedContentNotice();
    const base = appState.robotUrl;
    const payload = buildFacePayload();
    const msgEl = $("robotSyncMsg");
    const badge = $("robotSyncBadge");

    try {
      let resp;
      try {
        resp = await fetch(`${base}/api/face`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch (primaryErr) {
        // Fallback for pre-M2 firmware lacking HTTP_OPTIONS /api/face CORS preflight
        resp = await fetch(`${base}/api/face`, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify(payload),
        });
      }

      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const d = await resp.json().catch(() => ({ ok: true }));
      if (d && d.ok === false) throw new Error(d.error || "Robot từ chối cấu hình.");

      badge.className = "badge ok";
      badge.textContent = "Đã đồng bộ Robot";
      setCallout(
        msgEl,
        "ok",
        `✅ Đã áp dụng lên robot: <b>${esc(payload.eye_style)}</b> • <b>${esc(payload.emotion)}</b> • Scale <b>${payload.eye_scale}x</b>.`
      );
    } catch (err) {
      badge.className = "badge warn";
      badge.textContent = "Xem trước Offline";
      setCallout(
        msgEl,
        "warn",
        `⚠️ Không gửi được tới <code>${esc(base)}/api/face</code> (${esc(err.message || "Mixed Content / CORS / Ngoài mạng LAN")}). Hãy thử mở thẳng <code>${esc(base)}</code> hoặc dùng nút Sao chép JSON.`
      );
    }
  }

  async function copyFaceConfigJson() {
    const json = JSON.stringify(buildFacePayload(), null, 2);
    const msgEl = $("robotSyncMsg");
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(json);
      } else {
        const ta = document.createElement("textarea");
        ta.value = json;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setCallout(msgEl, "info", `📋 Đã sao chép JSON cấu hình:<br /><code>${esc(json)}</code>`);
    } catch (err) {
      setCallout(msgEl, "info", `📋 JSON cấu hình hiện tại:<br /><code>${esc(json)}</code>`);
    }
  }

  function populateExpressionButtons() {
    const map = [
      ["exprGroupWeather", EXPRESSIONS.weather],
      ["exprGroupStatus", EXPRESSIONS.status],
      ["exprGroupEyes", EXPRESSIONS.eyes],
    ];
    for (const [containerId, list] of map) {
      const container = $(containerId);
      container.innerHTML = "";
      for (const item of list) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn sm expr-btn";
        btn.dataset.emotion = item.key;
        btn.textContent = item.label;
        btn.title = item.key;
        btn.addEventListener("click", () => {
          appState.studio.emotion = item.key;
          syncStudioControlsFromState();
          if ($("chkAutoSync").checked) {
            pushFaceToRobot();
          }
        });
        container.appendChild(btn);
      }
    }
  }

  // =========================================================================
  // 10. INITIALIZATION & EVENT WIRING
  // =========================================================================
  function init() {
    // Tabs & Docs Tree
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    if ($("btnGoMcpTab")) {
      $("btnGoMcpTab").addEventListener("click", () => switchTab("mcp"));
    }
    initDocsAndShortcuts();

    // Web Serial support
    updateSerialSupportUi();

    // Tab 2: Hub Status & Registration
    $("hubUrlInput").value = appState.hubUrl;
    $("btnCheckHub").addEventListener("click", fetchHubStatus);
    $("btnHubRender").addEventListener("click", () => {
      $("hubUrlInput").value = DEFAULT_HUB_URL;
      fetchHubStatus();
    });
    $("btnHubLocal").addEventListener("click", () => {
      $("hubUrlInput").value = "http://localhost:7860";
      fetchHubStatus();
    });
    $("btnToggleTools").addEventListener("click", () => {
      $("toolsCatalogWrap").classList.toggle("hidden");
    });
    $("toolFilterInput").addEventListener("input", (e) => renderHubTools(e.target.value));
    $("mcpRegisterForm").addEventListener("submit", handleMcpRegisterSubmit);
    $("btnClearRegister").addEventListener("click", () => {
      $("mcpRegisterForm").reset();
      setCallout($("regResult"), "", "");
    });

    // Tab 3: Web Flasher
    $("flashSourceMode").addEventListener("change", (e) => {
      const isLocal = e.target.value === "local";
      $("defaultFirmwareInfo").classList.toggle("hidden", isLocal);
      $("localFirmwarePicker").classList.toggle("hidden", !isLocal);
    });
    $("localBinInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      appState.localFirmwareFile = file || null;
      $("localBinMeta").textContent = file
        ? `Đã chọn: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`
        : "Chưa chọn tệp nào.";
    });
    $("btnCheckDefaultBin").addEventListener("click", checkDefaultFirmwareAvailability);
    $("btnStartFlash").addEventListener("click", startWebFlash);
    $("btnClearFlashLog").addEventListener("click", () => {
      $("flashTerminal").textContent = "Chờ thao tác nạp firmware...";
      updateFlashProgress(0);
      $("flashProgressLabel").textContent = "Sẵn sàng nạp firmware";
      setCallout($("flashStatusBanner"), "", "");
    });

    // Tab Nâng cấp tính năng (Copy mẫu pc_agent_config.json + Lightbox ảnh hướng dẫn)
    if ($("btnCopyPcConfig")) {
      $("btnCopyPcConfig").addEventListener("click", async () => {
        const sample = $("pcConfigSample") ? $("pcConfigSample").textContent : "";
        if (!sample) return;
        try {
          await navigator.clipboard.writeText(sample);
          $("btnCopyPcConfig").textContent = "✅ Đã copy mẫu pc_agent_config.json!";
          setTimeout(() => { $("btnCopyPcConfig").textContent = "📋 Copy mẫu pc_agent_config.json"; }, 2200);
        } catch (e) {
          $("btnCopyPcConfig").textContent = "⚠️ Hãy bôi đen và Ctrl+C thủ công";
        }
      });
    }

    // Lightbox phóng to ảnh hướng dẫn & ảnh sản phẩm
    const lb = $("imgLightbox");
    if (lb) {
      document.querySelectorAll(".guide-shot img, .product-photo-wrap img").forEach((img) => {
        img.addEventListener("click", () => {
          $("imgLightboxSrc").src = img.src;
          $("imgLightboxSrc").alt = img.alt || "";
          const fig = img.closest("figure");
          const cap = fig ? fig.querySelector("figcaption") : null;
          $("imgLightboxCap").textContent = cap ? cap.textContent : (img.alt || "");
          lb.classList.remove("hidden");
        });
      });
      lb.addEventListener("click", () => lb.classList.add("hidden"));
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !lb.classList.contains("hidden")) lb.classList.add("hidden");
      });
    }

    // Tab 4: Web Monitor & Diagnostics
    renderDiagnostics();
    $("btnMonitorConnect").addEventListener("click", connectMonitor);
    $("btnMonitorDisconnect").addEventListener("click", disconnectMonitor);
    $("btnMonitorClear").addEventListener("click", () => {
      appState.monitorRawLines = [];
      appState.diag = createDiagState();
      $("monitorTerminal").textContent = "Đã xóa log. Sẵn sàng nhận dữ liệu mới...";
      renderDiagnostics();
    });
    $("btnMonitorDownload").addEventListener("click", downloadMonitorLog);
    $("btnSampleBootOk").addEventListener("click", () => {
      runLogReplayOrPaste(SAMPLE_LOG_OK, "MẪU KIỂM THỬ OFFLINE: Khởi động Chuẩn (GPIO 8)");
    });
    $("btnSampleBootFault").addEventListener("click", () => {
      runLogReplayOrPaste(SAMPLE_LOG_FAULT, "MẪU KIỂM THỬ OFFLINE: Mô phỏng Đa lỗi (GPIO 46 / 0x24 / Brownout)");
    });
    $("btnTogglePasteLog").addEventListener("click", () => {
      $("pasteLogBox").classList.toggle("hidden");
    });
    $("btnAnalyzePastedLog").addEventListener("click", () => {
      const txt = $("pasteLogInput").value;
      if (!txt.trim()) return;
      runLogReplayOrPaste(txt, "PHÂN TÍCH LOG DÁN THỦ CÔNG");
    });
    $("btnJumpToStudioWithIp").addEventListener("click", () => {
      if (appState.detectedIp) {
        $("robotUrlInput").value = `http://${appState.detectedIp}`;
        updateMixedContentNotice();
      }
      switchTab("studio");
    });

    // Tab 5: Eye Theme Studio
    populateExpressionButtons();
    $("robotUrlInput").value = appState.robotUrl;
    updateMixedContentNotice();

    document.querySelectorAll("#eyeStyleSelector .style-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.studio.eye_style = btn.dataset.style;
        syncStudioControlsFromState();
        if ($("chkAutoSync").checked) pushFaceToRobot();
      });
    });

    const onScaleChange = (raw) => {
      const val = clamp(parseFloat(raw) || 1.0, 0.5, 2.0);
      appState.studio.eye_scale = val;
      syncStudioControlsFromState();
    };
    $("eyeScaleRange").addEventListener("input", (e) => onScaleChange(e.target.value));
    $("eyeScaleInput").addEventListener("change", (e) => {
      onScaleChange(e.target.value);
      if ($("chkAutoSync").checked) pushFaceToRobot();
    });

    $("chkFaceOnly").addEventListener("change", (e) => {
      appState.studio.face_only = e.target.checked;
      if (e.target.checked && Math.abs(appState.studio.eye_scale - 1.0) < 0.01) {
        appState.studio.eye_scale = 1.5;
      }
      syncStudioControlsFromState();
      if ($("chkAutoSync").checked) pushFaceToRobot();
    });
    $("chkSubtitles").addEventListener("change", (e) => {
      appState.studio.subtitles = e.target.checked;
      syncStudioControlsFromState();
      if ($("chkAutoSync").checked) pushFaceToRobot();
    });
    $("chkReflex").addEventListener("change", (e) => {
      appState.studio.reflex = e.target.checked;
      syncStudioControlsFromState();
      if ($("chkAutoSync").checked) pushFaceToRobot();
    });

    $("robotUrlInput").addEventListener("input", updateMixedContentNotice);
    $("btnPresetRobotLocal").addEventListener("click", () => {
      $("robotUrlInput").value = DEFAULT_ROBOT_URL;
      updateMixedContentNotice();
    });
    $("btnPresetDetectedIp").addEventListener("click", () => {
      if (appState.detectedIp) {
        $("robotUrlInput").value = `http://${appState.detectedIp}`;
        updateMixedContentNotice();
      }
    });
    $("btnRobotLoadState").addEventListener("click", loadStateFromRobot);
    $("btnRobotPushFace").addEventListener("click", pushFaceToRobot);
    $("btnCopyFaceJson").addEventListener("click", copyFaceConfigJson);

    syncStudioControlsFromState();
    setInterval(() => {
      if (appState.activeTab === "studio") {
        renderOledFrame(true);
      }
    }, 100);

    // Fetch public Hub status non-blockingly on load
    fetchHubStatus();

    // Expose deterministic read-only diagnostic helpers for automated test verification
    window.XiaoZhiPortal = {
      parseSerialLog,
      validateMcpRegistration,
      buildFacePayload,
      getSampleLogs: () => ({ ok: SAMPLE_LOG_OK, fault: SAMPLE_LOG_FAULT }),
    };
  }

  document.addEventListener("DOMContentLoaded", init);
})();
