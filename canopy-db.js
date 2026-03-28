/**
 * Canopy — IndexedDB persistence (Dexie)
 * - tables: cards, relationships, kv (UI meta)
 * - one-time migration from legacy localStorage canopyAppStateV1
 */
(function (global) {
  const LEGACY_LS_KEY = "canopyAppStateV1";
  const KV_UI_KEY = "ui";

  function simpleHash(input) {
    const s = String(input || "");
    let h = 5381;
    for (let i = 0; i < s.length; i++) {
      h = (h * 33) ^ s.charCodeAt(i);
    }
    return (h >>> 0).toString(36);
  }

  function relIdStable(sourceId, targetId) {
    return `rel-${simpleHash(`${sourceId}>>${targetId}`)}`;
  }

  /** 문자열 숫자·ISO 날짜 등을 ms 정수로 통일 (병합 비교 시 NaN 방지) */
  function coerceMs(v) {
    if (v === null || v === undefined || v === "") return 0;
    if (typeof v === "number" && Number.isFinite(v)) {
      const n = Math.floor(v);
      return n > 0 ? n : 0;
    }
    if (typeof v === "bigint") {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    }
    if (typeof v === "string") {
      const t = v.trim();
      if (!t) return 0;
      const num = Number(t);
      if (Number.isFinite(num) && num > 0) return Math.floor(num);
      const parsed = Date.parse(t);
      if (!Number.isNaN(parsed)) return parsed;
    }
    return 0;
  }

  function normLabel(s) {
    return String(s || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function cardDisplayKeys(card) {
    const keys = new Set();
    const t = normLabel(card.title);
    const st = normLabel(card.subtitle);
    if (t) keys.add(t);
    if (st) keys.add(st);
    if (t && st) keys.add(normLabel(`${card.title} ${card.subtitle}`));
    return keys;
  }

  function findPeerByTargetLabel(cards, targetStr) {
    const want = normLabel(targetStr);
    if (!want || want.includes("선택") || want.includes("없음")) return null;
    for (const c of cards) {
      for (const k of cardDisplayKeys(c)) {
        if (k && k === want) return c;
      }
    }
    for (const c of cards) {
      const t = normLabel(c.title || "");
      if (t.length >= 2 && (want === t || want.startsWith(`${t} `) || want.startsWith(`${t}(`))) return c;
    }
    return null;
  }

  function convertLegacyToFlat(parsed) {
    const ui = { ...(parsed && typeof parsed === "object" ? parsed : {}) };
    delete ui.cards;
    const cardList = Array.isArray(parsed && parsed.cards) ? parsed.cards : [];
    const cards = [];
    const relationships = [];
    const pairLast = new Map();

    for (const c of cardList) {
      const { connections: _co, specialty: _sp, ...rest } = c;
      const specs =
        Array.isArray(c.specialties) && c.specialties.length
          ? [...c.specialties]
          : typeof c.specialty === "string" && c.specialty.trim()
            ? [c.specialty.trim()]
            : [];
      cards.push({
        ...rest,
        specialties: specs.length ? specs : ["Cardiology"],
        createdAt: typeof c.createdAt === "number" ? c.createdAt : 0,
        updatedAt: typeof c.updatedAt === "number" ? c.updatedAt : 0,
      });
    }

    const ts = Date.now();
    for (const c of cardList) {
      if (!Array.isArray(c.connections)) continue;
      for (const conn of c.connections) {
        const peer = findPeerByTargetLabel(cardList, conn.target);
        if (!peer || peer.id === c.id) continue;
        const id = relIdStable(c.id, peer.id);
        pairLast.set(id, {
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
    pairLast.forEach((v) => relationships.push(v));

    return { cards, relationships, ui };
  }

  if (typeof Dexie === "undefined") {
    global.CanopyDB = {
      async loadFullState() {
        return { cards: [], relationships: [], ui: {} };
      },
      async persist() {
        throw new Error("Dexie not loaded");
      },
      relIdStable,
      simpleHash,
    };
    return;
  }

  const db = new Dexie("CanopyClinicalDB_v2");

  db.version(1).stores({
    cards: "id, updatedAt",
    relationships: "id, sourceId, targetId, updatedAt",
    kv: "key",
  });

  let legacyMigrated = false;

  async function migrateLegacyLocalStorageOnce() {
    if (legacyMigrated) return;
    const n = await db.cards.count();
    if (n > 0) {
      legacyMigrated = true;
      return;
    }
    const raw = global.localStorage && global.localStorage.getItem(LEGACY_LS_KEY);
    if (!raw) {
      legacyMigrated = true;
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      const { cards, relationships, ui } = convertLegacyToFlat(parsed);
      await db.transaction("rw", db.cards, db.relationships, db.kv, async () => {
        if (cards.length) await db.cards.bulkPut(cards);
        if (relationships.length) await db.relationships.bulkPut(relationships);
        const existing = await db.kv.get(KV_UI_KEY);
        const mergedUi = { ...(existing && existing.value ? existing.value : {}), ...ui };
        await db.kv.put({ key: KV_UI_KEY, value: mergedUi });
      });
      try {
        global.localStorage.removeItem(LEGACY_LS_KEY);
      } catch (e) {
        /* ignore */
      }
    } catch (e) {
      console.warn("[CanopyDB] Legacy migration failed:", e);
    }
    legacyMigrated = true;
  }

  async function loadFullState() {
    await db.open();
    await migrateLegacyLocalStorageOnce();
    const cards = await db.cards.toArray();
    const relationships = await db.relationships.toArray();
    const row = await db.kv.get(KV_UI_KEY);
    const ui = row && row.value && typeof row.value === "object" ? row.value : {};
    return { cards, relationships, ui };
  }

  async function persist(state) {
    if (!state || typeof state !== "object") return;
    const cards = (state.cards || []).map((c) => {
      const copy = { ...c };
      delete copy.connections;
      delete copy.specialty;
      return copy;
    });
    const rels = Array.isArray(state.relationships) ? state.relationships : [];
    const ui = { ...state };
    delete ui.cards;
    delete ui.relationships;

    await db.transaction("rw", db.cards, db.relationships, db.kv, async () => {
      await db.cards.clear();
      await db.cards.bulkPut(cards);
      await db.relationships.clear();
      await db.relationships.bulkPut(rels);
      await db.kv.put({ key: KV_UI_KEY, value: ui });
    });
  }

  /**
   * 병합 가져오기: 카드/관계를 updatedAt 기준으로 put (전체 clear 없음)
   */
  async function bulkMergePut(importCards, importRels) {
    const CHUNK = 200;
    await db.open();
    for (let i = 0; i < importCards.length; i += CHUNK) {
      const slice = importCards.slice(i, i + CHUNK);
      await db.transaction("rw", db.cards, async () => {
        for (const c of slice) {
          const copy = { ...c };
          delete copy.connections;
          delete copy.specialty;
          const ex = await db.cards.get(copy.id);
          const cu = coerceMs(copy.updatedAt);
          const eu = ex ? coerceMs(ex.updatedAt) : -1;
          if (!ex || cu >= eu) await db.cards.put(copy);
        }
      });
      await new Promise((r) => global.requestAnimationFrame(() => r()));
    }
    for (let i = 0; i < importRels.length; i += CHUNK) {
      const slice = importRels.slice(i, i + CHUNK);
      await db.transaction("rw", db.relationships, async () => {
        for (const r of slice) {
          const ex = await db.relationships.get(r.id);
          const ru = coerceMs(r.updatedAt);
          const eu = ex ? coerceMs(ex.updatedAt) : -1;
          if (!ex || ru >= eu) await db.relationships.put(r);
        }
      });
      await new Promise((r) => global.requestAnimationFrame(() => r()));
    }
  }

  async function replaceAll(cards, relationships, ui) {
    await db.open();
    await db.transaction("rw", db.cards, db.relationships, db.kv, async () => {
      await db.cards.clear();
      await db.relationships.clear();
      if (cards.length) await db.cards.bulkPut(cards);
      if (relationships.length) await db.relationships.bulkPut(relationships);
      await db.kv.put({ key: KV_UI_KEY, value: ui && typeof ui === "object" ? ui : {} });
    });
  }

  global.CanopyDB = {
    db,
    loadFullState,
    persist,
    bulkMergePut,
    replaceAll,
    relIdStable,
    simpleHash,
    KV_UI_KEY,
    LEGACY_LS_KEY,
  };
})(typeof window !== "undefined" ? window : globalThis);
