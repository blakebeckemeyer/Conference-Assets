const test = require('node:test');
const assert = require('node:assert/strict');
const { matchAnnual, debtYear, federalIncomeTax, project } = require('./model.js');

function plan(overrides = {}) {
  return {
    age: 60, horizon: 63, salary: 100000, contribution: 500, matchRate: 50, matchLimit: 4,
    spending: 20000, housing: 0, housingChanges: [], inflation: 0, otherIncome: 0, otherIncomeAge: 67, taxStatus: 'none',
    destination: 'a', assets: [{ id: 'a', balance: 100000, rate: 0, investable: true }],
    debts: [], ...overrides
  };
}
const scenario = { retireAge: 61, partTimeIncome: 5000, partTimeEnd: 62 };

test('employer match is limited by both contribution and eligible salary', () => {
  assert.equal(matchAnnual(plan()), 2000);
  assert.equal(matchAnnual(plan({ contribution: 100 })), 600);
});

test('monthly debt amortization caps payoff and detects unpaid interest', () => {
  const paid = debtYear({ balance: 100, rate: 0, payment: 60 });
  assert.equal(paid.balance, 0);
  assert.equal(paid.paid, 100);
  const growing = debtYear({ balance: 1000, rate: 12, payment: 5 });
  assert.ok(growing.balance > 1000);
  assert.equal(growing.negativeAmortization, true);
});

test('unfunded retirement debt remains outstanding and keeps producing a gap', () => {
  const result = project(plan({
    age: 60, horizon: 63, contribution: 0, spending: 0, assets: [],
    debts: [{ balance: 2400, rate: 0, payment: 100 }]
  }), { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60 });
  assert.deepEqual(result.rows.map(row => row.debtPaid), [0, 0, 0]);
  assert.deepEqual(result.rows.map(row => row.debtEnd), [2400, 2400, 2400]);
  assert.deepEqual(result.rows.map(row => row.spendingGap), [1200, 1200, 1200]);
});

test('retirement cash pays living costs first and debts in order, accruing unpaid interest', () => {
  const result = project(plan({
    age: 60, horizon: 62, contribution: 0, spending: 500, otherIncome: 1000, otherIncomeAge: 60, assets: [],
    debts: [{ balance: 1200, rate: 0, payment: 100 }, { balance: 1000, rate: 12, payment: 100 }]
  }), { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60 });
  assert.equal(result.rows[0].debtPaid, 500);
  assert.ok(result.rows[0].debtEnd > 1700);
  assert.equal(result.rows[0].spendingGap, 1900);
  assert.equal(result.negativeAmortization, true);
  assert.equal(result.rows[1].debtPaid, 500);
});

test('pre-retirement debt remains externally funded, and percentage withdrawals fund debt', () => {
  const result = project(plan({
    age: 60, horizon: 62, contribution: 0, spending: 0,
    assets: [{ id: 'a', balance: 10000, rate: 0, investable: true }],
    debts: [{ balance: 2400, rate: 0, payment: 100 }]
  }), { retireAge: 61, partTimeIncome: 0, partTimeEnd: 61, strategy: 'rate', rate: 5 });
  assert.equal(result.rows[0].debtPaid, 1200);
  assert.equal(result.rows[1].debtPaid, 500);
  assert.equal(result.rows[1].debtEnd, 700);
  assert.equal(result.rows[1].spendingGap, 700);
});

test('projects contributions, temporary part-time income, and retirement withdrawals', () => {
  const result = project(plan(), scenario);
  assert.equal(result.rows[0].contribution, 8000);
  assert.equal(result.rows[0].end, 108000);
  assert.equal(result.rows[1].needed, 15000);
  assert.equal(result.rows[1].end, 93000);
  assert.equal(result.rows[2].needed, 20000);
  assert.equal(result.rows[2].end, 73000);
  assert.equal(result.firstShortfallAge, null);
});

test('inflation applies to spending and income, and debt payments end on payoff', () => {
  const result = project(plan({
    age: 60, horizon: 62, contribution: 0, inflation: 10, spending: 1000,
    otherIncome: 200, otherIncomeAge: 60,
    debts: [{ balance: 1200, rate: 0, payment: 100 }]
  }), { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60 });
  assert.equal(result.rows[0].needed, 2000);
  assert.equal(result.rows[0].debtEnd, 0);
  assert.ok(Math.abs(result.rows[1].needed - 880) < 0.001);
});

test('non-investable assets cannot cover withdrawals and first shortfall is retained', () => {
  const result = project(plan({
    age: 60, horizon: 63, contribution: 0, spending: 10000,
    assets: [{ id: 'a', balance: 5000, rate: 0, investable: true }, { id: 'home', balance: 500000, rate: 0, investable: false }]
  }), { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60 });
  assert.equal(result.firstSpendingGapAge, 60);
  assert.equal(result.rows[0].spendingGap, 5000);
  assert.equal(result.rows[2].end, 0);
});

test('growth occurs before withdrawals and does not mutate the inputs', () => {
  const input = plan({ age: 60, horizon: 61, spending: 10000, assets: [{ id: 'a', balance: 100000, rate: 10, investable: true }] });
  const result = project(input, { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60 });
  assert.ok(Math.abs(result.rows[0].end - 100000) < 0.001);
  assert.equal(input.assets[0].balance, 100000);
  assert.equal(result.firstRetirement.start, 100000);
});

test('rate strategy adjusts the initial withdrawal for inflation and reports spending gaps', () => {
  const result = project(plan({ age: 60, horizon: 62, contribution: 0, inflation: 10, spending: 6000 }), {
    retireAge: 60, partTimeIncome: 0, partTimeEnd: 60, strategy: 'rate', rate: 4
  });
  assert.equal(result.rows[0].needed, 4000);
  assert.equal(result.rows[0].spendingGap, 2000);
  assert.ok(Math.abs(result.rows[1].needed - 4400) < 0.001);
  assert.equal(result.firstSpendingGapAge, 60);
  assert.equal(result.firstShortfallAge, null);
});

test('housing changes take effect by age, persist, and use today’s dollars', () => {
  const input = plan({
    age: 60, horizon: 65, contribution: 0, spending: 0, housing: 12000, inflation: 10,
    housingChanges: [{ age: 63, amount: 4000 }, { age: 61, amount: 8000 }]
  });
  const result = project(input, { retireAge: 62, partTimeIncome: 0, partTimeEnd: 62 });
  assert.equal(result.rows[0].housing, 0);
  assert.ok(Math.abs(result.rows[2].housing - 8000 * 1.1 ** 2) < 0.001);
  assert.ok(Math.abs(result.rows[3].needed - 4000 * 1.1 ** 3) < 0.001);
  assert.ok(Math.abs(result.rows[4].housing - 4000 * 1.1 ** 4) < 0.001);
  assert.deepEqual(input.housingChanges.map(change => change.age), [63, 61]);
});

test('housing costs affect rate-strategy spending gaps without changing withdrawal targets', () => {
  const result = project(plan({
    age: 60, horizon: 62, contribution: 0, spending: 0, housing: 6000,
    housingChanges: [{ age: 61, amount: 2000 }]
  }), { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60, strategy: 'rate', rate: 4 });
  assert.equal(result.rows[0].needed, 4000);
  assert.equal(result.rows[0].spendingGap, 2000);
  assert.equal(result.rows[1].needed, 4000);
  assert.equal(result.rows[1].spendingGap, 0);
});

test('scheduled annual returns replace asset rates until the next change, even if unsorted', () => {
  const changes = [{ age: 63, rate: 0 }, { age: 61, rate: 5 }];
  const result = project(plan({
    age: 60, horizon: 65, contribution: 0, spending: 0,
    assets: [{ id: 'a', balance: 100000, rate: 10, investable: true }, { id: 'b', balance: 100000, rate: 0, investable: true }],
    returnChanges: changes
  }), { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60 });
  assert.equal(result.rows[0].investmentGrowth, 10000);
  assert.equal(result.rows[1].investmentGrowth, 10500);
  assert.equal(result.rows[2].investmentGrowth, 11025);
  assert.equal(result.rows[3].investmentGrowth, 0);
  assert.equal(result.rows[4].investmentGrowth, 0);
  assert.deepEqual(changes.map(change => change.age), [63, 61]);
});

test('scheduled negative returns can apply from before the plan and be changed each year', () => {
  const result = project(plan({
    age: 60, horizon: 63, contribution: 0, spending: 0,
    assets: [{ id: 'a', balance: 100000, rate: 10, investable: true }],
    returnChanges: [{ age: 59, rate: -20 }, { age: 61, rate: 10 }, { age: 62, rate: -100 }]
  }), { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60 });
  assert.equal(result.rows[0].end, 80000);
  assert.equal(result.rows[1].end, 88000);
  assert.equal(result.rows[2].end, 0);
});

test('both people contribute independently until their own retirement ages', () => {
  const result = project(plan({
    age: 60, horizon: 64, salary: 0, contribution: 100, matchRate: 0,
    partner: { age: 58, salary: 50000, contribution: 200, matchRate: 100, matchLimit: 4, destination: 'a', deathAge: null }
  }), { retireAge: 61, partnerRetireAge: 60, partTimeIncome: 0, partTimeEnd: 61 });
  assert.equal(result.rows[0].contribution, 1200 + 2400 + 2000);
  assert.equal(result.rows[1].contribution, 4400);
  assert.equal(result.rows[2].contribution, 0);
});

test('Social Security starts at each entered claiming age and survivor estimate replaces both benefits', () => {
  const input = plan({
    age: 64, horizon: 69, contribution: 0, spending: 100000, inflation: 0,
    deathAge: 67, partner: { age: 62, salary: 0, contribution: 0, matchRate: 0, matchLimit: 0, destination: '', deathAge: 66 }
  });
  const result = project(input, {
    retireAge: 64, partnerRetireAge: 62, partTimeIncome: 0, partTimeEnd: 64,
    primaryClaimAge: 65, primaryMonthly: 2000, partnerClaimAge: 64, partnerMonthly: 1000,
    primarySurvivorMonthly: 2500, partnerSurvivorMonthly: 2200
  });
  assert.deepEqual(result.rows.map(row => row.socialSecurity), [0, 24000, 36000, 26400, 0]);
  assert.equal(result.rows[3].spendingGap, 100000 - 26400);
  assert.equal(result.rows[4].needed, 0);
  assert.equal(result.rows[4].housing, 0);
});

test('primary survivor receives explicitly entered total immediately after partner death', () => {
  const result = project(plan({
    age: 64, horizon: 67, contribution: 0, spending: 10000,
    partner: { age: 62, deathAge: 63, salary: 0, contribution: 0, matchRate: 0, matchLimit: 0, destination: '' }
  }), {
    retireAge: 64, partnerRetireAge: 62, partTimeIncome: 0, partTimeEnd: 64,
    primaryClaimAge: 67, primaryMonthly: 1000, partnerClaimAge: 67, partnerMonthly: 1000,
    primarySurvivorMonthly: 500, partnerSurvivorMonthly: 800
  });
  assert.deepEqual(result.rows.map(row => row.socialSecurity), [0, 6000, 6000]);
});

test('primary death starts household retirement and ends their part-time income', () => {
  const result = project(plan({
    age: 60, horizon: 63, deathAge: 61, contribution: 100, spending: 10000,
    partner: { age: 60, deathAge: null, salary: 0, contribution: 0, matchRate: 0, matchLimit: 0, destination: '' }
  }), {
    retireAge: 62, partnerRetireAge: 62, partTimeIncome: 5000, partTimeEnd: 64,
    primaryClaimAge: 67, primaryMonthly: 0, partnerClaimAge: 67, partnerMonthly: 0,
    primarySurvivorMonthly: 0, partnerSurvivorMonthly: 100
  });
  assert.equal(result.rows[1].contribution, 0);
  assert.equal(result.rows[1].needed, 8800);
  assert.equal(result.rows[2].needed, 8800);
});

test('claiming ages use separately entered SSA estimates and inflation', () => {
  const input = plan({ age: 64, horizon: 68, contribution: 0, spending: 50000, inflation: 10 });
  const common = { retireAge: 64, partTimeIncome: 0, partTimeEnd: 64 };
  const early = project(input, { ...common, primaryClaimAge: 65, primaryMonthly: 2000 });
  const later = project(input, { ...common, primaryClaimAge: 67, primaryMonthly: 2500 });
  assert.ok(Math.abs(early.rows[1].socialSecurity - 26400) < 0.001);
  assert.equal(later.rows[1].socialSecurity, 0);
  assert.ok(Math.abs(later.rows[3].socialSecurity - 30000 * 1.1 ** 3) < 0.001);
  assert.ok(early.rows[1].needed < later.rows[1].needed);
});

test('federal brackets use filing status, standard deduction, and inflation', () => {
  assert.equal(federalIncomeTax('single', 16100, 0, 1), 0);
  assert.equal(federalIncomeTax('single', 28500, 0, 1), 1240);
  assert.ok(Math.abs(federalIncomeTax('single', 28501, 0, 1) - 1240.12) < 0.001);
  assert.equal(federalIncomeTax('joint', 57000, 0, 1), 2480);
  assert.equal(federalIncomeTax('single', 57000, 0, 2), 2480);
});

test('Social Security taxable benefits depend on other income and fixed thresholds', () => {
  assert.equal(federalIncomeTax('single', 0, 30000, 1), 0);
  assert.ok(Math.abs(federalIncomeTax('single', 30000, 30000, 1) - 3082) < 0.001);
  assert.ok(federalIncomeTax('joint', 30000, 30000, 1) < 3082);
});

test('traditional withdrawals can make Social Security taxable in the expense strategy', () => {
  const base = plan({ age: 67, horizon: 68, contribution: 0, spending: 70000, taxStatus: 'single',
    assets: [{ id: 'a', type: 'Traditional IRA', balance: 100000, rate: 0, investable: true }] });
  const retirement = { retireAge: 67, partTimeIncome: 0, partTimeEnd: 67, strategy: 'expenses', primaryClaimAge: 67, primaryMonthly: 2500 };
  const row = project(base, retirement).rows[0];
  assert.equal(row.socialSecurity, 30000);
  assert.ok(row.federalTax > federalIncomeTax('single', row.traditionalWithdrawal, 0, 1));
  assert.ok(Math.abs(row.grossWithdrawal + row.socialSecurity - row.federalTax - 70000) < 0.001);
  const roth = project({ ...base, assets: [{ ...base.assets[0], type: 'Roth IRA' }] }, retirement).rows[0];
  assert.equal(roth.federalTax, 0);
  assert.equal(roth.grossWithdrawal, 40000);
});

test('expense strategy grosses up traditional withdrawals but assumes Roth withdrawals qualified', () => {
  const base = plan({ age: 60, horizon: 61, contribution: 0, spending: 50000, taxStatus: 'single',
    assets: [{ id: 'a', type: 'Traditional IRA', balance: 100000, rate: 0, investable: true }] });
  const retirement = { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60, strategy: 'expenses' };
  const traditional = project(base, retirement).rows[0];
  assert.ok(Math.abs(traditional.grossWithdrawal - 54340.9090909) < 0.001);
  assert.ok(Math.abs(traditional.grossWithdrawal - traditional.federalTax - 50000) < 0.001);
  assert.ok(traditional.spendingGap < 0.001);
  const roth = project({ ...base, assets: [{ ...base.assets[0], type: 'Roth IRA' }] }, retirement).rows[0];
  assert.equal(roth.grossWithdrawal, 50000);
  assert.equal(roth.federalTax, 0);
});

test('gross-up follows account order and reports a funding gap when assets run out', () => {
  const base = plan({ age: 60, horizon: 61, contribution: 0, spending: 50000, taxStatus: 'single',
    assets: [
      { id: 'a', type: 'Traditional 401(k)', balance: 20000, rate: 0, investable: true },
      { id: 'b', type: 'Roth 401(k)', balance: 100000, rate: 0, investable: true }
    ] });
  const retirement = { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60, strategy: 'expenses' };
  const row = project(base, retirement).rows[0];
  assert.equal(row.traditionalWithdrawal, 20000);
  assert.equal(row.federalTax, 390);
  assert.equal(row.grossWithdrawal, 50390);
  assert.equal(row.spendingGap, 0);
  const depleted = project({ ...base, assets: [base.assets[0]] }, retirement).rows[0];
  assert.equal(depleted.grossWithdrawal, 20000);
  assert.equal(depleted.spendingGap, 30390);
  const reverse = project({ ...base, assets: [base.assets[1], base.assets[0]] }, retirement).rows[0];
  assert.equal(reverse.grossWithdrawal, 50000);
  assert.equal(reverse.federalTax, 0);
});

test('percentage withdrawals are gross and estimated tax creates a funding gap', () => {
  const row = project(plan({ age: 60, horizon: 61, contribution: 0, spending: 40000, taxStatus: 'single',
    assets: [{ id: 'a', type: 'Traditional IRA', balance: 1000000, rate: 0, investable: true }] }),
  { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60, strategy: 'rate', rate: 4 }).rows[0];
  assert.equal(row.grossWithdrawal, 40000);
  assert.equal(row.federalTax, 2620);
  assert.equal(row.spendingGap, 2620);
});

test('taxes on other retirement income remain in the funding gap without assets', () => {
  const row = project(plan({ age: 60, horizon: 61, contribution: 0, spending: 100000, taxStatus: 'single',
    otherIncome: 100000, otherIncomeAge: 60, assets: [] }),
  { retireAge: 60, partTimeIncome: 0, partTimeEnd: 60, strategy: 'expenses' }).rows[0];
  assert.equal(row.grossWithdrawal, 0);
  assert.equal(row.federalTax, 13170);
  assert.equal(row.spendingGap, 13170);
});
