const test = require('node:test');
const assert = require('node:assert/strict');
const { matchAnnual, debtYear, project } = require('./model.js');

function plan(overrides = {}) {
  return {
    age: 60, horizon: 63, salary: 100000, contribution: 500, matchRate: 50, matchLimit: 4,
    spending: 20000, housing: 0, housingChanges: [], inflation: 0, otherIncome: 0, otherIncomeAge: 67,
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
  assert.equal(result.firstShortfallAge, 60);
  assert.equal(result.rows[0].shortfall, 5000);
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
  assert.equal(result.rows[3].needed, 100000 - 26400);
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
