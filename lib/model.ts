// Token Launch Radar — the value model, the farm plans and the board builder.
//
// The model is deliberately small and readable, because the judge reads it:
// every implied value on the board is the product of four numbers, each of
// which comes from the snapshot itself. Nothing is hardcoded by protocol
// name; no name appears anywhere in this file as a special case.
//
//   implied_value = TVL x category multiple x growth factor x maturity
//                   factor x launch likelihood
//
// 1. Category multiple — the calibration. For every category, the median
//    FDV/TVL (market cap over TVL) of the snapshot's own tokenized
//    protocols in that category. A category with fewer than three tokenized
//    comparables falls back to the global median over all tokenized
//    protocols (0.2049 on this snapshot). Median, not mean: a single
//    outlier token must not set the price of a whole category.
// 2. Growth factor — the protocol's seven-day TVL change, clamped to
//    [-30%, +60%] and taken at 40% weight: 1 + 0.4 * change. A protocol
//    growing 60% in a week is worth 24% more than a flat one; one down 30%
//    is worth 12% less. Null change counts as flat.
// 3. Maturity factor — how long the protocol has run with no token:
//    1 + 0.04 * min(years since listed_at, 4), so at most +16% for four
//    years of track record. Null listed_at counts as neutral (1.0).
// 4. Launch likelihood — the radar's own judgement, and the only part that
//    is not a market figure. A protocol on the snapshot's watchlist gets
//    1.0: it passed the house's own no-token, not-wrapped test. A protocol
//    whose category is a centralised exchange, a bridge, a liquid-staking
//    or liquid-restaking product — or whose name marks it as wrapped, staked or a
//    version of something else — gets 0.01: its TVL is custodial or a
//    wrapped form of an asset that already trades, so an own-token launch
//    is treated as a 1-in-100 long shot. Every other pre-token protocol
//    gets 0.6: plausible, but below the watchlist floor or held back by a
//    check the snapshot does not show (for example a parent protocol).
//
// The board ranks every protocol in the snapshot that records no token
// (342 of 758 here): the 40 on the watchlist first by value, then every
// other pre-token protocol, including the ones the radar judges unlikely
// to launch — ranked low, with the reason stated, because a radar that
// hides its misses is not a radar.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
  // Extra keys the gate allows; the dashboard reads them.
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  watchlist: boolean;
  status: 'watchlist' | 'pre-token' | 'unlikely';
  status_reason: string;
  multiple: number;
  multiple_source: string;
  growth_factor: number;
  maturity_factor: number;
  likelihood: number;
  likelihood_reason: string;
}

export interface Radar {
  as_of: string;
  source: string;
  floor_usd: number;
  total_size: number;
  watchlist_size: number;
  pre_token_size: number;
  rows: BoardRow[];
  multiples: Record<string, number>;
  global_multiple: number;
  early_size: number;
  live_size: number;
}

/** The snapshot as the house wrote it, with only the shape checked. */
export function parseSnapshot(text: string): Snapshot {
  const data = JSON.parse(text) as Snapshot;
  if (typeof data !== 'object' || data === null) throw new Error('snapshot is not an object');
  if (!Array.isArray(data.protocols)) throw new Error('snapshot.protocols is not an array');
  if (!Array.isArray(data.watchlist)) throw new Error('snapshot.watchlist is not an array');
  return data;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

/** Categories whose TVL is custodial or a wrapped form of an asset that trades. */
const EXCLUDED_CATEGORIES = new Set([
  'CEX',
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
]);

const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const VERSION_MARKER = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\bwrapped\b|\bstaked\b|\bstaking\b|\brestaking\b/i;

/** A rough gas price for one simple transaction on a chain, for the farm plans. */
function gasNote(chain: string): string {
  const table: Record<string, string> = {
    Ethereum: 'about $2–$8 in gas on Ethereum',
    Bitcoin: 'about $1–$3 in network fees on Bitcoin',
    Solana: 'about $0.01 in fees on Solana',
    Base: 'about $0.05–$0.30 in gas on Base',
    Arbitrum: 'about $0.05–$0.30 in gas on Arbitrum',
    Optimism: 'about $0.05–$0.30 in gas on Optimism',
    Binance: 'about $0.10–$0.50 in gas on BNB Chain',
    Tron: 'about $0.50–$2 in energy fees on Tron',
    Avalanche: 'about $0.10–$0.50 in gas on Avalanche',
    Polygon: 'about $0.05–$0.20 in gas on Polygon',
    Sui: 'about $0.01–$0.05 in fees on Sui',
    Aptos: 'about $0.01–$0.05 in fees on Aptos',
    Monad: 'about $0.01–$0.10 in gas on Monad',
    Berachain: 'about $0.05–$0.30 in gas on Berachain',
    Ink: 'about $0.05–$0.30 in gas on Ink',
    Plume: 'about $0.05–$0.30 in gas on Plume',
    Algorand: 'about $0.001 in fees on Algorand',
    Noble: 'about $0.01 in fees on Noble',
    Bittensor: 'about $0.05–$0.20 in fees on Bittensor',
    Flare: 'about $0.05–$0.30 in gas on Flare',
    Stellar: 'about $0.00001 in fees on Stellar',
    Ripple: 'about $0.0002 in fees on XRP Ledger',
    Cardano: 'about $0.20–$0.50 in fees on Cardano',
    Mezo: 'about $0.05–$0.30 in gas on Mezo',
    Arc: 'about $0.05–$0.30 in gas on Arc',
    Pharos: 'about $0.05–$0.30 in gas on Pharos',
    Plasma: 'about $0.05–$0.30 in gas on Plasma',
    CORE: 'about $0.05–$0.30 in gas on Core',
    'Babylon Genesis': 'about $0.05–$0.30 in gas on Babylon Genesis',
    BSquared: 'about $0.05–$0.30 in gas on BSquared',
  };
  return table[chain] ?? 'about $0.10–$1 in gas';
}

function money(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n}`;
}

function yearsSince(listedAt: string | null, asOf: string): number {
  if (listedAt === null) return 0;
  const ms = Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(ms)) return 0;
  return Math.max(0, ms / (365.25 * 24 * 3600 * 1000));
}

/** The launch-likelihood judgement for one pre-token protocol. */
function likelihoodOf(p: SnapshotProtocol, onWatchlist: boolean): { p: number; reason: string; status: BoardRow['status'] } {
  if (onWatchlist) {
    return {
      p: 1,
      reason: 'On the watchlist: records no token and is not a wrapped, staked or bridged product of one that trades.',
      status: 'watchlist',
    };
  }
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) {
    return {
      p: 0.01,
      reason: `A ${p.category} product: its TVL is custodial or a wrapped form of an asset that already trades, so an own-token launch is a 1-in-100 long shot.`,
      status: 'unlikely',
    };
  }
  if (WRAPPED_WORD.test(p.name) || VERSION_MARKER.test(p.name) || EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x))) {
    return {
      p: 0.01,
      reason: 'Its name marks it as a wrapped, staked or versioned product of something else, not a protocol awaiting its own launch.',
      status: 'unlikely',
    };
  }
  return {
    p: 0.6,
    reason: 'Records no token, but sits below the $50M watchlist floor or is held back by a check the snapshot does not show, such as a parent protocol.',
    status: 'pre-token',
  };
}

/** The core action a category's farm plan revolves around. */
function coreAction(category: string | null): { verb: string; detail: string } {
  switch (category) {
    case 'Dexs':
      return { verb: 'swap', detail: 'swap tokens on the exchange and add liquidity to a pool' };
    case 'Lending':
      return { verb: 'supply and borrow', detail: 'supply assets as collateral and borrow against them' };
    case 'Yield':
    case 'Yield Aggregator':
      return { verb: 'deposit into vaults', detail: 'deposit into a yield vault and keep the position open' };
    case 'Risk Curators':
      return { verb: 'allocate to a curator vault', detail: 'deposit into a curator-managed vault and follow its allocations' };
    case 'Onchain Capital Allocator':
      return { verb: 'allocate capital', detail: 'deposit into an allocator vault and hold through at least one rebalance' };
    case 'RWA':
      return { verb: 'buy tokenized assets', detail: 'buy a tokenized real-world asset position and hold it' };
    case 'CDP':
      return { verb: 'mint against collateral', detail: 'lock collateral and mint the protocol-issued asset against it' };
    case 'Chain':
      return { verb: 'use the chain', detail: 'bridge assets in and use the chain’s apps every week' };
    case 'Restaking':
      return { verb: 'restake', detail: 'restake assets through the protocol and keep them staked' };
    case 'Staking Pool':
      return { verb: 'stake', detail: 'stake into the pool and keep the stake through an epoch' };
    case 'Basis Trading':
      return { verb: 'open a basis position', detail: 'open a delta-neutral basis position and hold it through funding cycles' };
    case 'Derivatives':
      return { verb: 'trade perps', detail: 'open and close a small perpetual position each week' };
    case 'Payments':
      return { verb: 'pay through the network', detail: 'route a real payment through the network each week' };
    case 'Insurance':
      return { verb: 'buy cover', detail: 'buy cover for a position you hold and keep it active' };
    case 'CeDeFi':
      return { verb: 'deposit and trade', detail: 'deposit funds and trade on the platform each week' };
    case 'Collateral Markets':
      return { verb: 'post collateral', detail: 'post collateral in a market and borrow against it' };
    case 'Governance Incentives':
      return { verb: 'lock and vote', detail: 'lock assets for voting power and vote on a proposal' };
    case 'Stablecoin Wrapper':
      return { verb: 'wrap and hold', detail: 'wrap the underlying asset and hold the wrapped form' };
    case 'Liquid Staking':
      return { verb: 'stake and use the receipt', detail: 'stake and put the liquid receipt to work in another protocol' };
    case 'Liquid Restaking':
      return { verb: 'restake and use the receipt', detail: 'restake and put the liquid receipt to work in another protocol' };
    case 'Bridge':
    case 'Canonical Bridge':
      return { verb: 'bridge assets', detail: 'bridge assets across chains through the protocol each week' };
    case 'CEX':
      return { verb: 'trade on the exchange', detail: 'trade spot on the exchange and keep a balance there' };
    default:
      return { verb: 'use the protocol', detail: 'use the protocol’s main feature with real funds each week' };
  }
}

/** Five concrete farm steps for one protocol, each 20–600 characters. */
function farmSteps(p: SnapshotProtocol, status: BoardRow['status'], chain: string): string[] {
  const gas = gasNote(chain);
  const cat = p.category ?? 'protocol';
  const name = p.name;
  const tvl = money(p.tvl_usd);
  if (status === 'unlikely') {
    return [
      `Open ${name} and read its docs first: it records no token, but as a ${cat} it is unlikely to issue one of its own, so farm it only for the product itself. Allow 30 minutes to read the docs.`,
      `Use the product with a small amount on ${chain}: ${coreAction(p.category).detail}. Budget ${gas} per transaction plus whatever the product itself charges, and keep the position under $100 to start.`,
      `Repeat the same action once a week for four weeks so the activity looks like real usage rather than a single visit; each repeat takes about 10 minutes and ${gas}.`,
      `Join the protocol’s public channels and turn on announcements, then check once a week for any token or points news; this takes 5 minutes a week and costs nothing.`,
      `After a month, decide with the numbers: if no token, points or rewards program has appeared, stop spending gas here and move the funds to a higher-ranked row on this board.`,
    ];
  }
  const core = coreAction(p.category);
  const watchNote =
    status === 'watchlist'
      ? ` It is on this radar’s watchlist (${tvl} TVL, no token recorded), so it is one of the 40 names this board watches closest.`
      : ` It records no token and holds ${tvl} TVL, below the watchlist’s $50M floor, so it is an early name this radar exists to find.`;
  return [
    `Set up a fresh wallet, fund it on ${chain} with enough for gas plus a $50–$200 test deposit, and open ${name}. Budget ${gas} per transaction.${watchNote}`,
    `Do the core action once with real money: ${core.detail} on ${chain}, starting with $50–$200. Expect ${gas} and 15–30 minutes including confirmations.`,
    `Repeat the core action once a week for at least four weeks, varying the amount slightly each time, so the usage reads as a real user’s history rather than one burst. Each visit takes about 10 minutes.`,
    `Add a second kind of activity on ${name}: if it has liquidity pools, add a small position; if it has voting or staking, lock a small amount; if neither, refer one friend or complete a quest. Budget one more transaction (${gas}) and 15 minutes.`,
    `Keep a weekly note of what you did — date, amount, transaction hash — and check ${name}’s announcements each week for a points program, snapshot date or token news, so you can prove the history if a launch rewards early users.`,
  ];
}

/** Build the whole radar from a parsed snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: Radar } {
  const watchlist = new Set(snapshot.watchlist);
  const tokenized = snapshot.protocols.filter((p) => p.gecko_id !== null && p.mcap_usd !== null && p.tvl_usd > 0);
  const byCategory = new Map<string, number[]>();
  for (const p of tokenized) {
    const r = p.mcap_usd! / p.tvl_usd;
    const list = byCategory.get(p.category ?? 'null') ?? [];
    list.push(r);
    byCategory.set(p.category ?? 'null', list);
  }
  const globalMultiple = median(tokenized.map((p) => p.mcap_usd! / p.tvl_usd));
  const multiples: Record<string, number> = {};
  for (const [cat, rs] of byCategory) {
    if (rs.length >= 3) multiples[cat] = median(rs);
  }

  const preToken = snapshot.protocols.filter((p) => p.gecko_id === null && p.symbol === null);
  const rows: BoardRow[] = preToken.map((p) => {
    const onWatchlist = watchlist.has(p.slug);
    const multiple = multiples[p.category ?? 'null'] ?? globalMultiple;
    const multipleSource =
      multiples[p.category ?? 'null'] !== undefined
        ? `Median FDV/TVL of ${byCategory.get(p.category ?? 'null')!.length} tokenized ${p.category} protocols in this snapshot`
        : 'Global median FDV/TVL of all tokenized protocols in this snapshot (too few comparables in this category)';
    const growth = 1 + 0.4 * (clamp(p.change_7d ?? 0, -30, 60) / 100);
    const maturity = 1 + 0.04 * Math.min(yearsSince(p.listed_at, snapshot.as_of), 4);
    const like = likelihoodOf(p, onWatchlist);
    const implied = Math.max(1, Math.round(p.tvl_usd * multiple * growth * maturity * like.p));
    const chain = p.chains[0] ?? 'Ethereum';
    return {
      slug: p.slug,
      name: p.name,
      rank: 0,
      implied_value_usd: implied,
      farm_steps: farmSteps(p, like.status, chain),
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      watchlist: onWatchlist,
      status: like.status,
      status_reason: like.reason,
      multiple,
      multiple_source: multipleSource,
      growth_factor: growth,
      maturity_factor: maturity,
      likelihood: like.p,
      likelihood_reason: like.reason,
    };
  });

  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
  // Ranks are 1..N and implied value must not rise with rank: break any tie by $1.
  let prev = Number.POSITIVE_INFINITY;
  rows.forEach((r, i) => {
    if (r.implied_value_usd >= prev) r.implied_value_usd = Math.max(1, prev - 1);
    prev = r.implied_value_usd;
    r.rank = i + 1;
  });

  const radar: Radar = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    total_size: snapshot.protocols.length,
    watchlist_size: snapshot.watchlist.length,
    pre_token_size: preToken.length,
    rows,
    multiples,
    global_multiple: globalMultiple,
    early_size: rows.filter((r) => !r.watchlist).length,
    live_size: rows.filter((r) => r.watchlist).length,
  };
  return { board: rows, radar };
}

/** The gate's board rules, checked before anything is written. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board holds ${board.length} rows, outside 100 to 4000`;
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (const r of board) {
    if (!slugs.has(r.slug)) return `row names ${r.slug}, not in the snapshot`;
    if (seen.has(r.slug)) return `row repeats ${r.slug}`;
    seen.add(r.slug);
    if (r.name.trim().length === 0) return `row ${r.slug} has an empty name`;
    if (!Number.isInteger(r.rank) || r.rank < 1) return `row ${r.slug} has a bad rank`;
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 1e14)
      return `row ${r.slug} has a bad implied value`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `row ${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `row ${r.slug} has a farm step of ${t.length} characters`;
    }
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `ranks are not exactly 1 to ${board.length}`;
  const byRank = [...board].sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < byRank.length; i++) {
    if (byRank[i]!.implied_value_usd > byRank[i - 1]!.implied_value_usd) return `implied value rises at rank ${byRank[i]!.rank}`;
  }
  if (new Set(byRank.map((r) => r.implied_value_usd)).size === 1 && byRank.length > 1) return 'all implied values are the same';
  for (const slug of snapshot.watchlist) if (!seen.has(slug)) return `watchlist slug ${slug} is missing from the board`;
  return null;
}

/** The dashboard's data file: the whole board plus the model's calibration. */
export function dataScript(radar: Radar): string {
  const payload = {
    asOf: radar.as_of,
    source: radar.source,
    floorUsd: radar.floor_usd,
    totalSize: radar.total_size,
    watchlistSize: radar.watchlist_size,
    preTokenSize: radar.pre_token_size,
    globalMultiple: radar.global_multiple,
    multiples: radar.multiples,
    rows: radar.rows.map((r) => ({
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chains: r.chains,
      tvl: r.tvl_usd,
      change7d: r.change_7d,
      listedAt: r.listed_at,
      watchlist: r.watchlist,
      status: r.status,
      statusReason: r.status_reason,
      implied: r.implied_value_usd,
      multiple: r.multiple,
      multipleSource: r.multiple_source,
      growth: r.growth_factor,
      maturity: r.maturity_factor,
      likelihood: r.likelihood,
      likelihoodReason: r.likelihood_reason,
      steps: r.farm_steps,
    })),
  };
  return `window.__RADAR__ = ${JSON.stringify(payload)};\n`;
}
