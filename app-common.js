(() => {
  const APP_STATE_KEY = "canopyAppStateV1"; /* 레거시 키 — canopy-db 마이그레이션 후 제거됨 */

  /** 서브폴더 HTML에서는 ../, 루트 index.html 에서는 ./ */
  function canopyRoutePrefix() {
    const p = (window.location.pathname || "").replace(/\\/g, "/").toLowerCase();
    if (
      p.includes("/canopy_edit_unified/") ||
      p.includes("/canopy_card_unified/") ||
      p.includes("/canopy_mindmap_unified/") ||
      p.includes("/canopy_home_clean_icons_only/")
    ) {
      return "../";
    }
    return "./";
  }

  const _rp = canopyRoutePrefix();
  const ROUTES = {
    home: `${_rp}index.html`,
    edit: `${_rp}canopy_edit_unified/code.html`,
    editUnified: `${_rp}canopy_edit_unified/code.html`,
    card: `${_rp}canopy_card_unified/code.html`,
    mindmap: `${_rp}canopy_mindmap_unified/code.html`,
    reference: `${_rp}reference.html`,
  };
  /** renderByPage()가 파일 하단보다 먼저 호출되므로 TDZ 방지를 위해 상단에 둠 */
  const MINDMAP_SAT_PAGE_SIZE = 3;
  const NEIGHBOR_CAT_ORDER = { concept: 0, disease: 1, diagnosis: 2, treatment: 3 };

  const CARD_PAGE_SPECIALTIES = [
    { en: "Cardiology", ko: "순환기", featured: true },
    { en: "Pulmonology", ko: "호흡기", featured: false },
    { en: "Gastroenterology", ko: "소화기", featured: false },
    { en: "Nephrology", ko: "신장", featured: false },
    { en: "Endocrinology", ko: "내분비", featured: false },
    { en: "Rheumatology", ko: "류마티스", featured: false },
    { en: "Infectious Disease", ko: "감염", featured: false },
    { en: "Hemato-Oncology", ko: "혈액종양", featured: false },
    { en: "Allergy", ko: "알레르기", featured: false },
    { en: "Obstetrics", ko: "산과", featured: false },
    { en: "Gynecology", ko: "부인과", featured: false },
    { en: "Pediatrics", ko: "소아과", featured: false },
    { en: "Neurology", ko: "신경과", featured: false },
    { en: "Surgery", ko: "외과", featured: false },
    { en: "Psychiatry", ko: "정신과", featured: false },
  ];

  /** 카드 탭·과 필터는 영문 키(Pediatrics 등)로만 묶음. 한글 과명이나 대소문자만 다른 값도 인식 */
  function normalizeSpecialtyToEnglish(raw) {
    const s = String(raw || "").trim();
    if (!s) return "Cardiology";
    const lower = s.toLowerCase();
    for (const spec of CARD_PAGE_SPECIALTIES) {
      if (spec.en === s || spec.ko === s) return spec.en;
      if (spec.en.toLowerCase() === lower) return spec.en;
    }
    return s;
  }

  function resolveSpecialtyForStorage(raw) {
    const n = normalizeSpecialtyToEnglish(raw);
    return CARD_PAGE_SPECIALTIES.some((x) => x.en === n) ? n : "Cardiology";
  }

  /** 저장 스키마: specialties 배열만 사용 (레거시 specialty 는 ensureStateShape 에서 마이그레이션) */
  function getCardSpecialtiesList(card) {
    if (!card) return ["Cardiology"];
    if (Array.isArray(card.specialties) && card.specialties.length) {
      const out = [
        ...new Set(card.specialties.map((s) => resolveSpecialtyForStorage(String(s || "")))),
      ].filter(Boolean);
      if (out.length) return out;
    }
    return ["Cardiology"];
  }

  /** 마이그레이션/임포트 시에만: 구 specialty 문자열 → 배열 */
  function getCardSpecialtiesListWithLegacy(card) {
    if (!card) return ["Cardiology"];
    if (Array.isArray(card.specialties) && card.specialties.length) {
      return normalizeSpecialtiesInput(card.specialties);
    }
    if (typeof card.specialty === "string" && card.specialty.trim()) {
      return normalizeSpecialtiesInput(card.specialty);
    }
    return ["Cardiology"];
  }

  function normalizeSpecialtiesInput(raw) {
    if (Array.isArray(raw)) {
      const out = [
        ...new Set(
          raw.map((s) => resolveSpecialtyForStorage(String(s || "").trim())).filter((x) => x && x.length)
        ),
      ];
      return out.length ? out : ["Cardiology"];
    }
    const s = String(raw || "").trim();
    if (!s) return ["Cardiology"];
    if (/[,，、]/.test(s)) {
      const parts = s
        .split(/[,，、]/)
        .map((x) => x.trim())
        .filter(Boolean);
      if (parts.length) return normalizeSpecialtiesInput(parts);
    }
    return [resolveSpecialtyForStorage(s)];
  }

  /** JSON/IndexedDB에서 온 타임스탬프를 ms 정수로 통일 (문자열 숫자·ISO 날짜 대응) */
  function coerceTimestampMs(raw, fallback) {
    const fb = typeof fallback === "number" && Number.isFinite(fallback) ? Math.floor(fallback) : Date.now();
    if (raw === null || raw === undefined || raw === "") return fb;
    if (typeof raw === "number" && Number.isFinite(raw)) {
      const n = Math.floor(raw);
      return n > 0 ? n : fb;
    }
    if (typeof raw === "bigint") {
      const n = Number(raw);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : fb;
    }
    if (typeof raw === "string") {
      const t = raw.trim();
      if (!t) return fb;
      const num = Number(t);
      if (Number.isFinite(num) && num > 0) return Math.floor(num);
      const parsed = Date.parse(t);
      if (!Number.isNaN(parsed)) return parsed;
    }
    return fb;
  }

  const page = getCurrentPage();
  let state = getDefaultStateFromDOM();
  state.cards = [];
  state.relationships = [];

  const canopyBc =
    typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("canopy-idb-sync") : null;
  if (canopyBc) {
    canopyBc.addEventListener("message", (ev) => {
      if (ev.data && ev.data.type === "canopy-state-changed") window.location.reload();
    });
  }

  function getCurrentPage() {
    const metaPage = (document.querySelector('meta[name="canopy-page"]')?.getAttribute("content") || "")
      .trim()
      .toLowerCase();
    if (metaPage === "mindmap") return "mindmap";
    if (metaPage === "edit_unified") return "edit_unified";
    if (metaPage === "card") return "card";
    if (metaPage === "home") return "home";
    const fromAttr = (document.documentElement.getAttribute("data-canopy-page") || "").trim().toLowerCase();
    if (fromAttr === "mindmap") return "mindmap";
    if (fromAttr === "edit_unified") return "edit_unified";
    if (fromAttr === "card") return "card";
    if (fromAttr === "home") return "home";
    const path = window.location.pathname.toLowerCase();
    const href = (window.location.href || "").toLowerCase();
    const normPath = path.replace(/\\/g, "/");
    if (/\/index\.html$/i.test(normPath) && !normPath.includes("canopy_")) return "home";
    const hay = path.includes("/") ? path : href;
    if (hay.includes("canopy_home_clean_icons_only")) return "home";
    if (hay.includes("canopy_edit_refined")) return "edit";
    if (hay.includes("canopy_edit_unified")) return "edit_unified";
    if (hay.includes("canopy_card_unified")) return "card";
    if (hay.includes("canopy_mindmap_unified") || hay.includes("mindmap_unified")) return "mindmap";
    if (href.includes("canopy_home_clean_icons_only")) return "home";
    if (href.includes("canopy_edit_unified")) return "edit_unified";
    if (href.includes("canopy_card_unified")) return "card";
    if (href.includes("canopy_mindmap_unified") || href.includes("mindmap_unified")) return "mindmap";
    return "unknown";
  }

  /** 마인드맵 HTML이면 true (페이지 문자열이 틀려도 렌더·바인딩에 사용) */
  function isMindmapShellPage() {
    return document.getElementById("mindmap-node-layer") != null;
  }

  /** pointer/touch 이벤트에서 target이 Text 노드일 때 .closest가 없어 터지는 것 방지 */
  function pointerEventTargetEl(ev) {
    const t = ev && ev.target;
    if (!t) return null;
    return t.nodeType === 1 ? t : t.parentElement;
  }

  function navigateTo(routeKey) {
    const target = ROUTES[routeKey];
    if (!target) {
      console.warn("[Canopy] 알 수 없는 화면 키:", routeKey, "— ROUTES에 정의되어 있는지 확인하세요.");
      return;
    }
    window.location.href = target;
  }

  /** bfcache 복원 시 이전 메모리 상태가 남는 경우 방지 (전체 새로고침으로 localStorage와 동기화) */
  window.addEventListener("pageshow", (ev) => {
    if (ev.persisted) window.location.reload();
  });

  /** 레거시 localStorage 동기화(마이그레이션 전 탭만 해당) */
  window.addEventListener("storage", (e) => {
    if (e.key === APP_STATE_KEY && e.newValue) window.location.reload();
  });

  function applyClinicalDemoPack(pack) {
    const cloned = JSON.parse(JSON.stringify(pack));
    const now = Date.now();
    state.relationships = [];
    state.cards = cloned.map((c) => {
      const { connections: _conn, specialty: _sp, ...rest } = c;
      const specs = normalizeSpecialtiesInput(
        Array.isArray(c.specialties) && c.specialties.length ? c.specialties : c.specialty || "Cardiology"
      );
      return {
        ...rest,
        specialties: specs,
        createdAt: typeof c.createdAt === "number" ? c.createdAt : now,
        updatedAt: typeof c.updatedAt === "number" ? c.updatedAt : now,
      };
    });
    const ts = Date.now();
    for (const c of cloned) {
      if (!Array.isArray(c.connections)) continue;
      for (const conn of c.connections) {
        const peerResolved = findCardByConnectionTargetFromList(conn.target, state.cards);
        if (!peerResolved || peerResolved.id === c.id) continue;
        const rid = window.CanopyDB.relIdStable(c.id, peerResolved.id);
        if ((state.relationships || []).some((r) => r.id === rid)) continue;
        state.relationships.push({
          id: rid,
          sourceId: c.id,
          targetId: peerResolved.id,
          type: String(conn.type || "연관"),
          context: String(conn.context || ""),
          createdAt: ts,
          updatedAt: ts,
        });
      }
    }
    state.selectedCardId = state.cards[0].id;
    state.activeEditCardId = state.cards[0].id;
    const c0 = state.cards[0];
    state.diseaseTitle = c0.title;
    state.diseaseSubtitle = c0.subtitle || "";
    state.nodeName = c0.subtitle ? `${c0.title} ${c0.subtitle}`.replace(/\s+/g, " ").trim() : c0.title;
    state.myNote = c0.note || "";
    state.errorNote = c0.errorNote || "";
    state.contraNote = c0.contraNote || "";
    state.cardConnections = connectionsToFormRows(c0.id);
    state.selectedCategory = c0.category || "disease";
    state.selectedSpecialties = normalizeSpecialtiesInput(getCardSpecialtiesList(c0));
  }

  function findCardByConnectionTargetFromList(targetStr, cardList) {
    const want = normalizeConnLabel(targetStr);
    if (!want || want.includes("선택") || want.includes("없음")) return null;
    const list = Array.isArray(cardList) ? cardList : [];
    for (const c of list) {
      for (const key of candidateTargetKeys(c)) {
        if (key && key === want) return c;
      }
    }
    for (const c of list) {
      const t = normalizeConnLabel(c.title || "");
      if (t.length >= 2 && (want === t || want.startsWith(`${t} `) || want.startsWith(`${t}(`))) return c;
    }
    return null;
  }

  function connectionsToFormRows(cardId) {
    return (state.relationships || [])
      .filter((r) => r.sourceId === cardId)
      .map((r) => {
        const peer = (state.cards || []).find((c) => c.id === r.targetId);
        return {
          target: peer ? connectionDisplayNameForCard(peer) : r.targetId,
          context: r.context || "",
          type: r.type || "연관",
        };
      });
  }

  function migrateEmbeddedConnectionsToEdges() {
    if (!window.CanopyDB || typeof window.CanopyDB.relIdStable !== "function") return false;
    let rels = [...(state.relationships || [])];
    const byId = new Map(rels.map((r) => [r.id, r]));
    let changed = false;
    const cards = state.cards || [];
    for (const c of cards) {
      if (!Array.isArray(c.connections) || !c.connections.length) continue;
      for (const conn of c.connections) {
        const peer = findCardByConnectionTarget(conn.target);
        if (!peer) continue;
        const rid = window.CanopyDB.relIdStable(c.id, peer.id);
        if (byId.has(rid)) continue;
        const ts = Date.now();
        const row = {
          id: rid,
          sourceId: c.id,
          targetId: peer.id,
          type: String(conn.type || "연관"),
          context: String(conn.context || ""),
          createdAt: ts,
          updatedAt: ts,
        };
        byId.set(rid, row);
        changed = true;
      }
      delete c.connections;
      changed = true;
    }
    if (changed) state.relationships = Array.from(byId.values());
    return changed;
  }

  function stripCardPersistFields(c) {
    if (!c || typeof c !== "object") return c;
    const { connections: _x, specialty: _y, ...rest } = c;
    return rest;
  }

  function ensureStateShape() {
    const defaults = getDefaultStateFromDOM();
    Object.keys(defaults).forEach((key) => {
      if (typeof state[key] === "undefined") state[key] = defaults[key];
    });

    // 요청사항: 마인드맵 연결(위성) 카드는 "처음 렌더링" 시 항상 접힌 상태여야 함.
    // 따라서 이전 세션에서 펼쳐졌던 값이 persist되어 있어도, 이 화면 진입 시 초기화한다.
    state.mindmapSatelliteExpanded = {};

    const pack = typeof window !== "undefined" && window.CANOPY_CLINICAL_DEMO_PACK;
    const urlSeedClinical = new URLSearchParams(window.location.search).get("seed") === "clinical";
    if (pack && Array.isArray(pack) && pack.length) {
      if (urlSeedClinical || (state._bootstrapEmpty && !state.clinicalDemoSeeded)) {
        applyClinicalDemoPack(pack);
        state.clinicalDemoSeeded = true;
        if (urlSeedClinical) {
          try {
            const nextUrl = new URL(window.location.href);
            nextUrl.searchParams.delete("seed");
            window.history.replaceState({}, "", nextUrl.pathname + nextUrl.search);
          } catch (e) {
            /* ignore */
          }
        }
      }
    }
    delete state._bootstrapEmpty;

    if (!Array.isArray(state.cards) || state.cards.length === 0) {
      state.cards = [makeMainCardFromState()];
    }
    if (!state.selectedCardId) {
      state.selectedCardId = state.cards[0].id;
    }
    if (!state.activeEditCardId) {
      state.activeEditCardId = state.selectedCardId;
    }

    if (!Array.isArray(state.relationships)) state.relationships = [];

    if (Array.isArray(state.cards)) {
      let specialtyNormalized = false;
      state.cards = state.cards.map((c) => {
        const specs = normalizeSpecialtiesInput(getCardSpecialtiesListWithLegacy(c));
        const { specialty: _sp, ...rest } = c;
        const sameSpecs =
          Array.isArray(c.specialties) &&
          c.specialties.length === specs.length &&
          specs.every((x, i) => resolveSpecialtyForStorage(c.specialties[i]) === x);
        if (!sameSpecs || typeof c.specialty === "string") specialtyNormalized = true;
        const out = { ...rest, specialties: specs };
        if (typeof out.createdAt !== "number") out.createdAt = 0;
        if (typeof out.updatedAt !== "number") out.updatedAt = 0;
        return stripCardPersistFields(out);
      });
      if (migrateEmbeddedConnectionsToEdges()) specialtyNormalized = true;
      if (specialtyNormalized) void saveState(state);
    }

    if (typeof state.selectedSpecialty === "string" && state.selectedSpecialty.trim()) {
      state.selectedSpecialties = normalizeSpecialtiesInput(state.selectedSpecialty);
    } else if (!Array.isArray(state.selectedSpecialties)) {
      const ec = (state.cards || []).find((x) => x.id === state.activeEditCardId);
      state.selectedSpecialties = ec
        ? normalizeSpecialtiesInput(getCardSpecialtiesList(ec))
        : ["Cardiology"];
    } else {
      state.selectedSpecialties = normalizeSpecialtiesInput(state.selectedSpecialties);
    }
    if (!state.selectedSpecialties.length) state.selectedSpecialties = ["Cardiology"];
    delete state.selectedSpecialty;
  }

  function getDefaultStateFromDOM() {
    return {
      searchText: getText('input[placeholder*="Search"]') || "",
      diseaseTitle: getText("#preview-title") || getText(".bg-\\[\\#fff5f5\\] h3") || "조기흥분증후군",
      diseaseSubtitle: "(WPW Syndrome)",
      diagnosisTitle: getText(".bg-\\[\\#f8f7ff\\] h3") || "12유도 심전도",
      diagnosisDesc: getText(".bg-\\[\\#f8f7ff\\] p") || "델타 파형(Delta wave) 확인",
      treatmentTitle: getText(".bg-\\[\\#f0fffb\\] h3") || "전극도자 절제술",
      treatmentDesc: getText(".bg-\\[\\#f0fffb\\] p") || "(RFCA)",
      conceptTitle: getText(".bg-\\[\\#f4faff\\] h3") || "부회로",
      conceptSubtitle: getText(".bg-\\[\\#f4faff\\] p") || "(Accessory Pathway)",
      nodeName: getText("#node-name") || "조기흥분증후군 (WPW Syndrome)",
      myNote: getText("#my-note") || "",
      errorNote: getText("#error-note") || "",
      contraNote: getText("#contra-note") || "WPW + AFib 환자에서 Verapamil, Diltiazem, Digoxin 사용 금지.",
      selectedCategory: "disease",
      selectedSpecialties: ["Cardiology"],
      cardConnections: [{ target: "심방세동 (AFib)", context: "금기 약물 주의" }],
      cards: [],
      selectedCardId: "card-wpw",
      activeEditCardId: "card-wpw",
      cardFilterText: "",
      cardFilterCategory: "all",
      cardFilterSpecialty: "all",
      mindmapNodePositions: {},
      homeOpenCardId: "",
      mindmapNeighborCategory: "all",
      mindmapSatellitePageByCard: {},
      /** 메인 카드 id → 위성 globalIdx 문자열 → 펼침 여부 */
      mindmapSatelliteExpanded: {},
      relationships: [],
    };
  }

  function makeMainCardFromState() {
    const now = Date.now();
    const existing = (state.cards || []).find((c) => c.id === (state.activeEditCardId || ""));
    const existingSpecs = existing ? getCardSpecialtiesList(existing) : ["Cardiology"];
    const fromState =
      Array.isArray(state.selectedSpecialties) && state.selectedSpecialties.length
        ? state.selectedSpecialties
        : existingSpecs;
    const specs = normalizeSpecialtiesInput(fromState);
    return {
      id: state.activeEditCardId || "card-wpw",
      title: state.diseaseTitle || "조기흥분증후군",
      subtitle: state.diseaseSubtitle || "(WPW Syndrome)",
      category: state.selectedCategory || "disease",
      specialties: specs,
      note: state.myNote || "",
      errorNote: state.errorNote || "",
      contraNote: state.contraNote || "",
      createdAt: existing && typeof existing.createdAt === "number" ? existing.createdAt : now,
      updatedAt: now,
    };
  }

  function normalizeConnLabel(s) {
    return String(s || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function connectionDisplayNameForCard(card) {
    if (!card) return "";
    const t = (card.title || "").trim();
    const st = (card.subtitle || "").trim();
    if (!st) return t;
    return `${t} ${st}`.replace(/\s+/g, " ").trim();
  }

  function candidateTargetKeys(card) {
    const keys = new Set();
    if (!card) return keys;
    const t = (card.title || "").trim();
    const st = (card.subtitle || "").trim();
    if (t) keys.add(normalizeConnLabel(t));
    if (st) keys.add(normalizeConnLabel(st));
    if (t && st) keys.add(normalizeConnLabel(`${t} ${st}`));
    return keys;
  }

  function findCardByConnectionTarget(targetStr) {
    const want = normalizeConnLabel(targetStr);
    if (!want || want.includes("선택") || want.includes("없음")) return null;
    for (const c of state.cards || []) {
      for (const key of candidateTargetKeys(c)) {
        if (key && key === want) return c;
      }
    }
    for (const c of state.cards || []) {
      const t = normalizeConnLabel(c.title || "");
      if (t.length >= 2 && (want === t || want.startsWith(`${t} `) || want.startsWith(`${t}(`))) return c;
    }
    return null;
  }

  function targetsMatchConn(a, b) {
    return normalizeConnLabel(a) === normalizeConnLabel(b);
  }

  function relationshipExists(sourceId, targetId) {
    return (state.relationships || []).some((r) => r.sourceId === sourceId && r.targetId === targetId);
  }

  function replaceOutgoingRelationships(sourceId, conns) {
    if (!window.CanopyDB || typeof window.CanopyDB.relIdStable !== "function") return;
    const now = Date.now();
    state.relationships = (state.relationships || []).filter((r) => r.sourceId !== sourceId);
    for (const c of conns || []) {
      const peer = findCardByConnectionTarget(c.target);
      if (!peer) continue;
      const id = window.CanopyDB.relIdStable(sourceId, peer.id);
      state.relationships.push({
        id,
        sourceId,
        targetId: peer.id,
        type: String(c.type || "연관").trim(),
        context: String(c.context || "").trim(),
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  function addReciprocalRelationship(peer, sourceCard, type) {
    if (!peer || !sourceCard || peer.id === sourceCard.id) return;
    if (!window.CanopyDB || typeof window.CanopyDB.relIdStable !== "function") return;
    if (relationshipExists(peer.id, sourceCard.id)) return;
    const now = Date.now();
    const id = window.CanopyDB.relIdStable(peer.id, sourceCard.id);
    const srcTitle = (sourceCard.title || "카드").trim();
    state.relationships.push({
      id,
      sourceId: peer.id,
      targetId: sourceCard.id,
      type: type || "연관",
      context: `「${srcTitle}」와 상호 연결`,
      createdAt: now,
      updatedAt: now,
    });
  }

  function removeReciprocalRelationshipPeerToMain(peer, mainCardId) {
    if (!peer || !mainCardId || !window.CanopyDB) return;
    const id = window.CanopyDB.relIdStable(peer.id, mainCardId);
    state.relationships = (state.relationships || []).filter((r) => r.id !== id);
  }

  function populateConnectionNodeSelect() {
    const nodeSelect = document.querySelector("#connection-node-select");
    if (!nodeSelect) return;
    const currentId = state.activeEditCardId || "";
    const cards = Array.isArray(state.cards) ? state.cards : [];
    nodeSelect.innerHTML = "";
    const ph = document.createElement("option");
    ph.value = "";
    ph.disabled = true;
    ph.selected = true;
    ph.textContent = "다른 카드를 선택하세요";
    nodeSelect.appendChild(ph);
    cards.forEach((c) => {
      if (c.id === currentId) return;
      const label = connectionDisplayNameForCard(c);
      if (!label) return;
      const opt = document.createElement("option");
      opt.value = label;
      opt.textContent = label;
      nodeSelect.appendChild(opt);
    });
  }

  async function saveState(nextState) {
    try {
      if (window.CanopyDB && typeof window.CanopyDB.persist === "function") {
        await window.CanopyDB.persist(nextState);
        canopyBc?.postMessage({ type: "canopy-state-changed", t: Date.now() });
      }
    } catch (err) {
      console.error("[Canopy] IndexedDB 저장 실패:", err);
      alert("저장 공간이 부족하거나 브라우저가 저장을 막았습니다. 카드를 JSON으로 내보내 백업한 뒤 다시 시도해 주세요.");
    }
  }

  /** persist 직후 메모리 state를 DB와 다시 맞춤 (임포트 병합 직후 레이스·불일치 방지) */
  async function reloadStateFromIndexedDb() {
    if (!window.CanopyDB || typeof window.CanopyDB.loadFullState !== "function") return;
    const loaded = await window.CanopyDB.loadFullState();
    const ui = loaded && loaded.ui && typeof loaded.ui === "object" ? loaded.ui : {};
    Object.assign(state, ui);
    state.cards = Array.isArray(loaded.cards) ? loaded.cards : [];
    state.relationships = Array.isArray(loaded.relationships) ? loaded.relationships : [];
  }

  function updateState(key, value) {
    state[key] = value;
    void saveState(state);
  }

  function getText(selector) {
    const element = document.querySelector(selector);
    if (!element) return "";
    if ("value" in element) return element.value || "";
    return (element.textContent || "").trim();
  }

  function bindBottomNavigation() {
    const nav = document.querySelector("nav");
    if (!nav) return;
    nav.querySelectorAll("a").forEach((anchor) => {
      const icon = anchor.querySelector(".material-symbols-outlined");
      const iconName = (icon?.textContent || "").trim();
      if (iconName === "home") anchor.href = ROUTES.home;
      if (iconName === "edit_note") anchor.href = ROUTES.editUnified;
      if (iconName === "layers" || iconName === "style") anchor.href = ROUTES.card;
      if (iconName === "hub" || iconName === "account_tree") anchor.href = ROUTES.mindmap;
      if (iconName === "menu_book") anchor.href = ROUTES.reference;
    });
  }

  function bindGenericRouteButtons() {
    const textRouteMap = {
      "완료": "home",
      "done": "home",
      "뒤로 가기": "card",
      "back": "card",
      "view full report": "home",
    };
    document.querySelectorAll("button, a").forEach((element) => {
      const label = (element.textContent || "").trim().toLowerCase();
      const route = textRouteMap[label];
      if (!route) return;
      element.addEventListener("click", (event) => {
        event.preventDefault();
        navigateTo(route);
      });
    });
  }

  function bindPageSpecificRouting() {
    if (page === "home" && !isMindmapShellPage()) return;

    if (page === "mindmap" || isMindmapShellPage()) {
      bindMindmapSatellitePager();

      const backButton = document.querySelector('span[data-icon="arrow_back"]')?.closest("button");
      if (backButton) {
        backButton.addEventListener("click", (event) => {
          event.preventDefault();
          navigateTo("card");
        });
      }
      const mindmapContainer = document.querySelector("#mindmap-node-layer");
      if (mindmapContainer && !mindmapContainer.dataset.mindmapEditDelegate) {
        mindmapContainer.dataset.mindmapEditDelegate = "1";
        const runMindmapPromoteOrEdit = (e) => {
          const el = pointerEventTargetEl(e);
          if (!el) return;
          const collapse = el.closest("[data-mindmap-collapse]");
          if (collapse) {
            e.preventDefault();
            e.stopPropagation();
            const idx = collapse.getAttribute("data-mindmap-collapse");
            if (idx == null) return;
            const main = getMindmapMainCardForView();
            if (!main) return;
            state.mindmapSatelliteExpanded = state.mindmapSatelliteExpanded || {};
            state.mindmapSatelliteExpanded[main.id] = state.mindmapSatelliteExpanded[main.id] || {};
            delete state.mindmapSatelliteExpanded[main.id][String(idx)];
            void saveState(state);
            renderByPage();
            return;
          }
          const promote = el.closest("[data-mindmap-promote]");
          if (promote) {
            e.preventDefault();
            e.stopPropagation();
            const id = promote.getAttribute("data-mindmap-promote");
            if (!id) return;
            const targetCard = (state.cards || []).find((c) => c.id === id);
            if (!targetCard) return;
            state.selectedCardId = id;
            void saveState(state);
            renderByPage();
            return;
          }
        };
        mindmapContainer.addEventListener("click", runMindmapPromoteOrEdit);
      }
      bindMindmapCanvasBackgroundCollapse();
      const editPencil = document.querySelector('main .z-20 span[data-icon="edit"]');
      if (editPencil) {
        editPencil.style.cursor = "pointer";
        editPencil.addEventListener("click", async (event) => {
          event.preventDefault();
          event.stopPropagation();
          applyCardToEditState(getSelectedCard());
          await saveState(state);
          navigateTo("editUnified");
        });
      }
    }

    if (page === "edit_unified" || page === "edit") {
      const backButton = document.querySelector("header button");
      if (backButton) {
        backButton.addEventListener("click", (event) => {
          event.preventDefault();
          navigateTo("home");
        });
      }
    }

    if (page === "edit_unified") {
      const doneButton = document.querySelector("#save-card-btn");
      const createButton = document.querySelector("#create-card-btn");
      const newCardEditBtn = document.querySelector("#new-card-edit-btn");
      const deleteEditBtn = document.querySelector("#edit-delete-card-btn");
      if (doneButton) {
        doneButton.addEventListener("click", (event) => {
          event.preventDefault();
          upsertMainCard();
          navigateTo("card");
        });
      }
      if (createButton) {
        createButton.addEventListener("click", (event) => {
          event.preventDefault();
          createNewCardFromForm();
        });
      }
      if (newCardEditBtn && !newCardEditBtn.dataset.boundNewCardEdit) {
        newCardEditBtn.dataset.boundNewCardEdit = "1";
        newCardEditBtn.addEventListener("click", (event) => {
          event.preventDefault();
          createNewCardFromForm();
        });
      }
      if (deleteEditBtn && !deleteEditBtn.dataset.boundDelete) {
        deleteEditBtn.dataset.boundDelete = "1";
        deleteEditBtn.addEventListener("click", (event) => {
          event.preventDefault();
          if (!confirm("이 카드를 삭제할까요? 삭제되면 복구할 수 없습니다.")) return;
          const id = state.activeEditCardId;
          if (!id || !deleteCardById(id)) return;
          navigateTo("card");
        });
      }
    }

    if (page === "card") bindCardClickToMindmap();
  }

  function bindEditableFields() {
    if (page === "edit_unified") {
      bindEditUnifiedInputs();
      return;
    }
    if (page !== "edit" && page !== "card") return;

    const searchInput = document.querySelector('input[placeholder*="Search"]');
    if (searchInput) {
      searchInput.value = state.searchText || "";
      searchInput.addEventListener("input", (event) => updateState("searchText", event.target.value));
    }
  }

  function updateCategoryButtonVisuals() {
    const categoryButtons = Array.from(document.querySelectorAll("section .font-en"))
      .map((el) => el.closest("button"))
      .filter(Boolean);
    categoryButtons.forEach((button) => {
      const text = ((button.textContent || "").match(/concept|disease|diagnosis|treatment/i) || ["disease"])[0].toLowerCase();
      const isActive = text === (state.selectedCategory || "disease");
      button.classList.toggle("bg-tertiary", isActive);
      button.classList.toggle("text-on-tertiary", isActive);
      button.classList.toggle("shadow-lg", isActive);
      button.classList.toggle("bg-white", !isActive);
      button.classList.toggle("text-slate-500", !isActive);
    });
  }

  function syncSpecialtyCheckboxesOnly() {
    const host = document.querySelector("#card-specialties-checkboxes");
    if (!host) return;
    const editing = (state.cards || []).find((c) => c.id === state.activeEditCardId);
    const current = normalizeSpecialtiesInput(
      Array.isArray(state.selectedSpecialties) && state.selectedSpecialties.length
        ? state.selectedSpecialties
        : getCardSpecialtiesList(editing)
    );
    state.selectedSpecialties = current;
    host.querySelectorAll(".card-spec-cb").forEach((cb) => {
      cb.checked = current.includes(cb.value);
    });
  }

  /** bindEditUnifiedInputs와 동일한 필드에 state 값을 다시 박음 (임포트·DB 리로드 후 DOM 고착 방지) */
  function syncEditUnifiedUiFromState() {
    if (page !== "edit_unified") return;
    const nodeNameInput = document.querySelector("#node-name");
    const myNoteInput = document.querySelector("#my-note");
    const errorNoteInput = document.querySelector("#error-note");
    const contraNoteInput = document.querySelector("#contra-note");
    const previewTitle = document.querySelector("#preview-title");
    const previewNote = document.querySelector("#preview-note");
    const previewErrorNote = document.querySelector(".bg-tertiary\\/5 p.text-\\[14px\\]");
    const previewContra = document.querySelector(".bg-error\\/5 .font-bold.text-on-surface\\/80");
    if (nodeNameInput) nodeNameInput.value = state.nodeName || "";
    if (myNoteInput) myNoteInput.value = state.myNote || "";
    if (errorNoteInput) errorNoteInput.value = state.errorNote || "";
    if (contraNoteInput) contraNoteInput.value = state.contraNote || "";
    if (previewTitle) previewTitle.textContent = state.diseaseTitle || "";
    if (previewNote) previewNote.textContent = state.myNote || "";
    if (previewErrorNote) previewErrorNote.textContent = state.errorNote || "";
    if (previewContra) previewContra.textContent = state.contraNote || "";
    syncSpecialtyCheckboxesOnly();
    updateCategoryButtonVisuals();
    populateConnectionNodeSelect();
    renderConnectionList();
    renderPreviewConnectionSummary();
  }

  function bindEditUnifiedInputs() {
    const nodeNameInput = document.querySelector("#node-name");
    const myNoteInput = document.querySelector("#my-note");
    const errorNoteInput = document.querySelector("#error-note");
    const contraNoteInput = document.querySelector("#contra-note");
    const connectionContextInput = document.querySelector("#connection-context");
    const connectionTypeSelect = document.querySelector("#connection-type");
    const connectionNodeSelect = document.querySelector("#connection-node-select");
    const previewTitle = document.querySelector("#preview-title");
    const previewNote = document.querySelector("#preview-note");
    const previewErrorNote = document.querySelector(".bg-tertiary\\/5 p.text-\\[14px\\]");
    const previewContra = document.querySelector(".bg-error\\/5 .font-bold.text-on-surface\\/80");

    if (nodeNameInput) nodeNameInput.value = state.nodeName || "";
    if (myNoteInput) myNoteInput.value = state.myNote || "";
    if (errorNoteInput) errorNoteInput.value = state.errorNote || "";
    if (contraNoteInput) contraNoteInput.value = state.contraNote || "";
    if (previewTitle) previewTitle.textContent = state.diseaseTitle || "";
    if (previewNote) previewNote.textContent = state.myNote || "";
    if (previewErrorNote) previewErrorNote.textContent = state.errorNote || "";
    if (previewContra) previewContra.textContent = state.contraNote || "";

    bindCardSpecialtiesField();
    bindCategorySelection();
    populateConnectionNodeSelect();
    renderConnectionList();
    renderPreviewConnectionSummary();
    bindAddConnection();

    if (nodeNameInput) {
      nodeNameInput.addEventListener("input", (event) => {
        const value = event.target.value;
        updateState("nodeName", value);
        const parsed = parseNodeName(value);
        updateState("diseaseTitle", parsed.title);
        updateState("diseaseSubtitle", parsed.subtitle);
        if (previewTitle) previewTitle.textContent = parsed.title;
        upsertMainCard();
      });
    }
    if (myNoteInput) {
      myNoteInput.addEventListener("input", (event) => {
        const value = event.target.value;
        updateState("myNote", value);
        if (previewNote) previewNote.textContent = value;
        upsertMainCard();
      });
    }
    if (errorNoteInput) {
      errorNoteInput.addEventListener("input", (event) => {
        const value = event.target.value;
        updateState("errorNote", value);
        if (previewErrorNote) previewErrorNote.textContent = value;
        upsertMainCard();
      });
    }
    if (contraNoteInput) {
      contraNoteInput.addEventListener("input", (event) => {
        const value = event.target.value;
        updateState("contraNote", value);
        if (previewContra) previewContra.textContent = value;
        upsertMainCard();
      });
    }

    // iOS/iPadOS(특히 Safari 계열)에서 focus 시 스크롤이 과하게 위로 점프하는 현상 완화
    const focusTargets = [
      nodeNameInput,
      myNoteInput,
      errorNoteInput,
      contraNoteInput,
      connectionContextInput,
      connectionTypeSelect,
      connectionNodeSelect,
    ].filter(Boolean);

    focusTargets.forEach((el) => {
      if (el.dataset && el.dataset.boundFocusScrollFix === "1") return;
      if (el.dataset) el.dataset.boundFocusScrollFix = "1";
      el.addEventListener(
        "focus",
        () => {
          setTimeout(() => {
            try {
              // 'nearest'로 지정해서 불필요한 상단 점프를 줄임
              el.scrollIntoView({ block: "nearest", inline: "nearest" });
            } catch (e) {
              /* ignore */
            }
          }, 0);
        },
        { passive: true }
      );
    });
  }

  function bindCardSpecialtiesField() {
    const host = document.querySelector("#card-specialties-checkboxes");
    if (!host) return;
    if (!host.dataset.boundSpecCbs) {
      host.dataset.boundSpecCbs = "1";
      host.innerHTML = CARD_PAGE_SPECIALTIES.map(
        (s) =>
          `<label class="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl border border-outline-variant/25 bg-white text-[11px] font-bold cursor-pointer select-none">
            <input type="checkbox" class="card-spec-cb rounded border-outline-variant shrink-0" value="${escapeHtml(s.en)}"/>
            <span class="font-ko">${escapeHtml(s.ko)}</span><span class="text-outline font-en text-[10px]">${escapeHtml(s.en)}</span>
          </label>`
      ).join("");
      host.querySelectorAll(".card-spec-cb").forEach((cb) => {
        cb.addEventListener("change", () => {
          let list = [...host.querySelectorAll(".card-spec-cb:checked")].map((x) => x.value);
          if (!list.length) list = ["Cardiology"];
          const next = normalizeSpecialtiesInput(list);
          state.selectedSpecialties = next;
          host.querySelectorAll(".card-spec-cb").forEach((x) => {
            x.checked = next.includes(x.value);
          });
          void saveState(state);
          upsertMainCard();
        });
      });
    }
    const editing = (state.cards || []).find((c) => c.id === state.activeEditCardId);
    const current = normalizeSpecialtiesInput(
      Array.isArray(state.selectedSpecialties) && state.selectedSpecialties.length
        ? state.selectedSpecialties
        : getCardSpecialtiesList(editing)
    );
    state.selectedSpecialties = current;
    host.querySelectorAll(".card-spec-cb").forEach((cb) => {
      cb.checked = current.includes(cb.value);
    });
    void saveState(state);
  }

  function bindCategorySelection() {
    const categoryButtons = Array.from(document.querySelectorAll("section .font-en")).map((el) => el.closest("button")).filter(Boolean);
    categoryButtons.forEach((button) => {
      const text = ((button.textContent || "").match(/concept|disease|diagnosis|treatment/i) || ["disease"])[0].toLowerCase();
      const isActive = text === (state.selectedCategory || "disease");
      button.classList.toggle("bg-tertiary", isActive);
      button.classList.toggle("text-on-tertiary", isActive);
      button.classList.toggle("shadow-lg", isActive);
      button.classList.toggle("bg-white", !isActive);
      button.classList.toggle("text-slate-500", !isActive);

      button.addEventListener("click", (event) => {
        event.preventDefault();
        updateState("selectedCategory", text);
        upsertMainCard();
        bindCategorySelection();
      });
    });
  }

  function bindAddConnection() {
    const addButton = document.querySelector("#add-connection-btn");
    const contextInput = document.querySelector("#connection-context");
    const typeSelect = document.querySelector("#connection-type");
    const nodeSelect = document.querySelector("#connection-node-select");
    if (!addButton || !contextInput || !nodeSelect || !typeSelect) return;

    addButton.addEventListener("click", (event) => {
      event.preventDefault();
      const target = (nodeSelect.value || "").trim();
      const context = (contextInput.value || "").trim();
      const type = (typeSelect.value || "연관").trim();
      if (!target) return;
      const next = Array.isArray(state.cardConnections) ? [...state.cardConnections] : [];
      next.push({ target, context: context || "연결 맥락 없음", type });
      updateState("cardConnections", next);
      const draftSource = makeMainCardFromState();
      const peer = findCardByConnectionTarget(target);
      addReciprocalRelationship(peer, draftSource, type);
      upsertMainCard();
      contextInput.value = "";
      nodeSelect.selectedIndex = 0;
      renderConnectionList();
      renderPreviewConnectionSummary();
    });
  }

  function renderPreviewConnectionSummary() {
    const el = document.querySelector("#preview-connection-text");
    if (!el || page !== "edit_unified") return;
    const connections = Array.isArray(state.cardConnections) ? state.cardConnections : [];
    if (!connections.length) {
      el.textContent = "연결 없음";
      return;
    }
    const parts = connections.map((c) => (c.target || "").trim()).filter(Boolean);
    el.textContent = parts.length ? parts.join(" · ") : "연결 없음";
  }

  function renderConnectionList() {
    const list = document.querySelector("#connection-rows-host");
    if (!list || page !== "edit_unified") return;
    list.innerHTML = "";
    const connections = Array.isArray(state.cardConnections) ? state.cardConnections : [];
    connections.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "flex items-center justify-between bg-surface-container-low p-5 rounded-[1.5rem] border border-outline-variant/10";
      row.innerHTML = `
        <div class="flex flex-col">
          <span class="text-[10px] font-bold text-primary/50 uppercase font-en tracking-wider mb-0.5">Connected to</span>
          <span class="text-[15px] font-bold text-primary font-ko">${escapeHtml(item.target)}</span>
          <span class="text-[11px] text-slate-400 mt-1 font-ko">맥락: ${escapeHtml(item.context || "연결 맥락 없음")}</span>
          <div class="flex gap-2 mt-2">
            <span class="text-[10px] px-2 py-1 rounded-full bg-primary/10 text-primary font-bold">${escapeHtml(item.type || "연관")}</span>
          </div>
        </div>
        <button data-idx="${index}" class="w-10 h-10 flex items-center justify-center text-error/40 hover:text-error hover:bg-error/5 rounded-full transition-all">
          <span class="material-symbols-outlined text-xl">delete</span>
        </button>
      `;
      list.appendChild(row);
    });
    list.querySelectorAll("button[data-idx]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        const idx = Number(button.getAttribute("data-idx"));
        const removed = state.cardConnections[idx];
        const sourceLabel = connectionDisplayNameForCard({
          title: state.diseaseTitle,
          subtitle: state.diseaseSubtitle,
        });
        const next = [...state.cardConnections];
        next.splice(idx, 1);
        updateState("cardConnections", next);
        if (removed) {
          const peer = findCardByConnectionTarget(removed.target);
          if (peer) removeReciprocalRelationshipPeerToMain(peer, state.activeEditCardId);
        }
        upsertMainCard();
        renderConnectionList();
        renderPreviewConnectionSummary();
      });
    });
    renderPreviewConnectionSummary();
  }

  function upsertMainCard() {
    const card = makeMainCardFromState();
    const idx = state.cards.findIndex((item) => item.id === card.id);
    if (idx >= 0) state.cards[idx] = card;
    else state.cards.unshift(card);
    state.selectedCardId = card.id;
    replaceOutgoingRelationships(card.id, state.cardConnections || []);
    void saveState(state);
  }

  function createNewCardFromForm() {
    const newId = `card-${Date.now()}`;
    state.activeEditCardId = newId;
    state.nodeName = "";
    state.diseaseTitle = "";
    state.diseaseSubtitle = "(영문명)";
    state.selectedCategory = "disease";
    state.myNote = "";
    state.errorNote = "";
    state.contraNote = "";
    state.cardConnections = [];
    state.selectedSpecialties = ["Cardiology"];
    const newCard = makeMainCardFromState();
    state.cards.unshift(newCard);
    state.selectedCardId = newId;
    replaceOutgoingRelationships(newId, []);
    void saveState(state);

    const nodeNameInput = document.querySelector("#node-name");
    const myNoteInput = document.querySelector("#my-note");
    const errorNoteInput = document.querySelector("#error-note");
    const contraNoteInput = document.querySelector("#contra-note");
    const previewTitle = document.querySelector("#preview-title");
    const previewNote = document.querySelector("#preview-note");
    const previewErrorNote = document.querySelector(".bg-tertiary\\/5 p.text-\\[14px\\]");
    const previewContra = document.querySelector(".bg-error\\/5 .font-bold.text-on-surface\\/80");
    if (nodeNameInput) nodeNameInput.value = "";
    if (myNoteInput) myNoteInput.value = "";
    if (errorNoteInput) errorNoteInput.value = "";
    if (contraNoteInput) contraNoteInput.value = "";
    if (previewTitle) previewTitle.textContent = "새 카드";
    if (previewNote) previewNote.textContent = "";
    if (previewErrorNote) previewErrorNote.textContent = "";
    if (previewContra) previewContra.textContent = "";
    const specHost = document.querySelector("#card-specialties-checkboxes");
    if (specHost) {
      const cur = normalizeSpecialtiesInput(state.selectedSpecialties || ["Cardiology"]);
      specHost.querySelectorAll(".card-spec-cb").forEach((cb) => {
        cb.checked = cur.includes(cb.value);
      });
    }

    // 관계 입력 파트도 이전 값이 남지 않게 초기화
    const connectionContextInput = document.querySelector("#connection-context");
    const connectionTypeSelect = document.querySelector("#connection-type");
    if (connectionContextInput) connectionContextInput.value = "";
    if (connectionTypeSelect) connectionTypeSelect.value = "연관";

    // 카테고리 버튼(개념/질환/진단/치료)도 새 카드 기준으로 시각 초기화(클릭 이벤트 재바인딩 없이 class만 동기화)
    const categoryButtons = Array.from(document.querySelectorAll("section .font-en"))
      .map((el) => el.closest("button"))
      .filter(Boolean);
    categoryButtons.forEach((button) => {
      const text = ((button.textContent || "").match(/concept|disease|diagnosis|treatment/i) || ["disease"])[0].toLowerCase();
      const isActive = text === (state.selectedCategory || "disease");
      button.classList.toggle("bg-tertiary", isActive);
      button.classList.toggle("text-on-tertiary", isActive);
      button.classList.toggle("shadow-lg", isActive);
      button.classList.toggle("bg-white", !isActive);
      button.classList.toggle("text-slate-500", !isActive);
    });

    populateConnectionNodeSelect();
    renderConnectionList();
    renderPreviewConnectionSummary();

    // 새 카드 시작 시, 첫 입력 필드에 포커스를 주되 스크롤 튐은 focus 고정 로직으로 완화
    setTimeout(() => {
      try {
        nodeNameInput?.focus?.();
      } catch (e) {
        /* ignore */
      }
    }, 0);
  }

  function bindCardClickToMindmap() {
    const cards = document.querySelectorAll("[data-card-id]");
    cards.forEach((card) => {
      card.style.cursor = "pointer";
      card.addEventListener("click", () => {
        const cardId = card.getAttribute("data-card-id");
        showCardDetailModal(cardId || state.selectedCardId);
      });
    });
  }

  function deleteCardById(cardId) {
    const id = String(cardId || "").trim();
    if (!id) return false;
    const list = [...(state.cards || [])];
    const idx = list.findIndex((c) => c.id === id);
    if (idx < 0) return false;
    list.splice(idx, 1);
    state.cards = list;
    state.relationships = (state.relationships || []).filter((r) => r.sourceId !== id && r.targetId !== id);
    if (state.mindmapNodePositions && state.mindmapNodePositions[id]) {
      delete state.mindmapNodePositions[id];
    }
    if (state.mindmapSatellitePageByCard && state.mindmapSatellitePageByCard[id]) {
      delete state.mindmapSatellitePageByCard[id];
    }
    if (state.mindmapSatelliteExpanded && state.mindmapSatelliteExpanded[id]) {
      delete state.mindmapSatelliteExpanded[id];
    }
    if (!state.cards.length) {
      state.activeEditCardId = `card-${Date.now()}`;
      state.selectedCardId = state.activeEditCardId;
      state.cards = [makeMainCardFromState()];
    } else {
      if (state.selectedCardId === id) state.selectedCardId = state.cards[0].id;
      if (state.activeEditCardId === id) state.activeEditCardId = state.cards[0].id;
    }
    void saveState(state);
    return true;
  }

  function showCardDetailModal(cardId) {
    const card = (state.cards || []).find((item) => item.id === cardId);
    if (!card) return;
    let modal = document.querySelector("#card-detail-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "card-detail-modal";
      modal.className = "fixed inset-0 z-[80] bg-black/35 backdrop-blur-sm flex items-center justify-center p-6";
      document.body.appendChild(modal);
    }
    const neighborItems = getMindmapNeighborItems(card);
    const connHtml = neighborItems.length
      ? neighborItems
          .map((item, i) => {
            const title = item.peerCard
              ? escapeHtml(item.peerCard.title || item.displayTarget || "")
              : escapeHtml(item.target || "");
            const mode = item.perspectiveMode || "forward";
            let body = "";
            if (mode === "reverse_only") {
              body = `<span class="block text-[11px] text-on-surface-variant mt-0.5">🔄 ${escapeHtml((item.context || "").trim())}</span>`;
            } else if (mode === "both") {
              body = `<span class="block text-[11px] text-on-surface-variant mt-0.5">${escapeHtml((item.context || "").trim())}</span>
                <span class="block text-[11px] text-on-surface-variant mt-1">🔄 ${escapeHtml((item.reverseContext || "").trim())}</span>`;
            } else {
              body = `<span class="block text-[11px] text-on-surface-variant mt-0.5">${escapeHtml((item.context || "").trim())}</span>`;
            }
            return `<li class="text-[12px] leading-snug border-b border-outline-variant/10 pb-1.5 mb-1.5 last:border-0 last:pb-0 last:mb-0">
            <span class="font-semibold text-primary">${i + 1}. ${title}</span>
            ${body}
            <span class="inline-flex gap-1 mt-1">
              <span class="text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold">${escapeHtml(item.type || "연관")}</span>
            </span>
          </li>`;
          })
          .join("")
      : "";

    modal.innerHTML = `
      <div class="w-full max-w-2xl max-h-[min(92vh,720px)] bg-white rounded-3xl shadow-2xl border border-outline-variant/20 flex flex-col overflow-hidden">
        <div class="shrink-0 px-5 pt-4 pb-3 border-b border-outline-variant/10 flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h3 class="text-lg font-bold text-primary leading-snug break-words">${escapeHtml(card.title || "제목 없음")}</h3>
            <p class="text-xs text-secondary italic mt-1 whitespace-pre-wrap break-words">${escapeHtml(card.subtitle || "")}</p>
          </div>
          <button id="close-card-modal" type="button" class="shrink-0 w-9 h-9 rounded-full hover:bg-surface-container-low flex items-center justify-center"><span class="material-symbols-outlined text-[20px]">close</span></button>
        </div>
        <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-3">
          <div>
            <p class="text-[10px] font-bold uppercase tracking-wider text-outline mb-1">나의 노트</p>
            <div class="text-[13px] leading-relaxed text-on-surface whitespace-pre-wrap break-words rounded-2xl bg-surface-container-low/40 px-3 py-2.5 border border-outline-variant/10 max-h-[28vh] overflow-y-auto">${escapeHtml(card.note || "—")}</div>
          </div>
          <div>
            <p class="text-[10px] font-bold uppercase tracking-wider text-tertiary/80 mb-1">오답 노트</p>
            <div class="text-[12px] leading-relaxed text-on-surface-variant whitespace-pre-wrap break-words rounded-2xl bg-tertiary/5 px-3 py-2.5 border border-tertiary/10 max-h-[22vh] overflow-y-auto">${escapeHtml(card.errorNote || "—")}</div>
          </div>
          <div>
            <p class="text-[10px] font-bold uppercase tracking-wider text-error/70 mb-1">금기</p>
            <div class="text-[12px] leading-relaxed text-error/90 whitespace-pre-wrap break-words rounded-2xl bg-error/5 px-3 py-2.5 border border-error/10 max-h-[18vh] overflow-y-auto">${escapeHtml(card.contraNote || "—")}</div>
          </div>
          <div>
            <p class="text-[10px] font-bold uppercase tracking-wider text-outline mb-1">연결 (${neighborItems.length}개)</p>
            <ul class="rounded-2xl bg-white border border-outline-variant/15 px-3 py-2 max-h-[24vh] overflow-y-auto">${connHtml || '<li class="text-[12px] text-outline">연결 없음</li>'}</ul>
          </div>
        </div>
        <div class="shrink-0 px-5 py-3 border-t border-outline-variant/10 bg-white/95">
          <div class="flex flex-wrap gap-2">
            <button type="button" id="export-single-btn" class="flex-1 min-w-[6.5rem] bg-white border border-primary/25 text-primary text-sm font-bold rounded-2xl py-2.5">TXT 추출</button>
            <button type="button" id="goto-edit-btn" class="flex-1 min-w-[6.5rem] bg-white border border-outline-variant/40 text-on-surface text-sm font-bold rounded-2xl py-2.5">수정</button>
            <button type="button" id="goto-mindmap-btn" class="flex-1 min-w-[6.5rem] bg-primary text-white text-sm font-bold rounded-2xl py-2.5">마인드맵 보기</button>
            <button type="button" id="delete-card-btn" class="flex-1 min-w-[6.5rem] bg-white border border-error/35 text-error text-sm font-bold rounded-2xl py-2.5">삭제</button>
          </div>
        </div>
      </div>
    `;
    modal.querySelector("#close-card-modal")?.addEventListener("click", () => modal.remove());
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });
    modal.querySelector("#export-single-btn")?.addEventListener("click", () => {
      downloadCardsTxt([card], `${safeFileName(card.title)}.txt`);
    });
    modal.querySelector("#goto-edit-btn")?.addEventListener("click", async () => {
      applyCardToEditState(card);
      await saveState(state);
      modal.remove();
      navigateTo("editUnified");
    });
    modal.querySelector("#goto-mindmap-btn")?.addEventListener("click", async () => {
      state.selectedCardId = card.id;
      await saveState(state);
      modal.remove();
      navigateTo("mindmap");
    });
    modal.querySelector("#delete-card-btn")?.addEventListener("click", () => {
      if (!confirm("이 카드를 삭제할까요? 삭제되면 복구할 수 없습니다.")) return;
      deleteCardById(card.id);
      modal.remove();
      if (page === "card") renderDynamicCardList();
      if (page === "home") renderByPage();
    });
  }

  function renderHomeTodayCardPreview() {
    const host = document.querySelector("#home-today-card-host");
    if (!host) return;
    const cards = state.cards || [];
    if (!cards.length) {
      host.innerHTML = `<p class="text-sm text-outline text-center font-ko">저장된 카드가 없습니다.</p>`;
      return;
    }
    const todayCard = pickTodayConceptCard();
    if (!todayCard) {
      host.innerHTML = `<p class="text-sm text-outline text-center font-ko">표시할 카드를 찾지 못했습니다.</p>`;
      return;
    }
    const shell = getCategoryShellClasses(todayCard.category);
    const cat = (todayCard.category || "disease").toLowerCase();
    host.innerHTML = `
      <article class="rounded-3xl p-4 md:p-5 shadow-sm border-l-4 ${shell.article} text-left cursor-pointer hover:shadow-md transition-shadow" data-home-open-card="${escapeHtml(todayCard.id)}" role="button" tabindex="0">
        <div class="flex justify-between items-start gap-2 mb-2">
          <span class="${shell.badge} font-label text-[8px] px-2.5 py-0.5 rounded-full tracking-wider uppercase font-bold">${escapeHtml(cat)}</span>
          <span class="text-[10px] font-label text-outline shrink-0">오늘의 개념</span>
        </div>
        <h3 class="font-sans text-base font-bold text-on-surface leading-snug break-words">${escapeHtml(todayCard.title || "제목 없음")}</h3>
        <p class="font-serif italic text-xs text-secondary mt-0.5 line-clamp-2">${escapeHtml(todayCard.subtitle || "")}</p>
      </article>
    `;
  }

  function renderByPage() {
    if (page === "card") {
      bindCardPageHeaderSync();
      renderDynamicCardList();
      bindCardClickToMindmap();
      if (state.homeOpenCardId) {
        const openId = state.homeOpenCardId;
        state.homeOpenCardId = "";
        void saveState(state);
        queueMicrotask(() => showCardDetailModal(openId));
      }
    }

    if (page === "home") {
      const countEl = document.querySelector("#home-card-count");
      const cardCount = Array.isArray(state.cards) ? state.cards.length : 0;
      if (countEl) countEl.textContent = String(cardCount);
      const forcePackBtn = document.querySelector("#home-force-reinstall-pack-btn");
      if (forcePackBtn && forcePackBtn.dataset.boundForcePack !== "1") {
        forcePackBtn.dataset.boundForcePack = "1";
        forcePackBtn.addEventListener("click", async (e) => {
          e.preventDefault();
          const ok = await forceInstallDefaultPackFromRepo();
          if (ok) alert("기본팩을 다시 설치했습니다.");
          else alert("기본팩 재설치에 실패했습니다.");
        });
      }

      const todayBtn = document.querySelector("#home-today-concept");
      const todayCard = pickTodayConceptCard();
      if (todayBtn) {
        let label = "";
        if (todayCard) {
          label =
            (todayCard.title || "").trim() || stripParen((todayCard.subtitle || "").trim()) || "";
        }
        if (!label) {
          label = (stripParen(state.diseaseSubtitle || "").trim() || (state.diseaseTitle || "").trim() || "").trim();
        }
        if (!label) {
          label = cardCount ? "오늘의 카드" : "카드 없음";
        }
        todayBtn.textContent = `'${label}'`;
        if (todayCard?.id) todayBtn.setAttribute("data-target-card-id", todayCard.id);
        else todayBtn.removeAttribute("data-target-card-id");
      }
      renderHomeTodayCardPreview();
    }

    if (page === "mindmap" || isMindmapShellPage()) {
      syncSelectedCardConnectionsFromFormState();
      const mainCard = getMindmapMainCardForView();
      const shell = getCategoryShellClasses(mainCard.category);
      const mainWrap = document.querySelector("#mindmap-main-card");
      if (mainWrap) {
        mainWrap.className = `z-20 shrink-0 p-4 md:p-5 max-w-md w-full text-left transform hover:scale-[1.01] transition-transform duration-300 rounded-3xl shadow-sm border-l-4 flex flex-col gap-2 min-w-0 ${shell.article}`;
      }
      const catEl = document.querySelector("#mindmap-main-category");
      if (catEl) {
        catEl.className = `${shell.badge} font-label text-[8px] px-2.5 py-0.5 rounded-full tracking-wider uppercase font-bold`;
        catEl.textContent = (mainCard.category || "disease").toLowerCase();
      }
      setText(document.querySelector("#mindmap-main-card h2"), mainCard.title || "제목 없음");
      const subEl = document.querySelector("#mindmap-main-subtitle");
      if (subEl) subEl.textContent = mainCard.subtitle || "";
      const noteEl = document.querySelector("#mindmap-main-note");
      if (noteEl) noteEl.textContent = (mainCard.note || "").trim() || "—";
      const errEl = document.querySelector("#mindmap-main-error");
      if (errEl) errEl.textContent = (mainCard.errorNote || "").trim() || "—";
      const contraEl = document.querySelector("#mindmap-main-contra");
      if (contraEl) contraEl.textContent = (mainCard.contraNote || "").trim() || "—";
      const entangleEl = document.querySelector("#mindmap-main-entangle");
      if (entangleEl) {
        const neighborItems = getMindmapNeighborItems(mainCard);
        const sorted = sortNeighborItemsByCategory(neighborItems);
        const titles = [];
        for (const it of sorted) {
          if (it.peerCard && (it.peerCard.title || "").trim()) titles.push((it.peerCard.title || "").trim());
        }
        entangleEl.textContent = titles.length ? `엮임 : ${titles.join(", ")}` : "엮임 : —";
      }
      syncMindmapNeighborChipsActive();
      renderDynamicMindmapNodes(mainCard);
    }

    if (page === "edit_unified") {
      syncEditUnifiedUiFromState();
    }
  }

  function neighborCategoryOrder(cat) {
    const c = (cat || "disease").toLowerCase();
    if (Object.prototype.hasOwnProperty.call(NEIGHBOR_CAT_ORDER, c)) return NEIGHBOR_CAT_ORDER[c];
    return 50;
  }

  function sortNeighborItemsByCategory(items) {
    return [...items].sort((a, b) => {
      const ca = a.peerCard ? neighborCategoryOrder(a.peerCard.category) : 99;
      const cb = b.peerCard ? neighborCategoryOrder(b.peerCard.category) : 99;
      if (ca !== cb) return ca - cb;
      const la = (a.displayTarget || a.target || "").toLowerCase();
      const lb = (b.displayTarget || b.target || "").toLowerCase();
      return la.localeCompare(lb, "ko");
    });
  }

  function filterMindmapNeighborItems(items, cat) {
    if (!cat || cat === "all") return items;
    return items.filter((item) => {
      if (!item.peerCard) return false;
      return (item.peerCard.category || "disease").toLowerCase() === String(cat).toLowerCase();
    });
  }

  function buildMindmapSatelliteDisplayList(mainCard) {
    if (!mainCard) {
      return [
        {
          target: "연결 카드 없음",
          displayTarget: "연결 카드 없음",
          context: "상태를 불러올 수 없습니다.",
          type: "연관",
          peerCard: null,
        },
      ];
    }
    const raw = getMindmapNeighborItems(mainCard);
    if (!raw.length) {
      return [
        {
          target: "연결 카드 없음",
          displayTarget: "연결 카드 없음",
          context: "에딧에서 연결을 추가하거나 주소에 ?seed=clinical 을 붙여 데모를 불러오세요.",
          type: "연관",
          peerCard: null,
        },
      ];
    }
    return sortNeighborItemsByCategory(raw);
  }

  function computeMindmapPagination(mainCard) {
    const displayList = buildMindmapSatelliteDisplayList(mainCard);
    const totalPages = 1;
    const curPage = 0;
    const slice = displayList;
    return {
      displayList,
      totalPages,
      curPage,
      slice,
      totalCount: displayList.length,
    };
  }

  function syncMindmapNeighborChipsActive() {
    const cat = state.mindmapNeighborCategory || "all";
    document.querySelectorAll("[data-mindmap-neighbor-cat]").forEach((btn) => {
      const v = btn.getAttribute("data-mindmap-neighbor-cat") || "all";
      const active = v === cat;
      btn.classList.toggle("!bg-primary", active);
      btn.classList.toggle("!text-white", active);
      btn.classList.toggle("!border-primary", active);
      btn.classList.toggle("ring-2", active);
      btn.classList.toggle("ring-primary/30", active);
    });
  }

  function bindMindmapNeighborFilterStrip() {
    const strip = document.querySelector("#mindmap-neighbor-filter");
    if (!strip || strip.dataset.boundMindmapFilter === "1") return;
    strip.dataset.boundMindmapFilter = "1";
    strip.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-mindmap-neighbor-cat]");
      if (!btn) return;
      e.preventDefault();
      const v = btn.getAttribute("data-mindmap-neighbor-cat") || "all";
      state.mindmapNeighborCategory = v;
      const main = getSelectedCard();
      if (!state.mindmapSatellitePageByCard || typeof state.mindmapSatellitePageByCard !== "object") {
        state.mindmapSatellitePageByCard = {};
      }
      state.mindmapSatellitePageByCard[main.id] = 0;
      void saveState(state);
      renderByPage();
    });
  }

  function bindMindmapSatellitePager() {
    const prev = document.querySelector("#mindmap-sat-prev");
    const next = document.querySelector("#mindmap-sat-next");
    if (!prev || !next || prev.dataset.boundMindmapPager === "1") return;
    prev.dataset.boundMindmapPager = "1";
    next.dataset.boundMindmapPager = "1";
    const step = (delta) => {
      const main = getSelectedCard();
      const { totalPages, curPage } = computeMindmapPagination(main);
      let p = curPage + delta;
      p = Math.max(0, Math.min(totalPages - 1, p));
      if (!state.mindmapSatellitePageByCard || typeof state.mindmapSatellitePageByCard !== "object") {
        state.mindmapSatellitePageByCard = {};
      }
      state.mindmapSatellitePageByCard[main.id] = p;
      void saveState(state);
      renderByPage();
    };
    prev.addEventListener("click", (e) => {
      e.preventDefault();
      step(-1);
    });
    next.addEventListener("click", (e) => {
      e.preventDefault();
      step(1);
    });
  }

  function updateMindmapSatellitePagerFromState(totalPages, curPage, totalCount) {
    const pager = document.querySelector("#mindmap-sat-pager");
    const label = document.querySelector("#mindmap-sat-page-label");
    const prev = document.querySelector("#mindmap-sat-prev");
    const next = document.querySelector("#mindmap-sat-next");
    if (!pager || !label || !prev || !next) return;
    const needsPager = totalCount > MINDMAP_SAT_PAGE_SIZE;
    pager.style.display = needsPager ? "flex" : "none";
    label.textContent = `${curPage + 1} / ${totalPages}`;
    const atFirst = curPage <= 0;
    const atLast = curPage >= totalPages - 1;
    prev.disabled = atFirst;
    prev.classList.toggle("opacity-35", atFirst);
    prev.classList.toggle("pointer-events-none", atFirst);
    next.disabled = atLast;
    next.classList.toggle("opacity-35", atLast);
    next.classList.toggle("pointer-events-none", atLast);
  }

  function getCategoryShellClasses(category) {
    const c = (category || "disease").toLowerCase();
    if (c === "diagnosis") {
      return {
        article: "bg-[#f8f7ff] border-primary",
        badge: "bg-secondary-fixed text-on-secondary-fixed",
        borderT: "border-primary/10",
      };
    }
    if (c === "treatment") {
      return {
        article: "bg-[#f0fffb] border-secondary/60",
        badge: "bg-secondary-container text-on-secondary-container",
        borderT: "border-secondary/10",
      };
    }
    if (c === "concept") {
      return {
        article: "bg-[#f4faff] border-outline",
        badge: "bg-surface-container-highest text-on-surface-variant",
        borderT: "border-outline/10",
      };
    }
    return {
      article: "bg-[#fff5f5] border-tertiary",
      badge: "bg-tertiary-fixed text-on-tertiary-fixed",
      borderT: "border-tertiary/10",
    };
  }

  function connectionCountUndirected(cardId) {
    const id = String(cardId || "");
    return (state.relationships || []).filter((r) => r.sourceId === id || r.targetId === id).length;
  }

  function buildDynamicCardArticle(card) {
    const shell = getCategoryShellClasses(card.category);
    const outRels = (state.relationships || []).filter((r) => r.sourceId === card.id);
    const firstConn = outRels.length ? { type: outRels[0].type || "연관" } : null;
    const article = document.createElement("article");
    article.setAttribute("data-card-id", card.id);
    article.className = `rounded-3xl p-4 md:p-5 shadow-sm border-l-4 transition-transform hover:scale-[1.01] ${shell.article} flex flex-col gap-2 min-h-0 min-w-0`;
    article.innerHTML = `
        <div class="flex justify-between items-start gap-2 shrink-0">
          <span class="${shell.badge} font-label text-[8px] px-2.5 py-0.5 rounded-full tracking-wider uppercase font-bold">${escapeHtml(card.category || "disease")}</span>
          <span class="material-symbols-outlined text-outline text-[18px] shrink-0">open_in_new</span>
        </div>
        <div class="shrink-0 min-w-0">
          <h3 class="font-sans text-base md:text-lg font-bold text-on-surface leading-tight break-words">${escapeHtml(card.title || "제목 없음")}</h3>
          <p class="font-serif italic text-[11px] md:text-xs text-secondary opacity-80 mt-0.5 line-clamp-2">${escapeHtml(card.subtitle || "")}</p>
        </div>
        <div class="text-[13px] text-on-surface-variant leading-snug mt-1 max-h-36 overflow-y-auto overscroll-contain rounded-2xl bg-white/55 border border-outline-variant/15 px-3 py-2 whitespace-pre-wrap break-words">${escapeHtml(card.note || "—")}</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] leading-snug">
          <div class="rounded-xl bg-tertiary/5 border border-tertiary/10 px-2 py-1.5 max-h-16 overflow-y-auto overscroll-contain">
            <span class="font-bold text-tertiary/90 uppercase text-[9px] tracking-wide">오답</span>
            <p class="text-on-surface-variant whitespace-pre-wrap break-words mt-0.5">${escapeHtml((card.errorNote || "").trim() || "—")}</p>
          </div>
          <div class="rounded-xl bg-error/5 border border-error/10 px-2 py-1.5 max-h-16 overflow-y-auto overscroll-contain">
            <span class="font-bold text-error/80 uppercase text-[9px] tracking-wide">금기</span>
            <p class="text-error/90 whitespace-pre-wrap break-words mt-0.5">${escapeHtml((card.contraNote || "").trim() || "—")}</p>
          </div>
        </div>
        ${
          firstConn
            ? `<div class="flex flex-wrap gap-1.5 shrink-0">
              <span class="text-[9px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-bold">${escapeHtml(firstConn.type || "연관")}</span>
            </div>`
            : ""
        }
        <div class="mt-auto pt-3 border-t ${shell.borderT} flex justify-between gap-2 text-[9px] font-label text-outline">
          <span>연결 ${connectionCountUndirected(card.id)}개</span>
          <span class="truncate max-w-[50%] text-right">${escapeHtml(card.contraNote ? "금기 있음" : "금기 없음")}</span>
        </div>
      `;
    return article;
  }

  function buildSpecialtySection(spec, filteredCards, featured) {
    const specCards = filteredCards.filter((c) => getCardSpecialtiesList(c).includes(spec.en));
    const wrap = document.createElement(featured ? "section" : "div");
    wrap.className = featured ? "space-y-6" : "space-y-4";

    const head = document.createElement("div");
    head.className = featured
      ? "flex items-baseline justify-between"
      : "flex items-baseline justify-between border-b border-surface-container-highest pb-2";
    const h2 = document.createElement("h2");
    h2.className = featured
      ? "font-sans text-2xl font-bold text-primary tracking-tight"
      : "font-sans text-xl font-bold text-primary tracking-tight";
    const subCls = featured ? "text-sm" : "text-xs";
    h2.innerHTML = `${escapeHtml(spec.ko)} <span class="${subCls} font-serif italic text-outline ml-2">${escapeHtml(spec.en)}</span>`;
    const count = document.createElement("span");
    count.className = featured
      ? "text-[10px] font-label font-bold text-outline-variant uppercase tracking-[0.2em]"
      : "text-[9px] font-label text-outline uppercase font-bold";
    count.textContent = `${specCards.length} Cards`;
    head.appendChild(h2);
    head.appendChild(count);
    wrap.appendChild(head);

    if (!specCards.length) {
      const empty = document.createElement("div");
      empty.className =
        "h-32 flex flex-col items-center justify-center bg-surface-container-low/30 rounded-3xl border-2 border-dashed border-outline-variant/30";
      empty.innerHTML = `<p class="text-[11px] font-label text-outline italic">저장된 카드가 없습니다</p>`;
      wrap.appendChild(empty);
      return wrap;
    }

    const grid = document.createElement("div");
    grid.className = "grid grid-cols-1 md:grid-cols-2 gap-5";
    specCards.forEach((card) => grid.appendChild(buildDynamicCardArticle(card)));
    wrap.appendChild(grid);
    return wrap;
  }

  function renderDynamicCardList() {
    const sectionsHost = document.querySelector("#card-specialty-sections");
    if (!sectionsHost) return;

    ensureCardToolbar();

    const allCards = Array.isArray(state.cards) && state.cards.length ? state.cards : [makeMainCardFromState()];
    const qRaw = (state.cardFilterText || "").trim();
    const q = qRaw.toLowerCase();
    const filtered = allCards.filter((card) => {
      const textOk =
        !qRaw ||
        `${card.title} ${card.note} ${card.subtitle}`.toLowerCase().includes(q);
      const categoryOk =
        state.cardFilterCategory === "all" || (card.category || "").toLowerCase() === state.cardFilterCategory;
      const specialtyOk =
        state.cardFilterSpecialty === "all" ||
        getCardSpecialtiesList(card).includes(state.cardFilterSpecialty);
      return textOk && categoryOk && specialtyOk;
    });
    const sortedFiltered = [...filtered].sort((a, b) => {
      if (qRaw.length > 0) {
        const aTitle = (a.title || "").toLowerCase().includes(q) ? 0 : 1;
        const bTitle = (b.title || "").toLowerCase().includes(q) ? 0 : 1;
        if (aTitle !== bTitle) return aTitle - bTitle;
      }
      const ca = neighborCategoryOrder(a.category);
      const cb = neighborCategoryOrder(b.category);
      if (ca !== cb) return ca - cb;
      return (a.title || "").localeCompare(b.title || "", "ko");
    });

    sectionsHost.innerHTML = "";

    const featuredSpecs = CARD_PAGE_SPECIALTIES.filter((s) => s.featured);
    const restSpecs = CARD_PAGE_SPECIALTIES.filter((s) => !s.featured);
    featuredSpecs.forEach((spec) => sectionsHost.appendChild(buildSpecialtySection(spec, sortedFiltered, true)));

    const gridWrap = document.createElement("section");
    gridWrap.className = "grid grid-cols-1 md:grid-cols-2 gap-10";
    restSpecs.forEach((spec) => gridWrap.appendChild(buildSpecialtySection(spec, sortedFiltered, false)));
    sectionsHost.appendChild(gridWrap);

    bindCardClickToMindmap();
  }

  function ensureCardToolbar() {
    const slot = document.querySelector("#card-toolbar-slot");
    if (!slot || slot.querySelector("#card-search-input")) return;
    const bar = document.createElement("div");
    bar.className = "mb-2 flex flex-col md:flex-row gap-3";
    bar.innerHTML = `
      <input id="card-search-input" class="flex-1 bg-white rounded-2xl px-4 py-3 text-sm border border-outline-variant/20 focus:ring-2 focus:ring-primary/20" placeholder="카드 검색"/>
      <select id="card-specialty-filter" class="bg-white rounded-2xl px-4 py-3 text-sm border border-outline-variant/20 focus:ring-2 focus:ring-primary/20">
        <option value="all">전체 과</option>
        ${CARD_PAGE_SPECIALTIES.map((s) => `<option value="${escapeHtml(s.en)}">${escapeHtml(s.ko)}</option>`).join("")}
      </select>
      <select id="card-category-filter" class="bg-white rounded-2xl px-4 py-3 text-sm border border-outline-variant/20 focus:ring-2 focus:ring-primary/20">
        <option value="all">전체 카테고리</option>
        <option value="concept">concept</option>
        <option value="disease">disease</option>
        <option value="diagnosis">diagnosis</option>
        <option value="treatment">treatment</option>
      </select>
    `;
    slot.appendChild(bar);
    const search = bar.querySelector("#card-search-input");
    const specialty = bar.querySelector("#card-specialty-filter");
    const category = bar.querySelector("#card-category-filter");
    if (search) {
      search.value = state.cardFilterText || "";
      search.addEventListener("input", (e) => {
        state.cardFilterText = e.target.value;
        void saveState(state);
        renderDynamicCardList();
      });
    }
    if (category) {
      category.value = state.cardFilterCategory || "all";
      category.addEventListener("change", (e) => {
        state.cardFilterCategory = e.target.value;
        void saveState(state);
        renderDynamicCardList();
      });
    }
    if (specialty) {
      const cur =
        state.cardFilterSpecialty && state.cardFilterSpecialty !== "all"
          ? resolveSpecialtyForStorage(state.cardFilterSpecialty)
          : "all";
      specialty.value = cur;
      state.cardFilterSpecialty = cur;
      specialty.addEventListener("change", (e) => {
        const v = String(e.target.value || "all");
        state.cardFilterSpecialty = v === "all" ? "all" : resolveSpecialtyForStorage(v);
        void saveState(state);
        renderDynamicCardList();
      });
    }
  }

  function bindCardPageHeaderSync() {
    const exportTxt = document.querySelector("#card-header-export-all-btn");
    const exportPack = document.querySelector("#card-header-export-pack-btn");
    const importBtn = document.querySelector("#card-header-import-btn");
    const importFile = document.querySelector("#card-header-import-file");
    if (!exportTxt || exportTxt.dataset.boundCardSync === "1") return;
    exportTxt.dataset.boundCardSync = "1";

    exportTxt.addEventListener("click", (e) => {
      e.preventDefault();
      downloadCardsTxt(state.cards, `canopy-all-cards-${safeFileName(new Date().toISOString().slice(0, 10))}.txt`);
    });
    exportPack?.addEventListener("click", (e) => {
      e.preventDefault();
      downloadCanopyPack(state, `canopy-pack-${safeFileName(new Date().toISOString().slice(0, 10))}.json`);
    });
    importBtn?.addEventListener(
      "click",
      (e) => {
        e.preventDefault();
        importFile?.click();
      },
      { passive: false }
    );
    importFile?.addEventListener("change", () => {
      const file = importFile.files && importFile.files[0];
      importFile.value = "";
      if (!file) return;
      if (typeof FileReader === "undefined") {
        alert("이 브라우저에서는 파일 읽기를 지원하지 않습니다.");
        return;
      }
      const run = () => {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            let pack;
            const text = String(reader.result || "");
            const name = (file.name || "").toLowerCase();
            const looksJson = name.endsWith(".json") || /^\s*\{/.test(text);
            if (looksJson) {
              pack = parseCanopyPackFromText(text);
            } else {
              const rawList = parseCardsFromTxt(text);
              const rels = buildRelationshipsFromImportedCards(rawList);
              pack = { cards: rawList.map((c) => stripCardPersistFields(c)), relationships: rels };
            }
            const cardN = Array.isArray(pack.cards) ? pack.cards.length : 0;
            const relN = Array.isArray(pack.relationships) ? pack.relationships.length : 0;
            if (!cardN && !relN) {
              alert("가져올 카드나 연결이 없습니다. 파일 형식을 확인해 주세요.");
              return;
            }
            if (!cardN && relN) {
              const ok = confirm(
                `연결 ${relN}개만 포함된 파일입니다.\n기존 카드에 연결을 병합합니다.\n\n계속할까요?`
              );
              if (!ok) return;
              void (async () => {
                try {
                  await mergeImportedCards(pack);
                  alert(`가져오기 완료: 연결 ${relN}개가 병합되었습니다.`);
                } catch (importErr) {
                  alert(`가져오기 실패: ${importErr && importErr.message ? importErr.message : String(importErr)}`);
                }
              })();
              return;
            }
            const mergeMode = confirm(
              `가져온 카드 ${cardN}장${relN ? `, 연결 ${relN}개` : ""}를 기존 데이터에 병합(업데이트/추가)할까요?\nOK=병합, Cancel=전체 덮어쓰기`
            );
            void (async () => {
              try {
                if (mergeMode) {
                  await mergeImportedCards(pack);
                  alert(
                    `가져오기 완료: 카드 ${cardN}장 병합${relN ? `, 연결 ${relN}개 반영` : ""}.`
                  );
                } else {
                  await applyImportedCards(pack);
                  alert(`가져오기 완료: ${cardN}장의 카드로 전체가 덮어쓰기되었습니다.`);
                }
              } catch (importErr) {
                alert(`가져오기 실패: ${importErr && importErr.message ? importErr.message : String(importErr)}`);
              }
            })();
          } catch (err) {
            alert(`가져오기 실패: ${err && err.message ? err.message : String(err)}`);
          }
        };
        reader.onerror = () => alert("파일을 읽을 수 없습니다.");
        reader.readAsText(file, "UTF-8");
      };
      /* Android Chrome: 파일 선택 직후 동기 읽기가 간헐적으로 실패할 수 있어 한 틱 뒤 실행 */
      setTimeout(run, 0);
    });
  }

  function connectionPointsToMain(connTarget, mainCard) {
    const want = normalizeConnLabel(connTarget);
    if (!want) return false;
    for (const key of candidateTargetKeys(mainCard)) {
      if (key && key === want) return true;
    }
    const t = normalizeConnLabel(mainCard.title || "");
    if (t.length >= 2 && (want === t || want.startsWith(`${t} `) || want.startsWith(`${t}(`))) return true;
    return false;
  }

  function getMindmapNeighborItems(mainCard) {
    const out = [];
    const seenPeerIds = new Set();
    const seenLabels = new Set();
    const neighbors = new Map();

    const register = (peerCard, forwardRel, reverseRel) => {
      if (!peerCard || peerCard.id === mainCard.id) return;
      const cur = neighbors.get(peerCard.id) || { forward: null, reverse: null, peerCard };
      cur.peerCard = peerCard;
      if (forwardRel) cur.forward = forwardRel;
      if (reverseRel) cur.reverse = reverseRel;
      neighbors.set(peerCard.id, cur);
    };

    for (const r of state.relationships || []) {
      if (r.sourceId === mainCard.id) {
        const peer = (state.cards || []).find((c) => c.id === r.targetId);
        if (peer) register(peer, r, null);
      } else if (r.targetId === mainCard.id) {
        const peer = (state.cards || []).find((c) => c.id === r.sourceId);
        if (peer) register(peer, null, r);
      }
    }

    for (const [, { peerCard, forward, reverse }] of neighbors) {
      const label = normalizeConnLabel(connectionDisplayNameForCard(peerCard) || peerCard.title || "");
      if (label && seenLabels.has(label)) continue;
      if (peerCard && seenPeerIds.has(peerCard.id)) continue;
      if (label) seenLabels.add(label);
      if (peerCard) seenPeerIds.add(peerCard.id);

      let perspectiveMode = "forward";
      if (forward && reverse) perspectiveMode = "both";
      else if (!forward && reverse) perspectiveMode = "reverse_only";
      else if (forward && !reverse) perspectiveMode = "forward";

      const primaryContext = forward ? forward.context || "" : reverse ? reverse.context || "" : "";
      const reverseContext = reverse && forward ? reverse.context || "" : reverse && !forward ? reverse.context || "" : "";
      const type = forward ? forward.type || "연관" : reverse ? reverse.type || "연관" : "연관";

      out.push({
        target: connectionDisplayNameForCard(peerCard) || peerCard.title || "",
        displayTarget: connectionDisplayNameForCard(peerCard) || peerCard.title || "",
        context: primaryContext,
        reverseContext,
        perspectiveMode,
        type,
        peerCard,
        forwardRel: forward,
        reverseRel: reverse,
      });
    }
    return out;
  }

  function shortNameForConnectionTarget(targetStr) {
    const card = findCardByConnectionTarget(targetStr);
    if (card) return (card.title || "").trim() || targetStr;
    return (targetStr || "").trim();
  }

  function otherConnectionNamesForPeer(peer, mainCard) {
    const mainLabel = connectionDisplayNameForCard(mainCard);
    const seen = new Set();
    const out = [];
    for (const r of state.relationships || []) {
      if (r.sourceId !== peer.id) continue;
      const targetCard = (state.cards || []).find((c) => c.id === r.targetId);
      const raw = targetCard ? connectionDisplayNameForCard(targetCard) : "";
      if (!raw.trim()) continue;
      if (targetsMatchConn(raw, mainLabel)) continue;
      const key = normalizeConnLabel(raw);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(shortNameForConnectionTarget(raw));
    }
    return out;
  }

  function computeMindmapQuadrantPercentPositions(slice, centerX, centerY) {
    const n = Array.isArray(slice) ? slice.length : 0;
    if (!n) return [];
    const out = new Array(n);
    const angleStep = (Math.PI * 2) / n;
    const startAngle = -Math.PI / 2; // 첫 카드 12시 방향
    const edgeMarginPct = 5;
    const approxCardHalfW = 9;
    const approxCardHalfH = 7;
    const maxRadiusX = 50 - edgeMarginPct - approxCardHalfW;
    const maxRadiusY = 50 - edgeMarginPct - approxCardHalfH;
    const r = Math.max(16, Math.min(maxRadiusX, maxRadiusY));
    for (let i = 0; i < n; i++) {
      const theta = startAngle + i * angleStep;
      out[i] = {
        x: centerX + r * Math.cos(theta),
        y: centerY + r * Math.sin(theta),
      };
    }
    return out;
  }

  function buildMindmapSatelliteInnerHtml(item, mainCard, expanded, globalIdx) {
    const peer = item.peerCard || findCardByConnectionTarget(item.target);
    const mode = item.perspectiveMode || "forward";
    let contextInner = "";
    if (mode === "reverse_only") {
      contextInner = `<p class="text-[12px] text-on-surface-variant leading-relaxed">🔄 ${escapeHtml((item.context || "").trim() || "—")}</p>`;
    } else if (mode === "both") {
      contextInner = `<p class="text-[12px] text-on-surface-variant leading-relaxed">${escapeHtml((item.context || "").trim() || "—")}</p>
        <div class="mt-2 pt-2 border-t border-outline-variant/15">
          <p class="text-[11px] text-on-surface-variant leading-relaxed">🔄 ${escapeHtml((item.reverseContext || "").trim() || "—")}</p>
        </div>`;
    } else {
      contextInner = `<p class="text-[12px] text-on-surface-variant leading-relaxed">${escapeHtml((item.context || "").trim() || "—")}</p>`;
    }
    const reasonBlock = `
      <div class="mt-3">
        <p class="text-[9px] font-bold text-outline uppercase tracking-wider mb-1">엮인 이유</p>
        ${contextInner}
      </div>`;

    if (!peer) {
      if (!expanded) {
        return `
        <div class="flex items-center gap-2 min-w-0 max-w-full">
          <span class="bg-surface-container-highest text-on-surface-variant font-label text-[7px] px-2 py-0.5 rounded-full tracking-wider uppercase font-bold shrink-0">연결</span>
          <h3 class="font-body font-bold text-[14px] text-on-surface leading-snug truncate min-w-0">${escapeHtml(item.target || "")}</h3>
        </div>`;
      }
      return `
        <div class="flex justify-between items-start gap-2 mb-1">
          <span class="bg-surface-container-highest text-on-surface-variant font-label text-[7px] px-2 py-0.5 rounded-full tracking-wider uppercase font-bold">연결</span>
        </div>
        <h3 class="font-body font-bold text-[15px] text-on-surface leading-snug break-words">${escapeHtml(item.target || "")}</h3>
        ${reasonBlock}
      `;
    }

    const others = otherConnectionNamesForPeer(peer, mainCard);
    const othersBlock =
      others.length > 0
        ? `<div class="mt-3 pt-3 border-t border-outline-variant/15">
            <p class="text-[9px] font-bold text-outline uppercase tracking-wider mb-1.5">다른 연결</p>
            <p class="text-[11px] text-on-surface leading-snug">${others.map((n) => escapeHtml(n)).join(" · ")}</p>
          </div>`
        : "";

    const shell = getCategoryShellClasses(peer.category);
    const catLabel = (peer.category || "disease").toLowerCase();

    if (!expanded) {
      return `
        <div class="flex items-center gap-2 min-w-0 max-w-full">
          <span class="${shell.badge} font-label text-[7px] px-2 py-0.5 rounded-full tracking-wider uppercase font-bold leading-none shrink-0">${escapeHtml(catLabel)}</span>
          <h3 class="font-body font-bold text-[14px] text-on-surface leading-snug truncate min-w-0">${escapeHtml(peer.title || "제목 없음")}</h3>
        </div>`;
    }

    return `
      <div class="flex justify-between items-start gap-2 mb-1">
        <span class="${shell.badge} font-label text-[7px] px-2 py-0.5 rounded-full tracking-wider uppercase font-bold leading-none">${escapeHtml(catLabel)}</span>
        <div class="flex items-center gap-0.5 shrink-0 -mr-1 -mt-0.5">
          <button type="button" class="inline-flex items-center justify-center p-1 rounded-full hover:bg-primary/10 text-outline hover:text-primary border-0 bg-transparent" data-mindmap-collapse="${escapeHtml(String(globalIdx))}" title="접기" aria-label="접기">
            <span class="material-symbols-outlined text-[17px] pointer-events-none">unfold_less</span>
          </button>
          <button type="button" class="inline-flex items-center justify-center p-1 rounded-full hover:bg-primary/10 text-outline hover:text-primary border-0 bg-transparent" data-mindmap-promote="${escapeHtml(peer.id)}" title="메인 카드로" aria-label="메인 카드로">
            <span class="material-symbols-outlined text-[17px] pointer-events-none">open_in_full</span>
          </button>
        </div>
      </div>
      <div class="min-w-0">
        <h3 class="font-body font-bold text-[15px] text-on-surface leading-snug break-words">${escapeHtml(peer.title || "제목 없음")}</h3>
        ${
          peer.subtitle
            ? `<p class="font-headline italic text-[11px] text-secondary opacity-80 mt-0.5 line-clamp-2">${escapeHtml(peer.subtitle)}</p>`
            : ""
        }
      </div>
      ${reasonBlock}
      ${othersBlock}
    `;
  }

  function renderDynamicMindmapNodes(mainCard) {
    const container = document.querySelector("#mindmap-node-layer");
    if (!container) return;
    const svg = container.querySelector("#mindmap-lines-svg");
    if (!svg) return;

    container._mindmapBringZ = 10;

    container.querySelectorAll("[data-dynamic-node='true']").forEach((node) => node.remove());
    svg.innerHTML = "";

    container.querySelectorAll("[data-mindmap-decorative]").forEach((el) => {
      el.style.display = "none";
    });

    const { slice, curPage, totalPages, totalCount } = computeMindmapPagination(mainCard);

    const m = slice.length;
    const centerX = 50;
    const centerY = 50;
    const quadrantFallback = computeMindmapQuadrantPercentPositions(slice, centerX, centerY);

    const posStore = ((state.mindmapNodePositions || {})[mainCard.id] || {});
    const expandedMap = ((state.mindmapSatelliteExpanded || {})[mainCard.id] || {});
    let maxBaseZ = 32;
    slice.forEach((item, localIdx) => {
      const globalIdx = curPage * MINDMAP_SAT_PAGE_SIZE + localIdx;
      const expanded = !!expandedMap[String(globalIdx)];
      const baseZ = 32;
      maxBaseZ = Math.max(maxBaseZ, baseZ);
      const fb = quadrantFallback[localIdx] || { x: centerX, y: centerY };
      const fallbackX = fb.x;
      const fallbackY = fb.y;
      let x = posStore[globalIdx]?.x;
      let y = posStore[globalIdx]?.y;
      const posOk =
        typeof x === "number" &&
        typeof y === "number" &&
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        x >= -2 &&
        x <= 102 &&
        y >= -2 &&
        y <= 102;
      if (!posOk) {
        x = fallbackX;
        y = fallbackY;
      }

      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("data-mindmap-line-index", String(globalIdx));
      line.setAttribute("x1", `${centerX}%`);
      line.setAttribute("y1", `${centerY}%`);
      line.setAttribute("x2", `${x}%`);
      line.setAttribute("y2", `${y}%`);
      line.setAttribute("stroke", "#727780");
      line.setAttribute("stroke-width", "1.5");
      line.setAttribute("marker-end", "url(#arrowhead)");
      svg.appendChild(line);

      const node = document.createElement("div");
      node.setAttribute("data-dynamic-node", "true");
      node.setAttribute("data-mindmap-expanded", expanded ? "1" : "0");
      node.className = expanded
        ? "mindmap-satellite absolute w-[min(18rem,88vw)] max-w-[min(92vw,18rem)] p-3.5 sm:p-4 bg-white shadow-lg rounded-2xl border border-outline-variant/25 hover:shadow-xl transition-shadow flex flex-col select-none touch-none"
        : "mindmap-satellite absolute w-[min(12rem,78vw)] max-w-[min(88vw,14rem)] p-2 sm:p-2.5 bg-white shadow-lg rounded-2xl border border-outline-variant/25 hover:shadow-xl transition-shadow flex flex-col select-none touch-none";
      node.style.zIndex = String(baseZ);
      node.style.touchAction = "none";
      node.style.setProperty("-webkit-user-select", "none");
      node.style.setProperty("user-select", "none");
      node.style.position = "absolute";
      node.style.left = `${x}%`;
      node.style.top = `${y}%`;
      node.style.transform = "translate(-50%, -50%)";
      node.style.visibility = "visible";
      node.style.opacity = "1";
      node.style.cursor = "grab";
      node.setAttribute("data-node-index", String(globalIdx));
      node.innerHTML = buildMindmapSatelliteInnerHtml(item, mainCard, expanded, globalIdx);
      container.appendChild(node);
      bindMindmapNodeDrag(node, container, svg, centerX, centerY, mainCard.id, globalIdx, !expanded);
    });

    container._mindmapBringZ = maxBaseZ;

    updateMindmapSatellitePagerFromState(totalPages, curPage, totalCount);

    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    defs.innerHTML = `
      <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
        <polygon points="0 0, 8 3, 0 6" fill="#727780"></polygon>
      </marker>
    `;
    svg.insertBefore(defs, svg.firstChild);
  }

  function raiseMindmapSatelliteZ(node, container) {
    const cur = parseInt(node.style.zIndex, 10) || 10;
    if (typeof container._mindmapBringZ !== "number") container._mindmapBringZ = cur;
    container._mindmapBringZ = Math.min(Math.max(container._mindmapBringZ, cur) + 1, 99);
    node.style.zIndex = String(container._mindmapBringZ);
  }

  function bindMindmapNodeDrag(node, container, svg, centerX, centerY, cardId, globalIdx, collapsed) {
    const DRAG_THRESHOLD_SQ = 36;
    let dragging = false;
    let dragMoved = false;
    let activePointerId = null;
    let startClientX = 0;
    let startClientY = 0;
    let grabOffsetX = 0;
    let grabOffsetY = 0;
    let nodeWidthPx = 0;
    let nodeHeightPx = 0;

    const onMove = (event) => {
      if (event.pointerId !== activePointerId) return;
      const dx = event.clientX - startClientX;
      const dy = event.clientY - startClientY;
      if (!dragMoved && dx * dx + dy * dy >= DRAG_THRESHOLD_SQ) {
        dragMoved = true;
        dragging = true;
        raiseMindmapSatelliteZ(node, container);
        node.style.cursor = "grabbing";
      }
      if (!dragging) return;
      const rect = container.getBoundingClientRect();
      const w = rect.width || 1;
      const h = rect.height || 1;
      const pointerX = event.clientX - rect.left;
      const pointerY = event.clientY - rect.top;
      const nodeLeft = pointerX - grabOffsetX;
      const nodeTop = pointerY - grabOffsetY;
      const x = ((nodeLeft + nodeWidthPx / 2) / w) * 100;
      const y = ((nodeTop + nodeHeightPx / 2) / h) * 100;
      node.style.left = `${x}%`;
      node.style.top = `${y}%`;
      const index = Number(node.getAttribute("data-node-index"));
      const line = svg.querySelector(`line[data-mindmap-line-index="${index}"]`);
      if (line) {
        line.setAttribute("x1", `${centerX}%`);
        line.setAttribute("y1", `${centerY}%`);
        line.setAttribute("x2", `${x}%`);
        line.setAttribute("y2", `${y}%`);
      }
      if (!state.mindmapNodePositions[cardId]) state.mindmapNodePositions[cardId] = {};
      state.mindmapNodePositions[cardId][index] = { x, y };
    };

    const endDrag = (event) => {
      if (event.pointerId !== activePointerId) return;
      try {
        node.releasePointerCapture(event.pointerId);
      } catch (err) {
        /* ignore */
      }
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerup", endDrag);
      node.removeEventListener("pointercancel", endDrag);

      if (collapsed && !dragMoved) {
        if (!state.mindmapSatelliteExpanded) state.mindmapSatelliteExpanded = {};
        if (!state.mindmapSatelliteExpanded[cardId]) state.mindmapSatelliteExpanded[cardId] = {};
        state.mindmapSatelliteExpanded[cardId][String(globalIdx)] = true;
        void saveState(state);
        renderByPage();
      } else if (dragging) {
        node.style.cursor = "grab";
        void saveState(state);
      }

      dragging = false;
      dragMoved = false;
      activePointerId = null;
    };

    node.addEventListener("pointerdown", (ev) => {
      const tel = pointerEventTargetEl(ev);
      if (tel && (tel.closest("[data-mindmap-promote]") || tel.closest("[data-mindmap-collapse]"))) return;
      if (ev.button != null && ev.button !== 0) return;
      if (ev.cancelable) ev.preventDefault();
      startClientX = ev.clientX;
      startClientY = ev.clientY;
      const nodeRect = node.getBoundingClientRect();
      grabOffsetX = ev.clientX - nodeRect.left;
      grabOffsetY = ev.clientY - nodeRect.top;
      nodeWidthPx = nodeRect.width || 1;
      nodeHeightPx = nodeRect.height || 1;
      dragMoved = false;
      dragging = false;
      activePointerId = ev.pointerId;
      try {
        node.setPointerCapture(ev.pointerId);
      } catch (err) {
        /* ignore */
      }
      node.addEventListener("pointermove", onMove);
      node.addEventListener("pointerup", endDrag);
      node.addEventListener("pointercancel", endDrag);
    });
  }

  function bindMindmapCanvasBackgroundCollapse() {
    const canvas = document.querySelector(".mindmap-canvas");
    if (!canvas || canvas.dataset.mindmapBgCollapseBound === "1") return;
    canvas.dataset.mindmapBgCollapseBound = "1";
    canvas.addEventListener("click", (e) => {
      const t = pointerEventTargetEl(e);
      if (!t || t.closest("#mindmap-main-card") || t.closest(".mindmap-satellite")) return;
      const main = getMindmapMainCardForView();
      if (!main) return;
      state.mindmapSatelliteExpanded = state.mindmapSatelliteExpanded || {};
      state.mindmapSatelliteExpanded[main.id] = {};
      void saveState(state);
      renderByPage();
    });
  }

  function getMindmapMainCardForView() {
    return getSelectedCard();
  }

  /** relationships에 나가는 간선이 없고 편집 폼에만 연결이 있을 때 동기화 */
  function syncSelectedCardConnectionsFromFormState() {
    const id = state.selectedCardId;
    if (!id || !Array.isArray(state.cards)) return;
    const hasOutgoing = (state.relationships || []).some((r) => r.sourceId === id);
    const sc = state.cardConnections;
    if (!Array.isArray(sc) || sc.length === 0) return;
    if (hasOutgoing) return;
    replaceOutgoingRelationships(id, sc);
    void saveState(state);
  }

  function getSelectedCard() {
    return state.cards.find((card) => card.id === state.selectedCardId) || state.cards[0] || makeMainCardFromState();
  }

  function applyCardToEditState(card) {
    if (!card) return;
    state.activeEditCardId = card.id;
    state.selectedCardId = card.id;
    state.diseaseTitle = card.title || "";
    state.diseaseSubtitle = card.subtitle || "";
    state.nodeName = card.subtitle
      ? `${card.title} ${card.subtitle}`.replace(/\s+/g, " ").trim()
      : card.title || "";
    state.myNote = card.note || "";
    state.errorNote = card.errorNote || "";
    state.contraNote = card.contraNote || "";
    state.selectedCategory = (card.category || "disease").toLowerCase();
    state.selectedSpecialties = normalizeSpecialtiesInput(getCardSpecialtiesList(card));
    state.cardConnections = connectionsToFormRows(card.id);
  }

  function setText(element, value) {
    if (!element || typeof value !== "string") return;
    if ("value" in element) element.value = value;
    else element.textContent = value;
  }

  function parseNodeName(value) {
    const text = (value || "").trim();
    const match = text.match(/^(.*?)\s*\((.*?)\)\s*$/);
    if (match) return { title: match[1].trim(), subtitle: `(${match[2].trim()})` };
    return { title: text || "제목 없음", subtitle: state.diseaseSubtitle || "(WPW Syndrome)" };
  }

  function stripParen(text) {
    return (text || "").replace(/[()]/g, "").trim();
  }

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function getOutgoingConnectionLinesForTxt(card) {
    const lines = (state.relationships || [])
      .filter((r) => r.sourceId === card.id)
      .map((r, i) => {
        const peer = (state.cards || []).find((c) => c.id === r.targetId);
        const target = peer ? connectionDisplayNameForCard(peer) : r.targetId;
        return `  - ${i + 1}. ${target} | 맥락: ${r.context || "-"} | 타입: ${r.type || "연관"}`;
      });
    return lines.join("\n");
  }

  function downloadCardsTxt(cards, filename) {
    const rows = (cards || []).map((card, index) => {
      const conn = getOutgoingConnectionLinesForTxt(card);
      return [
        `# 카드 ${index + 1}`,
        `id: ${card.id || ""}`,
        `제목: ${card.title || ""}`,
        `부제: ${card.subtitle || ""}`,
        `카테고리: ${card.category || ""}`,
        `전문과: ${getCardSpecialtiesList(card).join(", ")}`,
        `나의 노트: ${card.note || ""}`,
        `오답 노트: ${card.errorNote || ""}`,
        `금기: ${card.contraNote || ""}`,
        `연결:`,
        conn || "  - 없음",
        "",
      ].join("\n");
    });
    const text = rows.join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadCanopyPack(stateObj, filename) {
    const now = Date.now();
    const cards = (stateObj.cards || []).map((c) =>
      stripCardPersistFields({
        id: c.id,
        title: c.title || "",
        subtitle: c.subtitle || "",
        category: (c.category || "disease").toLowerCase(),
        specialties: getCardSpecialtiesList(c),
        note: c.note || "",
        errorNote: c.errorNote || "",
        contraNote: c.contraNote || "",
        createdAt: typeof c.createdAt === "number" ? c.createdAt : 0,
        updatedAt: typeof c.updatedAt === "number" ? c.updatedAt : now,
      })
    );
    const relationships = (stateObj.relationships || []).map((r) => ({
      id: r.id,
      sourceId: r.sourceId,
      targetId: r.targetId,
      type: r.type || "연관",
      context: r.context || "",
      createdAt: typeof r.createdAt === "number" ? r.createdAt : 0,
      updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : now,
    }));
    const pack = {
      canopyExportVersion: 2,
      app: "canopy-clinical-cards",
      exportedAt: new Date().toISOString(),
      cards,
      relationships,
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "canopy-pack.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function normalizeImportedRelationship(raw, index) {
    const ts = Date.now();
    const updatedAt = coerceTimestampMs(raw && raw.updatedAt, ts);
    const createdAt = coerceTimestampMs(raw && raw.createdAt, updatedAt);
    return {
      id: String(raw.id || "").trim() || `rel-import-${ts}-${index}`,
      sourceId: String(raw.sourceId || "").trim(),
      targetId: String(raw.targetId || "").trim(),
      type: String(raw.type || "연관"),
      context: String(raw.context || ""),
      createdAt,
      updatedAt,
    };
  }

  function buildRelationshipsFromImportedCards(cards) {
    if (!window.CanopyDB || typeof window.CanopyDB.relIdStable !== "function") return [];
    const out = [];
    const seen = new Set();
    const ts = Date.now();
    const list = Array.isArray(cards) ? cards : [];
    for (const c of list) {
      for (const conn of c.connections || []) {
        const peer = findCardByConnectionTargetFromList(conn.target, list);
        if (!peer || peer.id === c.id) continue;
        const id = window.CanopyDB.relIdStable(c.id, peer.id);
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({
          id,
          sourceId: c.id,
          targetId: peer.id,
          type: String(conn.type || "연관"),
          context: String(conn.context || ""),
          createdAt: ts,
          updatedAt: ts,
        });
      }
    }
    return out;
  }

  function normalizeImportedCard(raw, index) {
    const givenId = String(raw.id || "").trim();
    const specs =
      Array.isArray(raw.specialties) && raw.specialties.length
        ? normalizeSpecialtiesInput(raw.specialties)
        : normalizeSpecialtiesInput(raw.specialty || "Cardiology");
    const category = String(raw.category || "disease").toLowerCase();
    const inferredId =
      givenId ||
      (raw.title
        ? deterministicCardIdFromParts(raw.title, raw.subtitle || "", category)
        : `card-import-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`);
    const ts = Date.now();
    const updatedAt = coerceTimestampMs(raw && raw.updatedAt, ts);
    const createdAt = coerceTimestampMs(raw && raw.createdAt, updatedAt);
    return {
      id: inferredId,
      title: raw.title || "",
      subtitle: raw.subtitle || "",
      category,
      specialties: specs,
      note: raw.note || "",
      errorNote: raw.errorNote || "",
      contraNote: raw.contraNote || "",
      createdAt,
      updatedAt,
      connections: Array.isArray(raw.connections)
        ? raw.connections.map((x) => ({
            target: x.target || "",
            context: x.context || "",
            type: x.type || "연관",
          }))
        : [],
    };
  }

  function hashString(input) {
    const s = String(input || "");
    let hash = 5381;
    for (let i = 0; i < s.length; i++) {
      hash = (hash * 33) ^ s.charCodeAt(i);
    }
    return (hash >>> 0).toString(36);
  }

  function deterministicCardIdFromParts(title, subtitle, category) {
    const t = String(title || "").trim();
    const st = String(subtitle || "").trim();
    const cat = String(category || "disease").trim().toLowerCase();
    const base = `${t}||${st}||${cat}`;
    return `card-${hashString(base)}`;
  }

  function parseCanopyPackFromText(text) {
    const raw = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!raw) return { cards: [], relationships: [] };
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return { cards: [], relationships: [] };
    const cardsRaw = Array.isArray(data.cards) ? data.cards.map((c, i) => normalizeImportedCard(c, i)) : [];
    let relationships = [];
    if (Array.isArray(data.relationships) && data.relationships.length) {
      relationships = data.relationships.map((r, i) => normalizeImportedRelationship(r, i));
    } else if (cardsRaw.length) {
      relationships = buildRelationshipsFromImportedCards(cardsRaw);
    } else {
      relationships = [];
    }
    const cards = cardsRaw.map((c) => stripCardPersistFields(c));
    return { cards, relationships };
  }

  /**
   * GitHub Pages 등: 카드가 하나도 없을 때 data/default-canopy-pack.json 자동 설치.
   * 끄려면 페이지 스크립트 전에 window.CANOPY_DISABLE_DEFAULT_PACK = true
   * URL 바꾸려면 window.CANOPY_DEFAULT_PACK_URL = "절대/상대 URL"
   */
  async function tryBootstrapDefaultPackFromRepo() {
    if (typeof window !== "undefined" && window.CANOPY_DISABLE_DEFAULT_PACK === true) return false;
    const override = typeof window !== "undefined" && window.CANOPY_DEFAULT_PACK_URL;
    const url =
      typeof override === "string" && override.trim()
        ? override.trim()
        : `${canopyRoutePrefix()}data/default-canopy-pack.json`;
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return false;
      const pack = parseCanopyPackFromText(await res.text());
      if (!Array.isArray(pack.cards) || !pack.cards.length) return false;
      state.cards = pack.cards;
      state.relationships = Array.isArray(pack.relationships) ? pack.relationships : [];
      if (state.cards[0]) {
        state.selectedCardId = state.cards[0].id;
        state.activeEditCardId = state.cards[0].id;
      }
      await saveState(state);
      return true;
    } catch (e) {
      console.warn("[Canopy] 기본 팩 자동 로드 실패(무시):", e && e.message ? e.message : e);
      return false;
    }
  }

  async function forceInstallDefaultPackFromRepo() {
    const override = typeof window !== "undefined" && window.CANOPY_DEFAULT_PACK_URL;
    const url =
      typeof override === "string" && override.trim()
        ? override.trim()
        : `${canopyRoutePrefix()}data/default-canopy-pack.json`;
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return false;
      const pack = parseCanopyPackFromText(await res.text());
      if (!Array.isArray(pack.cards) || !pack.cards.length) return false;
      state.cards = pack.cards;
      state.relationships = Array.isArray(pack.relationships) ? pack.relationships : [];
      if (state.cards[0]) {
        state.selectedCardId = state.cards[0].id;
        state.activeEditCardId = state.cards[0].id;
      }
      state.mindmapNodePositions = {};
      state.mindmapSatellitePageByCard = {};
      state.mindmapSatelliteExpanded = {};
      await saveState(state);
      renderByPage();
      return true;
    } catch (e) {
      console.warn("[Canopy] 기본 팩 강제 재설치 실패:", e && e.message ? e.message : e);
      return false;
    }
  }

  function parseCardsFromTxt(text) {
    const raw = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!raw) return [];
    const parts = raw.split(/\n(?=# 카드\s*\d+)/);
    const out = [];
    let seq = 0;
    for (const part of parts) {
      const block = part.trim();
      if (!/^# 카드\s*\d+/m.test(block)) continue;
      const card = parseSingleTxtCardBlock(block, seq++);
      if (card) out.push(card);
    }
    return out;
  }

  function parseSingleTxtCardBlock(block, index) {
    const lines = block.split(/\r?\n/);
    const card = normalizeImportedCard({}, index);
    let inConnections = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^# 카드\s*\d+\s*$/.test(line.trim())) continue;
      if (line.trim() === "연결:") {
        inConnections = true;
        continue;
      }
      const connLine = line.match(/^\s*-\s*\d+\.\s+(.+?)\s*\|\s*맥락:\s*(.*?)\s*\|\s*타입:\s*(.*)$/);
      if (inConnections && connLine) {
        card.connections.push({
          target: connLine[1].trim(),
          context: connLine[2].trim(),
          type: connLine[3].trim() || "연관",
        });
        continue;
      }
      if (inConnections && /없음/.test(line)) {
        continue;
      }
      if (inConnections && line.trim() === "") {
        continue;
      }
      const fieldKeys =
        /^(id|제목|부제|카테고리|전문과|나의 노트|오답 노트|금기):/i.test(line) ||
        line.trim().toLowerCase() === "연결:";
      if (fieldKeys) {
        inConnections = false;
      }
      let m = line.match(/^id:\s*(.*)$/i);
      if (m) {
        const rawId = String(m[1] || "").trim();
        if (rawId) card.id = rawId;
        continue;
      }
      m = line.match(/^제목:\s*(.*)$/);
      if (m) {
        card.title = m[1];
        continue;
      }
      m = line.match(/^부제:\s*(.*)$/);
      if (m) {
        card.subtitle = m[1];
        continue;
      }
      m = line.match(/^카테고리:\s*(.*)$/);
      if (m) {
        card.category = (m[1] || "disease").toLowerCase();
        continue;
      }
      m = line.match(/^전문과:\s*(.*)$/);
      if (m) {
        card.specialties = normalizeSpecialtiesInput(m[1] || "Cardiology");
        continue;
      }
      m = line.match(/^나의 노트:\s*(.*)$/);
      if (m) {
        card.note = m[1];
        continue;
      }
      m = line.match(/^오답 노트:\s*(.*)$/);
      if (m) {
        card.errorNote = m[1];
        continue;
      }
      m = line.match(/^금기:\s*(.*)$/);
      if (m) {
        card.contraNote = m[1];
        continue;
      }
    }
    // TXT에서 id를 제공하지 않으면, placeholder id(card-import-*)를 title/subtitle 기반 안정 id로 교체
    if (
      (card.id || "").startsWith("card-import-") &&
      ((card.title || "").trim() || (card.subtitle || "").trim())
    ) {
      card.id = deterministicCardIdFromParts(card.title, card.subtitle, card.category || "disease");
    }
    return card.title || card.note || card.subtitle ? card : null;
  }

  async function mergeImportedCards(pack) {
    const rawCards = Array.isArray(pack.cards) ? pack.cards : [];
    const list = rawCards.map((c, i) => normalizeImportedCard(c, i));
    let importRels = Array.isArray(pack.relationships) ? pack.relationships.map((r, i) => normalizeImportedRelationship(r, i)) : [];
    if (!importRels.length && list.length) importRels = buildRelationshipsFromImportedCards(list);

    if (!list.length && !importRels.length) throw new Error("가져올 카드나 연결이 없습니다.");

    const current = Array.isArray(state.cards) ? state.cards.map((c) => stripCardPersistFields({ ...c })) : [];
    const byId = new Map(current.map((c) => [c.id, c]));

    list.forEach((incomingFull) => {
      const incoming = stripCardPersistFields({ ...incomingFull });
      const existing = byId.get(incoming.id);
      const iu = coerceTimestampMs(incoming.updatedAt, 0);
      if (!existing) {
        current.unshift(incoming);
        byId.set(incoming.id, incoming);
        return;
      }
      const eu = coerceTimestampMs(existing.updatedAt, 0);
      if (iu >= eu) {
        const ca = typeof existing.createdAt === "number" ? existing.createdAt : incoming.createdAt;
        Object.assign(existing, incoming);
        existing.createdAt = ca;
      }
    });

    state.cards = current;

    const idSet = new Set((state.cards || []).map((c) => c.id));
    importRels = importRels.filter((ir) => {
      const ok = idSet.has(ir.sourceId) && idSet.has(ir.targetId);
      if (!ok) {
        console.warn(
          "[Canopy] 연결 스킵 (해당 id 카드 없음):",
          ir.sourceId,
          "→",
          ir.targetId,
          ir.id || ""
        );
      }
      return ok;
    });

    const relList = Array.isArray(state.relationships) ? [...state.relationships] : [];
    const relById = new Map(relList.map((r) => [r.id, r]));
    importRels.forEach((ir) => {
      const ex = relById.get(ir.id);
      const iu = coerceTimestampMs(ir.updatedAt, 0);
      if (!ex) {
        relList.push(ir);
        relById.set(ir.id, ir);
        return;
      }
      const eu = coerceTimestampMs(ex.updatedAt, 0);
      if (iu >= eu) Object.assign(ex, ir);
    });
    state.relationships = relList;

    if (list.length) {
      state.selectedCardId = list[0].id;
      state.activeEditCardId = list[0].id;
    } else if (importRels.length) {
      const anchor = importRels[0].sourceId;
      const pick = (state.cards || []).find((c) => c.id === anchor) || (state.cards || [])[0];
      if (pick) {
        state.selectedCardId = pick.id;
        state.activeEditCardId = pick.id;
      }
    }
    state.mindmapNodePositions = {};
    state.mindmapSatellitePageByCard = {};
    state.mindmapSatelliteExpanded = {};

    await saveState(state);
    await reloadStateFromIndexedDb();
    const card = list.length
      ? (state.cards || []).find((c) => c.id === list[0].id) || (state.cards || [])[0] || list[0]
      : getSelectedCard();
    applyCardToEditState(card);
    renderByPage();
  }

  async function applyImportedCards(pack) {
    const rawCards = Array.isArray(pack.cards) ? pack.cards : [];
    const list = rawCards.map((c, i) => normalizeImportedCard(c, i));
    if (!list.length) {
      throw new Error(
        "전체 덮어쓰기에는 카드가 포함된 팩이 필요합니다. 연결만 추가할 때는 병합을 선택하세요."
      );
    }
    const seen = new Set();
    list.forEach((c, i) => {
      if (seen.has(c.id)) {
        c.id = `card-import-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`;
      }
      seen.add(c.id);
    });
    let rels = Array.isArray(pack.relationships) ? pack.relationships.map((r, i) => normalizeImportedRelationship(r, i)) : [];
    if (!rels.length) rels = buildRelationshipsFromImportedCards(list);
    state.cards = list.map((c) => stripCardPersistFields(c));
    state.relationships = rels;
    state.selectedCardId = state.cards[0].id;
    state.activeEditCardId = state.cards[0].id;
    state.mindmapNodePositions = {};
    state.mindmapSatellitePageByCard = {};
    state.mindmapSatelliteExpanded = {};
    await saveState(state);
    await reloadStateFromIndexedDb();
    applyCardToEditState(state.cards[0]);
    renderByPage();
  }

  function safeFileName(value) {
    return (value || "card").replace(/[\\/:*?"<>|]/g, "_");
  }

  function pickTodayConceptCard() {
    const cards = state.cards || [];
    if (!cards.length) return null;
    const conceptFirst = cards.find((c) => (c.category || "").toLowerCase() === "concept");
    if (conceptFirst) return conceptFirst;
    const needle = stripParen(state.diseaseSubtitle || "").toLowerCase();
    if (needle) {
      const found = cards.find((c) => {
        const sub = stripParen(c.subtitle || "").toLowerCase();
        const title = (c.title || "").toLowerCase();
        return sub === needle || title.includes(needle) || (needle.length > 2 && needle.includes(title));
      });
      if (found) return found;
    }
    return cards[0];
  }

  function bindHomeTodayConcept() {
    const btn = document.querySelector("#home-today-concept");
    if (!btn || btn.dataset.boundHomeToday === "1") return;
    btn.dataset.boundHomeToday = "1";
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-target-card-id");
      if (id) {
        state.selectedCardId = id;
        void saveState(state);
        navigateTo("card");
        return;
      }
      const list = state.cards || [];
      if (list.length) {
        state.selectedCardId = list[0].id;
        void saveState(state);
      }
      navigateTo("card");
    });
  }

  function bindHomeTodayCardHost() {
    const host = document.querySelector("#home-today-card-host");
    if (!host || host.dataset.boundTodayHost === "1") return;
    host.dataset.boundTodayHost = "1";
    host.addEventListener("click", (e) => {
      const el = e.target.closest("[data-home-open-card]");
      if (!el) return;
      const id = el.getAttribute("data-home-open-card");
      if (!id) return;
      state.selectedCardId = id;
      state.homeOpenCardId = id;
      void saveState(state);
      navigateTo("card");
    });
  }

  function bindHomeSpecialtyTabs() {
    const specialtyCards = Array.from(document.querySelectorAll("main .grid > div"));
    specialtyCards.forEach((cardEl) => {
      const titleEl = cardEl.querySelector("h3");
      if (!titleEl) return;
      const specialty = (titleEl.textContent || "").trim();
      const buttons = cardEl.querySelectorAll(".grid button");
      if (!buttons.length) return;

      let panel = cardEl.querySelector(".specialty-detail-panel");
      if (!panel) {
        panel = document.createElement("div");
        panel.className =
          "specialty-detail-panel mt-4 p-4 rounded-2xl bg-white/80 border border-outline-variant/20 text-sm text-on-surface-variant hidden";
        cardEl.appendChild(panel);
      }

      buttons.forEach((button) => {
        button.addEventListener("click", (event) => {
          event.preventDefault();
          const category = (button.textContent || "").trim().toLowerCase();
          const all = Array.isArray(state.cards) ? state.cards : [];
          const panelKey = normalizeSpecialtyToEnglish(specialty);
          const matched = all.filter(
            (c) =>
              getCardSpecialtiesList(c).includes(panelKey) &&
              (c.category || "disease").toLowerCase() === category
          );

          if (!matched.length) {
            panel.innerHTML = `
            <div class="flex items-center justify-between mb-2">
              <strong class="uppercase tracking-wider text-primary">${escapeHtml(category)}</strong>
              <span class="text-xs text-outline">${escapeHtml(specialty)}</span>
            </div>
            <p class="text-center text-outline italic py-2">해당하는 저장 카드가 없습니다.</p>
            `;
            panel.classList.remove("hidden");
            return;
          }

          panel.innerHTML = `
            <div class="flex items-center justify-between mb-2">
              <strong class="uppercase tracking-wider text-primary">${escapeHtml(category)}</strong>
              <span class="text-xs text-outline">${matched.length}개</span>
            </div>
            <ul class="space-y-1.5 text-left max-h-64 overflow-y-auto overscroll-contain">${matched
              .map(
                (c) =>
                  `<li><button type="button" class="home-card-pick w-full text-left rounded-xl px-3 py-2 hover:bg-primary/5 border border-transparent hover:border-primary/15 text-on-surface font-medium transition-colors" data-card-id="${escapeHtml(c.id)}">${escapeHtml(c.title || "제목 없음")}<span class="block text-xs font-normal text-outline truncate">${escapeHtml(c.subtitle || "")}</span></button></li>`
              )
              .join("")}</ul>
          `;
          panel.classList.remove("hidden");

          panel.querySelectorAll(".home-card-pick").forEach((pickBtn) => {
            pickBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              const id = pickBtn.getAttribute("data-card-id");
              if (!id) return;
              state.selectedCardId = id;
              state.homeOpenCardId = id;
              void saveState(state);
              navigateTo("card");
            });
          });
        });
      });
    });
  }

  function startApp() {
    ensureStateShape();
    void saveState(state);
    bindBottomNavigation();
    bindGenericRouteButtons();
    bindPageSpecificRouting();
    bindEditableFields();
    renderByPage();
    if (isMindmapShellPage() && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => renderByPage());
    }
    if (page === "home") {
      bindHomeSpecialtyTabs();
      bindHomeTodayConcept();
      bindHomeTodayCardHost();
    }
  }

  if (!window.CanopyDB || typeof window.CanopyDB.loadFullState !== "function") {
    console.error("[Canopy] CanopyDB를 불러오지 못했습니다. dexie.min.js와 canopy-db.js를 확인하세요.");
    startApp();
  } else {
    window.CanopyDB
      .loadFullState()
      .then(async (loaded) => {
        const ui = loaded && loaded.ui && typeof loaded.ui === "object" ? loaded.ui : {};
        Object.assign(state, ui);
        state.cards = Array.isArray(loaded.cards) ? loaded.cards : [];
        state.relationships = Array.isArray(loaded.relationships) ? loaded.relationships : [];
        if (!state.cards.length) {
          await tryBootstrapDefaultPackFromRepo();
        }
        startApp();
      })
      .catch((err) => {
        console.error("[Canopy] IndexedDB 로드 실패:", err);
        startApp();
      });
  }

  if ("serviceWorker" in navigator) {
    const swUrl = `${canopyRoutePrefix()}sw.js`;
    const swScope = canopyRoutePrefix() === "./" ? "./" : "../";
    navigator.serviceWorker.register(swUrl, { scope: swScope }).catch(() => {});
  }
})();
