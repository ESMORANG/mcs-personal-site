/**
 * Resilient parallel data aggregators for admin.esmorang.dev
 * Every upstream call has a strict timeout and degrades gracefully on error
 * so one unavailable dependency never blocks the rest of the dashboard.
 */

const CF_GRAPHQL_URL = "https://api.cloudflare.com/client/v4/graphql";

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 6000, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

export function clampDays(rawDays) {
  const n = Number(rawDays);
  if (n === 30) return 30;
  return 7;
}

function isoDateDaysAgo(days, nowMs = Date.now()) {
  const d = new Date(nowMs - days * 86_400_000);
  return d.toISOString();
}

function formatUtcDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * 1. Cloudflare Web Analytics via GraphQL (rumPageloadEventsAdaptiveGroups)
 */
export async function fetchCloudflareAnalytics(env, { days = 7, nowMs = Date.now(), fetchImpl = fetch } = {}) {
  const windowDays = clampDays(days);
  const token = String(env?.CF_ANALYTICS_TOKEN || "").trim();
  const accountId = String(env?.CF_ACCOUNT_ID || "").trim();
  const siteTag = String(env?.CF_ANALYTICS_SITE_TAG || "").trim();

  if (!token || !accountId) {
    return {
      status: "unconfigured",
      message: "未配置 CF_ANALYTICS_TOKEN（仅需 Account Analytics: Read 最小权限）",
      days: windowDays,
      totals: { views: 0, visits: 0 },
      daily: [],
      topPages: [],
      hosts: [],
    };
  }

  const since = isoDateDaysAgo(windowDays, nowMs);
  const until = new Date(nowMs + 60_000).toISOString();
  const safeSiteTag = /^[a-zA-Z0-9_-]{1,64}$/.test(siteTag) ? siteTag : "";
  const siteFilter = safeSiteTag ? `siteTag: $siteTag,` : "";
  const queryVarDecl = safeSiteTag
    ? "$accountTag: String!, $since: Time!, $until: Time!, $siteTag: String!"
    : "$accountTag: String!, $since: Time!, $until: Time!";

  const query = `query AdminWebAnalytics(${queryVarDecl}) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        daily: rumPageloadEventsAdaptiveGroups(
          limit: 60
          filter: { ${siteFilter} datetime_geq: $since, datetime_lt: $until }
          orderBy: [date_ASC]
        ) {
          count
          sum { visits }
          dimensions { date }
        }
        topPages: rumPageloadEventsAdaptiveGroups(
          limit: 15
          filter: { ${siteFilter} datetime_geq: $since, datetime_lt: $until }
          orderBy: [count_DESC]
        ) {
          count
          sum { visits }
          dimensions { requestHost requestPath }
        }
        hosts: rumPageloadEventsAdaptiveGroups(
          limit: 10
          filter: { ${siteFilter} datetime_geq: $since, datetime_lt: $until }
          orderBy: [count_DESC]
        ) {
          count
          sum { visits }
          dimensions { requestHost }
        }
      }
    }
  }`;

  try {
    const res = await fetchJsonWithTimeout(
      CF_GRAPHQL_URL,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query,
          variables: safeSiteTag
            ? { accountTag: accountId, since, until, siteTag: safeSiteTag }
            : { accountTag: accountId, since, until },
        }),
      },
      7000,
      fetchImpl
    );

    if (!res.ok) {
      return {
        status: "error",
        message: `Cloudflare GraphQL 返回 HTTP ${res.status}`,
        days: windowDays,
        totals: { views: 0, visits: 0 },
        daily: [],
        topPages: [],
        hosts: [],
      };
    }

    if (Array.isArray(res.json?.errors) && res.json.errors.length > 0) {
      const msg = res.json.errors[0]?.message || "GraphQL 查询报错";
      return {
        status: "error",
        message: msg,
        days: windowDays,
        totals: { views: 0, visits: 0 },
        daily: [],
        topPages: [],
        hosts: [],
      };
    }

    const acc = res.json?.data?.viewer?.accounts?.[0] || {};
    const dailyRaw = Array.isArray(acc.daily) ? acc.daily : [];
    const byDate = new Map();
    for (const row of dailyRaw) {
      const date = String(row?.dimensions?.date || "");
      if (!date) continue;
      const prev = byDate.get(date) || { date, views: 0, visits: 0 };
      prev.views += Number(row?.count) || 0;
      prev.visits += Number(row?.sum?.visits) || 0;
      byDate.set(date, prev);
    }

    // Fill zero-traffic dates so the trend chart has a continuous x-axis
    const daily = [];
    for (let i = windowDays - 1; i >= 0; i--) {
      const date = formatUtcDate(nowMs - i * 86_400_000);
      daily.push(byDate.get(date) || { date, views: 0, visits: 0 });
    }

    let totalViews = 0;
    let totalVisits = 0;
    for (const d of daily) {
      totalViews += d.views;
      totalVisits += d.visits;
    }

    const topPages = (Array.isArray(acc.topPages) ? acc.topPages : [])
      .map((row) => ({
        host: String(row?.dimensions?.requestHost || ""),
        path: String(row?.dimensions?.requestPath || "/"),
        views: Number(row?.count) || 0,
        visits: Number(row?.sum?.visits) || 0,
      }))
      .slice(0, 10);

    const hosts = (Array.isArray(acc.hosts) ? acc.hosts : []).map((row) => ({
      host: String(row?.dimensions?.requestHost || ""),
      views: Number(row?.count) || 0,
      visits: Number(row?.sum?.visits) || 0,
    }));

    return {
      status: "ok",
      message: "",
      days: windowDays,
      totals: { views: totalViews, visits: totalVisits },
      daily,
      topPages,
      hosts,
    };
  } catch (err) {
    return {
      status: "error",
      message: err?.name === "AbortError" ? "Cloudflare GraphQL 请求超时" : String(err?.message || "请求失败"),
      days: windowDays,
      totals: { views: 0, visits: 0 },
      daily: [],
      topPages: [],
      hosts: [],
    };
  }
}

/**
 * 2. Knowledge Vault views ranking (kb-api.esmorang.dev + esmorang.dev/kb/manifest.json)
 */
export async function fetchKbRanking(env, { fetchImpl = fetch } = {}) {
  const kbApiBase = String(env?.KB_API_URL || "https://kb-api.esmorang.dev").replace(/\/+$/, "");
  const manifestUrl = String(env?.KB_MANIFEST_URL || "https://esmorang.dev/kb/manifest.json");

  try {
    const [viewsRes, manifestRes] = await Promise.all([
      fetchJsonWithTimeout(`${kbApiBase}/api/views`, { headers: { Accept: "application/json" } }, 5000, fetchImpl),
      fetchJsonWithTimeout(manifestUrl, { headers: { Accept: "application/json" } }, 5000, fetchImpl).catch(() => ({
        ok: false,
        json: null,
      })),
    ]);

    if (!viewsRes.ok || !viewsRes.json?.ok) {
      return {
        status: "error",
        message: `kb-api 返回 HTTP ${viewsRes.status}`,
        totalViews: 0,
        articleCount: 0,
        ranking: [],
      };
    }

    const viewsMap = viewsRes.json.views && typeof viewsRes.json.views === "object" ? viewsRes.json.views : {};
    const posts = Array.isArray(manifestRes?.json?.posts) ? manifestRes.json.posts : [];
    const metaBySlug = new Map();
    for (const p of posts) {
      if (p?.slug) metaBySlug.set(String(p.slug), p);
    }

    const slugs = new Set([...Object.keys(viewsMap), ...metaBySlug.keys()]);
    const ranking = [];
    let totalViews = 0;

    for (const slug of slugs) {
      const views = Number(viewsMap[slug]) || 0;
      totalViews += views;
      const meta = metaBySlug.get(slug);
      const rawUrl = typeof meta?.url === "string" ? meta.url.trim() : "";
      const safePath = rawUrl.startsWith("/") && !rawUrl.startsWith("//")
        ? rawUrl
        : `/kb/${encodeURIComponent(slug)}`;
      ranking.push({
        slug,
        title: String(meta?.title || slug),
        category: String(meta?.category || "知识库"),
        date: String(meta?.date || ""),
        url: `https://esmorang.dev${safePath}`,
        views,
      });
    }

    ranking.sort((a, b) => b.views - a.views || b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

    return {
      status: "ok",
      message: "",
      totalViews,
      articleCount: ranking.length,
      ranking,
    };
  } catch (err) {
    return {
      status: "error",
      message: err?.name === "AbortError" ? "kb-api 请求超时" : String(err?.message || "请求失败"),
      totalViews: 0,
      articleCount: 0,
      ranking: [],
    };
  }
}

/**
 * 3. ESMORANG Agent Hub overview via read-only token
 */
function toNullableNumber(v) {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function isRawAccountFrozen(acc) {
  return Boolean(acc && (acc.frozen === true || acc.health_status === "frozen" || acc.quota_tier === "frozen"));
}

function recordFrozenEntry(map, rawId, reason = "", frozenAtMs = 0) {
  const id = String(rawId || "").trim().slice(0, 64);
  if (!id) return;
  const nextReason = String(reason || "").trim().slice(0, 120);
  const rawTs = Number(frozenAtMs);
  const nextTs = Number.isFinite(rawTs) && rawTs > 0 ? Math.floor(rawTs) : 0;
  const prev = map.get(id);
  if (!prev) {
    map.set(id, { reason: nextReason, frozenAtMs: nextTs });
  } else {
    if (!prev.reason && nextReason) prev.reason = nextReason;
    if (!prev.frozenAtMs && nextTs) prev.frozenAtMs = nextTs;
  }
}

function buildGlobalFrozenMap(stateJson, rawNodes) {
  const map = new Map();
  const topFrozen = Array.isArray(stateJson?.frozen_accounts) ? stateJson.frozen_accounts : [];
  for (const f of topFrozen) {
    if (typeof f === "string") {
      recordFrozenEntry(map, f);
    } else if (f && f.frozen !== false && f.frozen !== 0) {
      recordFrozenEntry(map, f.account_id || f.id, f.reason, f.frozen_at_ms);
    }
  }
  for (const n of rawNodes) {
    const q = n?.quota;
    if (!q || typeof q !== "object") continue;
    if (Array.isArray(q.frozen_accounts)) {
      for (const f of q.frozen_accounts) {
        if (typeof f === "string") {
          recordFrozenEntry(map, f);
        } else if (f && f.frozen !== false && f.frozen !== 0) {
          recordFrozenEntry(map, f.account_id || f.id, f.reason, f.frozen_at_ms);
        }
      }
    }
    if ((q.frozen === true || q.health_status === "frozen" || q.quota_tier === "frozen") && q.active_account_id) {
      recordFrozenEntry(map, q.active_account_id, q.frozen_reason, 0);
    }
    if (Array.isArray(q.account_pool)) {
      for (const acc of q.account_pool) {
        if (isRawAccountFrozen(acc)) {
          recordFrozenEntry(map, acc?.id || acc?.alias, acc?.frozen_reason, acc?.frozen_at_ms);
        }
      }
    }
  }
  return map;
}

export async function fetchHubOverview(env, { fetchImpl = fetch } = {}) {
  const hubBase = String(env?.HUB_API_URL || "https://hub.esmorang.dev").replace(/\/+$/, "");
  const token = String(env?.HUB_READONLY_TOKEN || "").trim();

  if (!token) {
    return {
      status: "unconfigured",
      message: "未配置 HUB_READONLY_TOKEN",
      hubUrl: hubBase,
      nodes: [],
      onlineNodesCount: 0,
      accountPool: [],
      tasksSummary: { running: 0, queued: 0, waitingApproval: 0, succeeded: 0, failed: 0, total: 0 },
      recentTasks: [],
    };
  }

  try {
    const res = await fetchJsonWithTimeout(
      `${hubBase}/api/state`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      },
      5500,
      fetchImpl
    );

    if (!res.ok || !res.json) {
      return {
        status: "error",
        message: `Hub 返回 HTTP ${res.status}`,
        hubUrl: hubBase,
        nodes: [],
        onlineNodesCount: 0,
        accountPool: [],
        tasksSummary: { running: 0, queued: 0, waitingApproval: 0, succeeded: 0, failed: 0, total: 0 },
        recentTasks: [],
      };
    }

    const rawNodes = Array.isArray(res.json.nodes) ? res.json.nodes : [];
    const globalFrozenMap = buildGlobalFrozenMap(res.json, rawNodes);

    const nodes = rawNodes.map((n) => {
      const q = n?.quota && typeof n.quota === "object" ? n.quota : null;
      const activeAccountId = String(q?.active_account_id || "").trim();
      const nodeFrozenMeta = activeAccountId ? globalFrozenMap.get(activeAccountId) || null : null;
      const nodeFrozen = Boolean(
        q?.frozen === true || q?.health_status === "frozen" || q?.quota_tier === "frozen" || nodeFrozenMeta
      );
      return {
        nodeId: String(n?.node_id || ""),
        name: String(n?.name || n?.node_id || ""),
        os: String(n?.os || ""),
        online: Boolean(n?.online),
        draining: Boolean(n?.draining),
        activeCount: Array.isArray(n?.active_task_ids) ? n.active_task_ids.length : n?.active_task_id ? 1 : 0,
        maxConcurrency: Number(n?.max_concurrency) || 1,
        queuedCount: Number(n?.queued_count) || 0,
        lastSeenMs: Number(n?.last_seen_ms) || 0,
        activeAccountId,
        activeAccountAlias: String(q?.account_alias || ""),
        planTier: String(q?.plan_tier || ""),
        frozen: nodeFrozen,
        frozenReason: nodeFrozen ? String(nodeFrozenMeta?.reason || q?.frozen_reason || "").trim().slice(0, 120) : "",
        healthStatus: nodeFrozen ? "frozen" : String(q?.health_status || "unknown"),
        quotaTier: nodeFrozen ? "frozen" : String(q?.quota_tier || ""),
        minRemainingPct: nodeFrozen ? null : toNullableNumber(q?.min_remaining_pct),
        gemini5hPct: nodeFrozen ? null : toNullableNumber(q?.gemini_5h_pct),
        geminiWeeklyPct: nodeFrozen ? null : toNullableNumber(q?.gemini_weekly_pct),
      };
    });

    // Merge shared account pool across nodes (matching Hub's freshness and global frozen rules)
    const poolMap = new Map();
    for (const n of rawNodes) {
      const pool = Array.isArray(n?.quota?.account_pool) ? n.quota.account_pool : [];
      for (const acc of pool) {
        const id = String(acc?.id || acc?.alias || "").trim();
        if (!id) continue;
        const checkedMs = Number(acc?.last_checked_ms) || 0;
        const minPct = toNullableNumber(acc?.min_remaining_pct);
        const g5hPct = toNullableNumber(acc?.gemini_5h_pct);
        const gWeekPct = toNullableNumber(acc?.gemini_weekly_pct);
        const c5hPct = toNullableNumber(acc?.claude_5h_pct);
        const cWeekPct = toNullableNumber(acc?.claude_weekly_pct);
        const existing = poolMap.get(id);
        const hasMetric = g5hPct !== null || gWeekPct !== null || minPct !== null;
        const prevHasMetric = existing
          ? existing.gemini5hPct !== null || existing.geminiWeeklyPct !== null || existing.minRemainingPct !== null
          : false;
        const recFresh = hasMetric && !acc?.stale;
        const prevFresh = existing ? prevHasMetric && !existing.stale : false;
        const shouldReplace =
          !existing ||
          (recFresh && !prevFresh) ||
          (recFresh === prevFresh && hasMetric && (!prevHasMetric || checkedMs > existing.lastCheckedMs)) ||
          (recFresh === prevFresh && hasMetric === prevHasMetric && checkedMs > existing.lastCheckedMs);

        const incoming = {
          id,
          alias: String(acc?.alias || id),
          maskedHint: String(acc?.masked_hint || ""),
          planTier: String(acc?.plan_tier || ""),
          planTierSource: String(acc?.plan_tier_source || ""),
          active: Boolean(acc?.active),
          frozen: isRawAccountFrozen(acc),
          frozenReason: String(acc?.frozen_reason || "").trim().slice(0, 120),
          frozenAtMs: Number(acc?.frozen_at_ms) > 0 ? Math.floor(Number(acc.frozen_at_ms)) : 0,
          quotaTier: String(acc?.quota_tier || ""),
          minRemainingPct: minPct,
          gemini5hPct: g5hPct,
          geminiWeeklyPct: gWeekPct,
          claude5hPct: c5hPct,
          claudeWeeklyPct: cWeekPct,
          healthStatus: String(acc?.health_status || "unknown"),
          stale: Boolean(acc?.stale),
          quotaErrorBackoff: Boolean(acc?.quota_error_backoff),
          lastCheckedMs: checkedMs,
        };

        if (shouldReplace) {
          const merged = { ...incoming };
          if (existing) {
            merged.active = Boolean(existing.active || incoming.active);
            merged.frozen = Boolean(existing.frozen || incoming.frozen);
            if (!merged.frozenReason && existing.frozenReason) merged.frozenReason = existing.frozenReason;
            if (!merged.frozenAtMs && existing.frozenAtMs) merged.frozenAtMs = existing.frozenAtMs;
            if (!merged.maskedHint && existing.maskedHint) merged.maskedHint = existing.maskedHint;
            if (!merged.planTier || merged.planTier === "Unknown") {
              if (existing.planTier && existing.planTier !== "Unknown") {
                merged.planTier = existing.planTier;
                merged.planTierSource = existing.planTierSource || merged.planTierSource;
              }
            } else if (
              existing.planTierSource === "live_probe" &&
              merged.planTierSource !== "live_probe" &&
              existing.planTier &&
              existing.planTier !== "Unknown"
            ) {
              merged.planTier = existing.planTier;
              merged.planTierSource = "live_probe";
            }
          }
          poolMap.set(id, merged);
        } else if (existing) {
          if (incoming.active) existing.active = true;
          if (incoming.frozen) existing.frozen = true;
          if (!existing.frozenReason && incoming.frozenReason) existing.frozenReason = incoming.frozenReason;
          if (!existing.frozenAtMs && incoming.frozenAtMs) existing.frozenAtMs = incoming.frozenAtMs;
          if (!existing.maskedHint && incoming.maskedHint) existing.maskedHint = incoming.maskedHint;
          if (!existing.planTier || existing.planTier === "Unknown") {
            if (incoming.planTier && incoming.planTier !== "Unknown") {
              existing.planTier = incoming.planTier;
              existing.planTierSource = incoming.planTierSource || existing.planTierSource;
            }
          } else if (
            incoming.planTierSource === "live_probe" &&
            existing.planTierSource !== "live_probe" &&
            incoming.planTier &&
            incoming.planTier !== "Unknown"
          ) {
            existing.planTier = incoming.planTier;
            existing.planTierSource = "live_probe";
          }
        }
      }
    }

    const accountPool = Array.from(poolMap.values())
      .map((acc) => {
        const frozenMeta = globalFrozenMap.get(acc.id) || null;
        const isFrozen = Boolean(
          acc.frozen || acc.healthStatus === "frozen" || acc.quotaTier === "frozen" || frozenMeta
        );
        if (!isFrozen) return acc;
        return {
          ...acc,
          active: false,
          frozen: true,
          frozenReason: String(frozenMeta?.reason || acc.frozenReason || "").trim().slice(0, 120),
          frozenAtMs: Number(frozenMeta?.frozenAtMs || acc.frozenAtMs || 0),
          healthStatus: "frozen",
          quotaTier: "frozen",
          stale: false,
          quotaErrorBackoff: false,
          // Never expose historical cached quota as available quota for frozen accounts
          minRemainingPct: null,
          gemini5hPct: null,
          geminiWeeklyPct: null,
          claude5hPct: null,
          claudeWeeklyPct: null,
        };
      })
      .sort((a, b) => a.id.localeCompare(b.id));

    const rawTasks = Array.isArray(res.json.tasks) ? res.json.tasks : [];
    const tasksSummary = {
      running: 0,
      queued: 0,
      waitingApproval: 0,
      succeeded: 0,
      failed: 0,
      total: rawTasks.length,
    };
    for (const t of rawTasks) {
      const st = String(t?.status || "").toUpperCase();
      if (st === "RUNNING") tasksSummary.running += 1;
      else if (st === "QUEUED") tasksSummary.queued += 1;
      else if (st === "WAITING_APPROVAL") tasksSummary.waitingApproval += 1;
      else if (st === "SUCCEEDED") tasksSummary.succeeded += 1;
      else if (st === "FAILED" || st === "CANCELED") tasksSummary.failed += 1;
    }

    const recentTasks = rawTasks.slice(0, 8).map((t) => ({
      taskId: String(t?.task_id || ""),
      title: String(t?.title || "未命名任务"),
      status: String(t?.status || "UNKNOWN"),
      node: String(t?.assigned_node || t?.target_node || ""),
      updatedMs: Number(t?.updated_ms) || 0,
      url: `${hubBase}/?task=${encodeURIComponent(String(t?.task_id || ""))}`,
    }));

    return {
      status: "ok",
      message: "",
      hubUrl: hubBase,
      nodes,
      onlineNodesCount: nodes.filter((n) => n.online).length,
      accountPool,
      tasksSummary,
      recentTasks,
    };
  } catch (err) {
    return {
      status: "error",
      message: err?.name === "AbortError" ? "Hub 请求超时" : String(err?.message || "请求失败"),
      hubUrl: hubBase,
      nodes: [],
      onlineNodesCount: 0,
      accountPool: [],
      tasksSummary: { running: 0, queued: 0, waitingApproval: 0, succeeded: 0, failed: 0, total: 0 },
      recentTasks: [],
    };
  }
}

/**
 * 4. Redeem sub3 channel health (auxiliary live signal for LinLin card)
 */
export async function fetchRedeemHealth(env, { fetchImpl = fetch } = {}) {
  const redeemBase = String(env?.REDEEM_API_URL || "https://redeem.esmorang.dev").replace(/\/+$/, "");
  try {
    const res = await fetchJsonWithTimeout(
      `${redeemBase}/api/orders?realtimeStats=1&channel=sub3`,
      { headers: { Accept: "application/json" } },
      4500,
      fetchImpl
    );
    if (!res.ok || !res.json) {
      return { status: "error", passRate: null, blocks: [], redeemUrl: redeemBase };
    }
    const blocks = Array.isArray(res.json.blocks) ? res.json.blocks.slice(-24) : [];
    const passRate =
      res.json.passRate !== undefined && res.json.passRate !== null ? Number(res.json.passRate) : null;
    return {
      status: "ok",
      passRate: Number.isFinite(passRate) ? passRate : null,
      blocks,
      redeemUrl: redeemBase,
    };
  } catch {
    return { status: "error", passRate: null, blocks: [], redeemUrl: redeemBase };
  }
}
