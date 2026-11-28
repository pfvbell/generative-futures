/**
 * Fiscal sovereignty model for /fiscal-sovereignty.
 *
 * A deliberately simple, fully visible accounting model: what happens to labour
 * tax receipts and the balance of payments when a share of a country's cognitive
 * work is replaced by AI bought from abroad, and how much each candidate tax
 * claws back. Everything is in per cent of GDP.
 *
 * This module holds no data. Inputs, with their sources, live in
 * src/data/fiscal-sovereignty/countries.json (UK national accounts figures are
 * overlaid from src/data/national-accounts/series.json by the page). The page
 * frontmatter runs the model for the first render and passes the same inputs to
 * the page script, which re-runs it when a control changes.
 */

export type CountryKey = 'uk' | 'in' | 'br';

export interface Country {
  key: CountryKey;
  name: string;
  /** Nominal GDP in the unit `money()` prints: £bn, ₹ lakh crore or R$bn. */
  gdp: number;
  /** Compensation of employees, % of GDP. */
  wageShare: number;
  /** Share of the employee wage bill earned in cognitive occupations (ISCO-08 groups 1 to 4), %. */
  cognitiveShare: number;
  /** Taxes on wages (income tax and social contributions) as a share of compensation, %. */
  labourTax: number;
  /** Headline corporate tax rate, %. */
  corpTax: number;
  /** Exports of ICT and other business services, % of GDP. */
  exposedExports: number;
  /** Current account balance today, % of GDP. */
  currentAccount: number;
  /** VAT or GST that applies to imported digital services, %. */
  vatRate: number;
  /** The tax tools under today's rules, roughly. */
  today: Tools;
  /** Note on today's rules for imported digital services. */
  rules: string;
}

export interface Tools {
  /** Levy on domestic AI use, % of AI spend. */
  levy: number;
  /** Digital services tax extended to AI services, % of foreign provider revenue. */
  dst: number;
  /** Withholding tax on payments to foreign AI providers, %. */
  wht: number;
  /** Whether VAT/GST applies to imported AI services. */
  vat: boolean;
}

export interface Scenario {
  /** Share of the cognitive wage bill automated, %. */
  automated: number;
  /** Share of that AI bought from foreign providers, %. */
  foreign: number;
  /** AI spend as a share of the wages it replaces, %. */
  cost: number;
  /** Share of displaced earnings re-earned in other domestic work, %. */
  reemployed: number;
  tools: Tools;
}

/** Modelling assumptions shared by all three countries. */
export interface Globals {
  /** Share of firms' savings kept as profit taxed at home (the rest is competed away in prices or booked abroad), %. */
  profitKept: number;
  /** Labour's share of the value of exposed services exports, %. */
  exportLabour: number;
  /** Share of AI spend on which VAT sticks: consumers and VAT-exempt sectors that cannot reclaim it, %. */
  vatSticks: number;
  /** Taxable margin of domestic AI providers, % of revenue. */
  domesticMargin: number;
}

export const DEFAULT_SCENARIO: Omit<Scenario, 'tools'> = {
  automated: 15,
  foreign: 85,
  cost: 20,
  reemployed: 50,
};

export interface Line {
  key: string;
  label: string;
  value: number; // % of GDP, signed: negative is revenue lost
  how: string; // the arithmetic, for the tooltip
  total?: boolean;
}

export interface Result {
  displaced: number;
  aiSpend: number;
  aiImports: number;
  exportLoss: number;
  labourLost: number;
  lines: Line[];
  before: number;
  recovered: number;
  after: number;
  bopHit: number;
  caAfter: number;
}

const p = (v: number) => v / 100;
const f1 = (v: number) => `${(Math.round(v * 100) / 100).toLocaleString('en-GB')}%`;

export function run(c: Country, s: Scenario, g: Globals): Result {
  const wageBill = c.wageShare * p(c.cognitiveShare);
  const displaced = wageBill * p(s.automated);
  const notReearned = p(100 - s.reemployed);

  const labourLost = displaced * notReearned * p(c.labourTax);
  const exportLoss = c.exposedExports * p(s.automated);
  const exportTaxLost = exportLoss * p(g.exportLabour) * notReearned * p(c.labourTax);

  const aiSpend = displaced * p(s.cost);
  const aiImports = aiSpend * p(s.foreign);
  const aiDomestic = aiSpend - aiImports;

  const corpGain = (displaced - aiSpend) * p(g.profitKept) * p(c.corpTax);
  const domesticAiTax = aiDomestic * p(g.domesticMargin) * p(c.corpTax);

  const before = -labourLost - exportTaxLost + corpGain + domesticAiTax;

  const levy = aiSpend * p(s.tools.levy);
  const dst = aiImports * p(s.tools.dst);
  const wht = aiImports * p(s.tools.wht);
  const vat = s.tools.vat ? aiSpend * p(g.vatSticks) * p(c.vatRate) : 0;
  const recovered = levy + dst + wht + vat;
  const after = before + recovered;

  const bopHit = aiImports + exportLoss;

  const lines: Line[] = [
    {
      key: 'labour',
      label: 'Income tax and contributions, domestic work',
      value: -labourLost,
      how: `${f1(displaced)} of GDP in wages automated × ${100 - s.reemployed}% not re-earned × ${c.labourTax}% tax`,
    },
    {
      key: 'export',
      label: 'Income tax and contributions, export work',
      value: -exportTaxLost,
      how: `${f1(exportLoss)} of GDP in exports lost × ${g.exportLabour}% labour × ${100 - s.reemployed}% not re-earned × ${c.labourTax}% tax`,
    },
    {
      key: 'corp',
      label: 'Corporation tax on savings kept as profit',
      value: corpGain,
      how: `(${f1(displaced)} wages − ${f1(aiSpend)} AI spend) × ${g.profitKept}% kept at home × ${c.corpTax}% rate`,
    },
    {
      key: 'domestic',
      label: 'Tax on domestic AI providers',
      value: domesticAiTax,
      how: `${f1(aiDomestic)} of GDP domestic AI revenue × ${g.domesticMargin}% margin × ${c.corpTax}% rate`,
    },
    { key: 'before', label: 'Net change before new taxes', value: before, how: 'Sum of the four lines above', total: true },
    {
      key: 'levy',
      label: 'Levy on AI use',
      value: levy,
      how: `${f1(aiSpend)} of GDP AI spend × ${s.tools.levy}% levy`,
    },
    {
      key: 'dst',
      label: 'Digital services tax on AI',
      value: dst,
      how: `${f1(aiImports)} of GDP foreign AI revenue × ${s.tools.dst}% rate`,
    },
    {
      key: 'wht',
      label: 'Withholding on payments abroad',
      value: wht,
      how: `${f1(aiImports)} of GDP paid abroad × ${s.tools.wht}% withheld`,
    },
    {
      key: 'vat',
      label: 'VAT on API calls that sticks',
      value: vat,
      how: s.tools.vat
        ? `${f1(aiSpend)} of GDP AI spend × ${g.vatSticks}% not reclaimed × ${c.vatRate}% rate`
        : 'Switched off',
    },
    { key: 'after', label: 'Net change after new taxes', value: after, how: 'Net change before, plus the four taxes', total: true },
  ];

  return {
    displaced,
    aiSpend,
    aiImports,
    exportLoss,
    labourLost,
    lines,
    before,
    recovered,
    after,
    bopHit,
    caAfter: c.currentAccount - bopHit,
  };
}

/** A % of GDP figure as local currency a year. */
export function money(c: Pick<Country, 'key' | 'gdp'>, pctGdp: number) {
  const v = Math.abs(p(pctGdp) * c.gdp);
  const sign = pctGdp < 0 ? '−' : '';
  if (c.key === 'in') return `${sign}₹${v.toFixed(v < 10 ? 2 : 1)} lakh crore`;
  const n = v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en-GB');
  return c.key === 'uk' ? `${sign}£${n}bn` : `${sign}R$${n}bn`;
}

/** A signed percentage with a true minus sign. */
export function pctGdp(v: number, signed = true, decimals = 2) {
  const k = 10 ** decimals;
  const r = Math.round(v * k) / k;
  const s = Math.abs(r).toFixed(decimals);
  const sign = r < 0 ? '−' : signed && r > 0 ? '+' : '';
  return `${sign}${s}%`;
}

/** A symmetric "nice" bound for the diverging ledger. */
export function niceBound(v: number) {
  const steps = [0.25, 0.5, 1, 1.5, 2, 3, 4, 5, 8, 10];
  return steps.find((s) => s >= v) ?? Math.ceil(v);
}
