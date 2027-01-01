const test = require('node:test');
const assert = require('node:assert/strict');
const { project } = require('./model.js');
const { build } = require('./insights.js');

function setup(overrides = {}, scenarioOverrides = {}) {
  const plan = {
    age: 60, horizon: 70, salary: 100000, contribution: 100, matchRate: 50, matchLimit: 4,
    spending: 20000, housing: 10000, housingChanges: [], inflation: 0, withdrawalRate: 4,
    otherIncome: 0, otherIncomeAge: 67, destination: 'a', taxStatus: 'none',
    assets: [{ id: 'a', name: 'Retirement', type: 'Traditional IRA', balance: 100000, rate: 5, investable: true }],
    debts: [], ...overrides
  };
  const scenario = { id: 's', name: 'Base', retireAge: 62, partTimeIncome: 0, partTimeEnd: 62, strategy: 'expenses', rate: 4, ...scenarioOverrides };
  const selected = { scenario, result: project(plan, scenario) };
  return { plan, scenario, selected, insights: build(plan, selected, [selected]) };
}
const item = (insights, key) => insights.find(insight => insight.key === key);
const money = value => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

test('match insight calculates the remaining employee contribution and match', () => {
  const { insights } = setup();
  assert.match(item(insights, 'match').body, /\$233\.33 per month/);
  assert.match(item(insights, 'match').body, /\$1,400/);
  assert.match(item(insights, 'match').body, /legal and plan limits/);
  const retired = setup({}, { retireAge: 60 });
  assert.equal(item(retired.insights, 'match'), undefined);
  const fullyMatched = setup({ contribution: 400 });
  assert.match(item(fullyMatched.insights, 'match').title, /limit is met/);
});

test('stress and part-time insights report the actual alternative projection', () => {
  const { plan, scenario, insights } = setup();
  const stress = project({ ...plan, assets: plan.assets.map(asset => ({ ...asset, rate: asset.rate - 2 })) }, scenario);
  const partTime = project(plan, { ...scenario, partTimeIncome: 12000, partTimeEnd: 67 });
  assert.ok(item(insights, 'returns').body.includes(money(stress.rows.at(-1).end)));
  assert.ok(item(insights, 'part-time').body.includes(money(partTime.rows.at(-1).end)));
  assert.match(item(insights, 'part-time').body, /before taxes/);
  const lowerSpending = project({ ...plan, spending: plan.spending - 6000 }, scenario);
  assert.ok(item(insights, 'spending').body.includes(money(lowerSpending.rows.at(-1).end)));
});

test('return stress test lowers scheduled rates as well as asset rates', () => {
  const { plan, scenario, insights } = setup({ returnChanges: [{ id: 'r', age: 61, rate: 3 }] });
  const stress = project({
    ...plan,
    assets: plan.assets.map(asset => ({ ...asset, rate: asset.rate - 2 })),
    returnChanges: [{ id: 'r', age: 61, rate: 1 }]
  }, scenario);
  assert.ok(item(insights, 'returns').body.includes(money(stress.rows.at(-1).end)));
  assert.match(item(insights, 'returns').body, /each scheduled rate/);
});

test('rate-based spending gaps are not presented as depleted investments', () => {
  const { insights } = setup({ spending: 30000 }, { retireAge: 60, strategy: 'rate', rate: 1 });
  assert.match(item(insights, 'gap').body, /even when investments remain/);
  assert.match(item(insights, 'part-time').body, /excess income is not saved/);
});

test('housing comparison removes only the chosen change and reports the resulting projection', () => {
  const changes = [{ id: 'x', age: 63, amount: 8000 }, { id: 'y', age: 65, amount: 3000 }];
  const { plan, scenario, insights } = setup({ housingChanges: changes });
  const withoutLatest = project({ ...plan, housingChanges: [changes[0]] }, scenario);
  assert.match(item(insights, 'housing').body, /age 65/);
  assert.ok(item(insights, 'housing').body.includes(money(withoutLatest.rows.at(-1).end)));
  assert.match(item(insights, 'housing').body, /Home sale proceeds/);
});

test('debt and tax insights use modeled account treatment', () => {
  const { insights } = setup({ debts: [{ name: 'Loan', balance: 1000, rate: 12, payment: 5 }] });
  assert.match(item(insights, 'debt').body, /\$10\.00/);
  assert.match(item(insights, 'debt').body, /\$5\.00/);
  assert.match(item(insights, 'tax').body, /traditional accounts/);
  assert.match(item(insights, 'tax').body, /estimated federal tax/);
  assert.match(item(insights, 'tax').body, /no conversion or RMD is calculated/);
  const noRetirementAccounts = setup({ assets: [{ id: 'a', type: 'Cash', balance: 1000, rate: 0, investable: true }] });
  assert.equal(item(noRetirementAccounts.insights, 'tax'), undefined);
});

test('income bridge reflects the selected scenario without assuming tax treatment', () => {
  const { insights } = setup({ otherIncome: 24000, otherIncomeAge: 67 });
  assert.match(item(insights, 'bridge').body, /5 years/);
  assert.match(item(insights, 'tax').body, /does not establish a lower tax bracket/);
  const started = setup({ otherIncome: 24000, otherIncomeAge: 62 });
  assert.equal(item(started.insights, 'bridge'), undefined);
});
