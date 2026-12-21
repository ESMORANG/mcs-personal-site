/**
 * AdminLedgerDO — SQLite Durable Object for LinLin bookkeeping & daily snapshots.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidCalendarDate(dateStr) {
  const m = DATE_RE.exec(dateStr);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function validateLedgerEntry(input) {
  const entryDate = String(input?.entryDate || input?.entry_date || "").trim();
  if (!isValidCalendarDate(entryDate)) {
    return { ok: false, error: "日期格式需为有效 YYYY-MM-DD" };
  }
  const ordersCount = Number(input?.ordersCount ?? input?.orders_count ?? 0);
  const grossAmount = Number(input?.grossAmount ?? input?.gross_amount ?? 0);
  const netProfit = Number(input?.netProfit ?? input?.net_profit ?? 0);
  const note = String(input?.note || "").trim().slice(0, 120);

  if (!Number.isInteger(ordersCount) || ordersCount < 0 || ordersCount > 100_000) {
    return { ok: false, error: "订单数需为非负整数" };
  }
  if (!Number.isFinite(grossAmount) || grossAmount < 0 || grossAmount > 10_000_000) {
    return { ok: false, error: "销售额需为有效非负数字" };
  }
  if (!Number.isFinite(netProfit) || netProfit < -1_000_000 || netProfit > 10_000_000) {
    return { ok: false, error: "净收益需为有效数字" };
  }

  return {
    ok: true,
    value: {
      entryDate,
      ordersCount,
      grossAmount: Math.round(grossAmount * 100) / 100,
      netProfit: Math.round(netProfit * 100) / 100,
      note,
    },
  };
}

/**
 * Parse pasted CSV/TSV lines: `日期,订单数,销售额,净收益,备注`
 * Automatically skips header rows and blank lines.
 */
export function parseBulkLedgerText(rawText) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { ok: false, error: "粘贴内容为空", entries: [] };
  }
  if (lines.length > 200) {
    return { ok: false, error: "单次最多导入 200 行", entries: [] };
  }

  const entries = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const cols = line.includes("\t")
      ? line.split("\t").map((s) => s.trim())
      : line.split(",").map((s) => s.trim());

    // Skip optional header line
    if (idx === 0 && !DATE_RE.test(cols[0]) && /日期|date/i.test(cols[0])) {
      continue;
    }

    const res = validateLedgerEntry({
      entryDate: cols[0],
      ordersCount: cols[1] === undefined || cols[1] === "" ? 0 : Number(cols[1]),
      grossAmount: cols[2] === undefined || cols[2] === "" ? 0 : Number(cols[2]),
      netProfit: cols[3] === undefined || cols[3] === "" ? 0 : Number(cols[3]),
      note: cols.slice(4).join(" "),
    });
    if (!res.ok) {
      return { ok: false, error: `第 ${idx + 1} 行格式有误：${res.error}`, entries: [] };
    }
    entries.push(res.value);
  }

  if (entries.length === 0) {
    return { ok: false, error: "未解析到有效数据行", entries: [] };
  }
  return { ok: true, entries };
}

function roundMoney(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

export class AdminLedgerDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.initialized = false;
  }

  ensureSchema() {
    if (this.initialized) return;
    this.state.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS linlin_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_date TEXT NOT NULL,
        orders_count INTEGER NOT NULL DEFAULT 0,
        gross_amount REAL NOT NULL DEFAULT 0,
        net_profit REAL NOT NULL DEFAULT 0,
        note TEXT NOT NULL DEFAULT '',
        created_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_linlin_date ON linlin_entries(entry_date DESC, id DESC);
    `);
    this.initialized = true;
  }

  getLedgerSnapshot(nowMs = Date.now()) {
    this.ensureSchema();
    const sql = this.state.storage.sql;
    const nowDate = new Date(nowMs);
    const monthPrefix = nowDate.toISOString().slice(0, 7); // YYYY-MM
    const thirtyDaysAgo = new Date(nowMs - 30 * 86_400_000).toISOString().slice(0, 10);

    const agg = (whereSql, params = []) => {
      const row = sql
        .exec(
          `SELECT
             COALESCE(SUM(orders_count), 0) AS orders,
             COALESCE(SUM(gross_amount), 0) AS gross,
             COALESCE(SUM(net_profit), 0) AS net,
             COUNT(*) AS records
           FROM linlin_entries ${whereSql}`,
          ...params
        )
        .toArray()[0] || {};
      return {
        orders: Number(row.orders) || 0,
        gross: roundMoney(row.gross),
        net: roundMoney(row.net),
        records: Number(row.records) || 0,
      };
    };

    const entries = sql
      .exec(
        `SELECT id, entry_date, orders_count, gross_amount, net_profit, note, created_ms
         FROM linlin_entries
         ORDER BY entry_date DESC, id DESC
         LIMIT 60`
      )
      .toArray()
      .map((r) => ({
        id: Number(r.id),
        entryDate: String(r.entry_date),
        ordersCount: Number(r.orders_count) || 0,
        grossAmount: roundMoney(r.gross_amount),
        netProfit: roundMoney(r.net_profit),
        note: String(r.note || ""),
        createdMs: Number(r.created_ms) || 0,
      }));

    return {
      month: monthPrefix,
      summary: {
        thisMonth: agg("WHERE entry_date LIKE ?", [`${monthPrefix}-%`]),
        last30d: agg("WHERE entry_date >= ?", [thirtyDaysAgo]),
        allTime: agg(""),
      },
      entries,
    };
  }

  insertEntries(list, nowMs = Date.now()) {
    this.ensureSchema();
    const sql = this.state.storage.sql;
    const runBatch = () => {
      for (const item of list) {
        sql.exec(
          `INSERT INTO linlin_entries (entry_date, orders_count, gross_amount, net_profit, note, created_ms)
           VALUES (?, ?, ?, ?, ?, ?)`,
          item.entryDate,
          item.ordersCount,
          item.grossAmount,
          item.netProfit,
          item.note,
          nowMs
        );
      }
    };
    if (typeof this.state.storage.transactionSync === "function") {
      this.state.storage.transactionSync(runBatch);
    } else {
      runBatch();
    }
    return this.getLedgerSnapshot(nowMs);
  }

  deleteEntry(id, nowMs = Date.now()) {
    this.ensureSchema();
    this.state.storage.sql.exec("DELETE FROM linlin_entries WHERE id = ?", id);
    return this.getLedgerSnapshot(nowMs);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });

    if (request.method === "GET" && url.pathname === "/internal/ledger") {
      return json({ ok: true, ...this.getLedgerSnapshot() });
    }

    if (request.method === "POST" && url.pathname === "/internal/ledger") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: "请求体非合法 JSON" }, 400);
      }
      const checked = validateLedgerEntry(body);
      if (!checked.ok) {
        return json({ ok: false, error: checked.error }, 400);
      }
      const snap = this.insertEntries([checked.value]);
      return json({ ok: true, inserted: 1, ...snap }, 201);
    }

    if (request.method === "POST" && url.pathname === "/internal/ledger/import") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: "请求体非合法 JSON" }, 400);
      }
      const parsed = parseBulkLedgerText(body?.text);
      if (!parsed.ok) {
        return json({ ok: false, error: parsed.error }, 400);
      }
      const snap = this.insertEntries(parsed.entries);
      return json({ ok: true, inserted: parsed.entries.length, ...snap }, 201);
    }

    const delMatch = url.pathname.match(/^\/internal\/ledger\/(\d+)$/);
    if (request.method === "DELETE" && delMatch) {
      const id = Number(delMatch[1]);
      if (!Number.isInteger(id) || id <= 0) {
        return json({ ok: false, error: "无效记录 ID" }, 400);
      }
      const snap = this.deleteEntry(id);
      return json({ ok: true, deletedId: id, ...snap });
    }

    return json({ ok: false, error: "not_found" }, 404);
  }
}
