import { parseClients, type ClientRow } from "./clients.ts";
import { parseDeadlines, type Deadline } from "./deadlines.ts";
import { parseKits, type Kit } from "./kits.ts";
import { parsePayroll, type PayrollRun } from "./payroll.ts";
import {
  latestDecisions, parseAccounts, parseAppInvoices, parseBalanceSheet, parseDecisions, parseMonthly, parsePnl,
  parseSummary, parseTransactions, statementYear, type Account, type ArItem, type BalanceSheet, type Decision, type MonthRow, type Pnl,
  type Summary, type Tx,
} from "./parse.ts";
import { pastYears, type Tabs } from "./sheets.ts";

export interface Model {
  today: string;
  summary: Summary;
  txs: Tx[];
  monthly: MonthRow[];
  invoices: ArItem[];
  latest: Map<string, Decision>;
  accounts: Account[];
  accountNames: Map<string, string>; // code -> name, so screens show names only
  clients: ClientRow[];
  deadlines: Deadline[];
  payroll: PayrollRun | null; // null: App Payroll not published yet
  kits: Kit[];
  pnl: Pnl;
  bs: BalanceSheet;
  statementsYear: string; // the year on the P&L and Balance Sheet tabs: the full publish can lag the turn of the year
  // Past years keyed by year (2025, 2024 from Wave's books, 2026 on from the ledger); a year with nothing published is left out.
  pnlHistory: Record<string, Pnl>;
  bsHistory: Record<string, BalanceSheet>;
}

// `sent` are decisions saved this session (memory only) so rows show "pending" before a refresh. Once a refresh brings the
// saved row back from the sheet, that row counts, because it carries Python's answer (applied, or rejected and why).
export function buildModel(tabs: Tabs, today: string, sent: Decision[] = []): Model {
  const accounts = parseAccounts(tabs["Accounts"]);
  const saved = parseDecisions(tabs["App Decisions"]);
  const savedKeys = new Set(saved.map((d) => `${d.entry}|${d.when}`));
  const pnl = parsePnl(tabs["P&L"]);
  const past = ["2025", "2024", ...pastYears(tabs["P&L"])].sort().reverse();
  return {
    accountNames: new Map(accounts.map((a) => [a.code, a.name])),
    today,
    summary: parseSummary(tabs["App Summary"]),
    txs: parseTransactions(tabs["App Transactions"]),
    monthly: parseMonthly(tabs["App Monthly"]),
    invoices: parseAppInvoices(tabs["App Invoices"], today),
    latest: latestDecisions([...saved, ...sent.filter((d) => !savedKeys.has(`${d.entry}|${d.when}`))]),
    accounts,
    pnl,
    statementsYear: statementYear(pnl.title),
    clients: parseClients(tabs["App Clients"]),
    deadlines: parseDeadlines(tabs["App Deadlines"], today),
    payroll: parsePayroll(tabs["App Payroll"]),
    kits: parseKits(tabs["App Kits"]),
    bs: parseBalanceSheet(tabs["Balance Sheet"]),
    pnlHistory: Object.fromEntries(past.map((y) => [y, parsePnl(tabs[`P&L ${y}`] ?? [])]).filter(([, p]) => (p as Pnl).sections.length > 0)),
    bsHistory: Object.fromEntries(past.map((y) => [y, parseBalanceSheet(tabs[`Balance Sheet ${y}`] ?? [])]).filter(([, b]) => (b as BalanceSheet).sections.length > 0)),
  };
}
