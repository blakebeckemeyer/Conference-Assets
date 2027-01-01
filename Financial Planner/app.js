(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const formatMoney = value => money.format(value);
  const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const numberFields = ['age', 'horizon', 'salary', 'contribution', 'matchRate', 'matchLimit', 'spending', 'housing', 'inflation', 'withdrawalRate', 'otherIncome', 'otherIncomeAge'];
  const partnerNumberFields = ['age', 'deathAge', 'salary', 'contribution', 'matchRate', 'matchLimit'];
  let nextId = 1;
  const id = () => String(nextId++);
  let plan;
  let savedPartner = null;

  function newScenario(name, retireAge, partTimeIncome, partTimeEnd) {
    return { id: id(), name, retireAge, partTimeIncome, partTimeEnd, strategy: 'expenses', rate: 4,
      partnerRetireAge: 65, primaryClaimAge: 67, primaryMonthly: 0, partnerClaimAge: 67,
      partnerMonthly: 0, primarySurvivorMonthly: 0, partnerSurvivorMonthly: 0 };
  }

  function example() {
    const investment = id();
    return {
      age: 40, horizon: 95, salary: 95000, contribution: 800, matchRate: 100, matchLimit: 4,
      spending: 48000, housing: 17000, housingChanges: [], returnChanges: [], deathAge: null, partner: null, inflation: 2.5, withdrawalRate: 4, otherIncome: 24000, otherIncomeAge: 67, taxStatus: 'single',
      destination: investment,
      assets: [
        { id: investment, name: '401(k)', type: 'Traditional 401(k)', balance: 180000, rate: 6, investable: true },
        { id: id(), name: 'Roth IRA', type: 'Roth IRA', balance: 60000, rate: 6, investable: true },
        { id: id(), name: 'Home', type: 'Real estate', balance: 350000, rate: 2, investable: false }
      ],
      debts: [{ id: id(), name: 'Mortgage', balance: 220000, rate: 5, payment: 1500 }],
      scenarios: [
        newScenario('Retire at 65', 65, 0, 65),
        newScenario('Retire at 67', 67, 0, 67),
        newScenario('A gradual transition', 65, 20000, 70)
      ]
    };
  }

  function inputValue(value) {
    return Number.isFinite(value) ? value : '';
  }

  function field(collection, item, key, label, options = {}) {
    const value = options.numeric ? inputValue(item[key]) : escapeHtml(item[key]);
    const limits = options.numeric ? `type="number" step="${options.step || '1'}" ${options.min !== undefined ? `min="${options.min}"` : ''} ${options.max !== undefined ? `max="${options.max}"` : ''}` : 'type="text"';
    return `<label>${label}<input ${limits} data-collection="${collection}" data-id="${item.id}" data-key="${key}" value="${value}"></label>`;
  }

  function removeLabel(collection, item, index) {
    const kinds = { assets: 'asset', debts: 'debt', housingChanges: 'housing change', returnChanges: 'return change', scenarios: 'scenario' };
    const detail = item.name ? `: ${item.name}` : '';
    return `Remove ${kinds[collection]} ${index + 1}${detail}`;
  }

  function renderEntries() {
    $('assets').innerHTML = plan.assets.length ? plan.assets.map((asset, index) => `
      <div class="entry">
        <div class="entry-top"><input aria-label="Asset name" data-collection="assets" data-id="${asset.id}" data-key="name" value="${escapeHtml(asset.name)}"><button class="remove" aria-label="${escapeHtml(removeLabel('assets', asset, index))}" data-remove="assets" data-id="${asset.id}" type="button">Remove</button></div>
        <div class="fields four">
          <label>Type<select data-collection="assets" data-id="${asset.id}" data-key="type">${['Traditional IRA', 'Roth IRA', 'Traditional 401(k)', 'Roth 401(k)', 'Brokerage', 'Cash', 'Real estate', 'Other'].map(type => `<option${asset.type === type ? ' selected' : ''}>${type}</option>`).join('')}</select></label>
          ${field('assets', asset, 'balance', 'Current value ($)', { numeric: true, min: 0 })}
          ${field('assets', asset, 'rate', 'Annual growth (%)', { numeric: true, min: -99, max: 100, step: 0.1 })}
          <label>Use for spending<select data-collection="assets" data-id="${asset.id}" data-key="investable"><option value="true"${asset.investable ? ' selected' : ''}>Investable</option><option value="false"${!asset.investable ? ' selected' : ''}>Not investable</option></select></label>
        </div>
      </div>`).join('') : '<p class="empty">No assets yet. Add one to get started.</p>';
    $('debts').innerHTML = plan.debts.length ? plan.debts.map((debt, index) => `
      <div class="entry">
        <div class="entry-top"><input aria-label="Debt name" data-collection="debts" data-id="${debt.id}" data-key="name" value="${escapeHtml(debt.name)}"><button class="remove" aria-label="${escapeHtml(removeLabel('debts', debt, index))}" data-remove="debts" data-id="${debt.id}" type="button">Remove</button></div>
        <div class="fields">
          ${field('debts', debt, 'balance', 'Balance ($)', { numeric: true, min: 0 })}
          ${field('debts', debt, 'rate', 'Interest rate (%)', { numeric: true, min: 0, max: 100, step: 0.1 })}
          ${field('debts', debt, 'payment', 'Monthly payment ($)', { numeric: true, min: 0 })}
        </div>
      </div>`).join('') : '<p class="empty">No debts added.</p>';
    $('housing-changes').innerHTML = plan.housingChanges.length ? plan.housingChanges.map((change, index) => `
      <div class="entry">
        <div class="entry-top"><strong>Housing change</strong><button class="remove" aria-label="${removeLabel('housingChanges', change, index)}" data-remove="housingChanges" data-id="${change.id}" type="button">Remove</button></div>
        <div class="fields two">
          ${field('housingChanges', change, 'age', 'Starting at age', { numeric: true, min: 18, max: 119 })}
          ${field('housingChanges', change, 'amount', 'Annual housing cost ($)', { numeric: true, min: 0 })}
        </div>
      </div>`).join('') : '<p class="empty">No changes scheduled. The starting amount applies throughout retirement.</p>';
    $('add-housing-change').disabled = plan.housingChanges.length >= 102;
    $('return-changes').innerHTML = plan.returnChanges.length ? plan.returnChanges.map((change, index) => `
      <div class="entry"><div class="entry-top"><strong>Annual return</strong><button class="remove" aria-label="${removeLabel('returnChanges', change, index)}" data-remove="returnChanges" data-id="${change.id}" type="button">Remove</button></div><div class="fields two">
        ${field('returnChanges', change, 'age', 'Starting at first person’s age', { numeric: true, min: 18, max: 119 })}
        ${field('returnChanges', change, 'rate', 'Annual return (%)', { numeric: true, min: -100, max: 100, step: 0.1 })}
      </div></div>`).join('') : '<p class="empty">No return changes; each asset uses its own annual growth rate.</p>';
    $('add-return-change').disabled = plan.returnChanges.length >= 102;
    $('scenario-cards').innerHTML = plan.scenarios.map((scenario, index) => `
      <div class="scenario-card">
        <div class="entry-top"><input aria-label="Scenario ${index + 1} name" data-collection="scenarios" data-id="${scenario.id}" data-key="name" value="${escapeHtml(scenario.name)}">${plan.scenarios.length > 1 ? `<button class="remove" aria-label="${escapeHtml(removeLabel('scenarios', scenario, index))}" data-remove="scenarios" data-id="${scenario.id}" type="button">Remove</button>` : ''}</div>
        <div class="fields">
          ${field('scenarios', scenario, 'retireAge', 'First person retires at age', { numeric: true, min: 18, max: 119 })}
          ${field('scenarios', scenario, 'partTimeIncome', 'Part-time income / year before tax ($)', { numeric: true, min: 0 })}
          ${field('scenarios', scenario, 'partTimeEnd', 'Part-time ends at age', { numeric: true, min: 18, max: 120 })}
          <label>Withdrawal strategy<select data-collection="scenarios" data-id="${scenario.id}" data-key="strategy"><option value="expenses"${scenario.strategy === 'expenses' ? ' selected' : ''}>Cover expenses</option><option value="rate"${scenario.strategy === 'rate' ? ' selected' : ''}>Initial portfolio %</option></select></label>
          ${field('scenarios', scenario, 'rate', 'Initial withdrawal rate (%)', { numeric: true, min: 0, max: 100, step: 0.1 })}
          ${plan.partner ? field('scenarios', scenario, 'partnerRetireAge', 'Second person retires at age', { numeric: true, min: 18, max: 120 }) : ''}
        </div>
        <h4>Social Security estimates</h4>
        <p class="hint">Enter the monthly amount estimated by SSA for each selected claiming age, in today's dollars. Changing an age does not recalculate its amount; enter different SSA estimates to compare claiming at 65 and 67. Benefits before the first person's retirement or death are not modeled. Exclude them from other retirement income.</p>
        <div class="fields">
          ${field('scenarios', scenario, 'primaryClaimAge', 'First person claims at age', { numeric: true, min: 62, max: 70 })}
          ${field('scenarios', scenario, 'primaryMonthly', 'First person monthly estimate ($)', { numeric: true, min: 0 })}
          ${plan.partner ? `
          ${field('scenarios', scenario, 'partnerClaimAge', 'Second person claims at age', { numeric: true, min: 62, max: 70 })}
          ${field('scenarios', scenario, 'partnerMonthly', 'Second person monthly estimate ($)', { numeric: true, min: 0 })}
          ${field('scenarios', scenario, 'primarySurvivorMonthly', 'First person’s total monthly benefit after second person dies ($)', { numeric: true, min: 0 })}
          ${field('scenarios', scenario, 'partnerSurvivorMonthly', 'Second person’s total monthly benefit after first person dies ($)', { numeric: true, min: 0 })}
          ` : ''}
        </div>
        ${plan.partner ? '<p class="hint">Survivor amounts replace both benefits immediately at the assumed death age, regardless of claiming age. Enter total survivor income, not an extra payment; zero means no survivor benefit is modeled. Confirm eligibility and amounts with SSA. The model does not calculate survivor rules.</p>' : ''}
      </div>`).join('');
    updateSelectors();
  }

  function updateSelectors() {
    const destination = $('destination');
    destination.innerHTML = '<option value="">Select an investable asset</option>' + plan.assets.filter(asset => asset.investable).map(asset => `<option value="${asset.id}">${escapeHtml(asset.name || 'Unnamed asset')}</option>`).join('');
    destination.value = plan.destination;
    if (destination.value !== plan.destination) {
      plan.destination = '';
      destination.value = '';
    }
    const partnerDestination = $('partner-destination');
    partnerDestination.innerHTML = destination.innerHTML;
    if (plan.partner) {
      partnerDestination.value = plan.partner.destination;
    }
    const ledger = $('ledger-scenario');
    const selected = ledger.value;
    ledger.innerHTML = plan.scenarios.map(scenario => `<option value="${scenario.id}">${escapeHtml(scenario.name || 'Unnamed scenario')}</option>`).join('');
    if (plan.scenarios.some(scenario => scenario.id === selected)) ledger.value = selected;
  }

  function validate() {
    const errors = [];
    function check(condition, message) { if (!condition) errors.push(message); }
    function within(value, min, max) { return Number.isFinite(value) && value >= min && value <= max; }
    function age(value, min, max) { return Number.isInteger(value) && within(value, min, max); }
    check(age(plan.age, 18, 119), 'Current age must be a whole number from 18 to 119.');
    check(age(plan.horizon, 19, 120) && plan.horizon > plan.age, 'Planning age must be a whole number after your current age, up to 120.');
    check(plan.deathAge === null || age(plan.deathAge, plan.age + 1, 120), 'First person’s hypothetical death age must be a whole number after their current age, up to 120.');
    check(within(plan.salary, 0, 1e12) && within(plan.contribution, 0, 1e12) && within(plan.spending, 0, 1e12) && within(plan.housing, 0, 1e12) && within(plan.otherIncome, 0, 1e12), 'Salary, contributions, spending, housing, and income must be between $0 and $1 trillion.');
    check(within(plan.inflation, -99, 100) && within(plan.withdrawalRate, 0, 100) && within(plan.matchRate, 0, 1000) && within(plan.matchLimit, 0, 100), 'Check your inflation, withdrawal, and match percentages.');
    check(age(plan.otherIncomeAge, 18, 120), 'Other income start age must be a whole number from 18 to 120.');
    check(['single', 'joint'].includes(plan.taxStatus), 'Choose a federal filing status.');
    check(plan.assets.every(a => within(a.balance, 0, 1e12) && within(a.rate, -99, 100)), 'Asset balances must be between $0 and $1 trillion and growth rates between -99% and 100%.');
    check(plan.debts.every(d => within(d.balance, 0, 1e12) && within(d.payment, 0, 1e12) && within(d.rate, 0, 100)), 'Debt balances and payments must be between $0 and $1 trillion, with interest rates between 0% and 100%.');
    check(plan.housingChanges.every(change => age(change.age, 18, 119) && within(change.amount, 0, 1e12)), 'Housing changes need a whole-number starting age from 18 to 119 and an annual cost between $0 and $1 trillion.');
    check(new Set(plan.housingChanges.map(change => change.age)).size === plan.housingChanges.length, 'Each housing change must start at a different age.');
    check(plan.returnChanges.every(change => age(change.age, 18, 119) && within(change.rate, -100, 100)), 'Return changes require a whole-number age from 18 to 119 and an annual return from -100% to 100%.');
    check(new Set(plan.returnChanges.map(change => change.age)).size === plan.returnChanges.length, 'Each return change must start at a different age.');
    if (plan.partner) {
      const p = plan.partner;
      check(age(p.age, 18, 119) && (p.deathAge === null || age(p.deathAge, p.age + 1, 120)), 'Check the second person’s current and hypothetical death ages.');
      check(within(p.salary, 0, 1e12) && within(p.contribution, 0, 1e12) && within(p.matchRate, 0, 1000) && within(p.matchLimit, 0, 100), 'Check the second person’s salary, contribution, and match.');
      check((p.contribution === 0 && PlannerModel.matchAnnual(p) === 0) || plan.assets.some(a => a.id === p.destination && a.investable), 'Choose an investable destination for the second person’s contributions and match.');
    }
    check(plan.scenarios.every(s => age(s.primaryClaimAge, 62, 70) && within(s.primaryMonthly, 0, 1e12) && (!plan.partner || (age(s.partnerRetireAge, 18, 120) && age(s.partnerClaimAge, 62, 70) && within(s.partnerMonthly, 0, 1e12) && within(s.primarySurvivorMonthly, 0, 1e12) && within(s.partnerSurvivorMonthly, 0, 1e12)))), 'Check the Social Security claiming ages and monthly estimates, and the second person’s retirement age.');
    check(plan.scenarios.every(s => age(s.retireAge, 18, 119) && s.retireAge < plan.horizon && age(s.partTimeEnd, 18, 120) && (s.partTimeIncome === 0 || s.partTimeEnd >= s.retireAge) && within(s.partTimeIncome, 0, 1e12) && within(s.rate, 0, 100)), 'Each scenario needs a retirement age before the planning age, a valid withdrawal rate, nonnegative part-time income, and (if earning part-time income) an end age at or after retirement.');
    check((plan.contribution === 0 && PlannerModel.matchAnnual(plan) === 0) || plan.assets.some(a => a.id === plan.destination && a.investable), 'Choose an investable destination for contributions and employer match.');
    return errors;
  }

  function chartMarkup(projections) {
    const colors = ['#355d43', '#bd744a', '#526e9e', '#945e7d', '#977b35', '#588e8a'];
    const max = projections.reduce((maximum, item) => item.result.rows.reduce((value, row) => Math.max(value, row.end), maximum), 1);
    const count = plan.horizon - plan.age;
    const width = 760, left = 115, right = 735, top = 20, bottom = 200;
    const lines = projections.map(({ scenario, result }, index) => {
      const points = result.rows.map((row, i) => `${(left + (count === 1 ? 0 : i / (count - 1) * (right - left))).toFixed(1)},${(bottom - row.end / max * (bottom - top)).toFixed(1)}`).join(' ');
      return result.rows.length === 1 ? `<circle cx="${left}" cy="${(bottom - result.rows[0].end / max * (bottom - top)).toFixed(1)}" r="3" fill="${colors[index % colors.length]}"/>` : `<polyline points="${points}" fill="none" stroke="${colors[index % colors.length]}" stroke-width="2.5"${dashAttribute(index)}/>`;
    }).join('');
    const legend = projections.map(({ scenario }, index) => `<li>${legendMarker(colors[index % colors.length], index)} ${escapeHtml(scenario.name || 'Unnamed scenario')}</li>`).join('');
    return `<svg class="projection-svg" viewBox="0 0 ${width} 235" role="img" aria-label="Investable assets at each year-end for each scenario. Exact values are in the annual table."><line x1="${left}" x2="${right}" y1="${bottom}" y2="${bottom}" stroke="#9ba99a"/><line x1="${left}" x2="${right}" y1="${top}" y2="${top}" stroke="#dfe5da"/><text x="${left - 8}" y="${top + 4}" text-anchor="end">${escapeHtml(formatMoney(max))}</text><text x="${left - 8}" y="${bottom}" text-anchor="end">$0</text>${lines}<text x="${left}" y="222">Age ${plan.age + 1}</text><text x="${right}" y="222" text-anchor="end">Age ${plan.horizon}</text></svg><ul class="chart-legend">${legend}</ul>`;
  }

  function dashAttribute(index) {
    if (index === 0) return '';
    const pattern = [...index.toString(2)].flatMap(bit => bit === '1' ? [8, 3, 2, 3] : [2, 3, 8, 3]);
    pattern.push(2, 8);
    return ` stroke-dasharray="${pattern.join(' ')}"`;
  }

  function legendMarker(color, index) {
    const dash = dashAttribute(index);
    const length = Math.max(42, (dash.match(/\d+/g) || []).reduce((sum, value) => sum + Number(value), 0));
    return `<svg class="legend-marker" style="width:${length}px" viewBox="0 0 ${length} 10" aria-hidden="true"><line x1="0" x2="${length}" y1="5" y2="5" stroke="${color}" stroke-width="2.5"${dash}/></svg>`;
  }

  function cashflowChart(selected) {
    const series = [
      { name: 'Social Security', key: 'socialSecurity', color: '#355d43' },
      { name: 'Housing', key: 'housing', color: '#bd744a' },
      { name: 'Gross withdrawals', key: 'grossWithdrawal', color: '#526e9e' },
      { name: 'Estimated federal tax', key: 'federalTax', color: '#945e7d' }
    ];
    const rows = selected.result.rows;
    const max = Math.max(1, ...rows.flatMap(row => series.map(item => row[item.key])));
    const left = 115, right = 735, top = 20, bottom = 200;
    const paths = series.map((item, index) => {
      const points = rows.map((row, i) => `${(left + (rows.length === 1 ? 0 : i / (rows.length - 1) * (right - left))).toFixed(1)},${(bottom - row[item.key] / max * (bottom - top)).toFixed(1)}`).join(' ');
      return rows.length === 1 ? `<circle cx="${left}" cy="${(bottom - rows[0][item.key] / max * (bottom - top)).toFixed(1)}" r="3" fill="${item.color}"/>` : `<polyline points="${points}" fill="none" stroke="${item.color}" stroke-width="2.5"${dashAttribute(index)}/>`;
    }).join('');
    const legend = series.map((item, index) => `<li>${legendMarker(item.color, index)} ${item.name}</li>`).join('');
    return `<svg class="projection-svg" viewBox="0 0 760 235" role="img" aria-label="Annual Social Security, housing, gross withdrawals, and estimated federal tax for the selected scenario. Exact values are in the annual table."><line x1="${left}" x2="${right}" y1="${bottom}" y2="${bottom}" stroke="#9ba99a"/><line x1="${left}" x2="${right}" y1="${top}" y2="${top}" stroke="#dfe5da"/><text x="${left - 8}" y="${top + 4}" text-anchor="end">${escapeHtml(formatMoney(max))}</text><text x="${left - 8}" y="${bottom}" text-anchor="end">$0</text>${paths}<text x="${left}" y="222">Age ${plan.age}</text><text x="${right}" y="222" text-anchor="end">Age ${plan.horizon - 1}</text></svg><ul class="chart-legend">${legend}</ul>`;
  }

  function renderPrintReport(projections, selected, insights) {
    const destination = plan.assets.find(asset => asset.id === plan.destination);
    const housingChanges = [...plan.housingChanges].sort((a, b) => a.age - b.age);
    const items = (entries, format) => entries.length ? entries.map(format).join('') : '<li>None</li>';
    $('print-report').innerHTML = `
      <header class="report-header"><h1>Horizon retirement report</h1><p>Annual projections for all scenarios · Amounts in USD</p></header>
      <section>
        <h2>Planning assumptions</h2>
        <p>First person's current age: ${plan.age} · Plan through first person's age: ${plan.horizon} · First person's annual salary: ${formatMoney(plan.salary)} · Inflation: ${plan.inflation}% · Federal filing status: ${plan.taxStatus === 'joint' ? 'Married filing jointly' : 'Single'} (fixed throughout)</p>
        <p>First person's hypothetical death age: ${plan.deathAge ?? 'Not modeled'}${plan.partner ? ` · Second person's current age: ${plan.partner.age} · Hypothetical death age: ${plan.partner.deathAge ?? 'Not modeled'} · Salary: ${formatMoney(plan.partner.salary)} · Monthly contribution: ${formatMoney(plan.partner.contribution)} · Match: ${plan.partner.matchRate}% up to ${plan.partner.matchLimit}% of salary · Destination: ${escapeHtml(plan.assets.find(a => a.id === plan.partner.destination)?.name || 'None')}` : ''}</p>
        <p>Other annual retirement spending: ${formatMoney(plan.spending)} · Starting annual housing: ${formatMoney(plan.housing)} · Other retirement income: ${formatMoney(plan.otherIncome)} per year starting at age ${plan.otherIncomeAge}. These amounts are in today's dollars.</p>
        <p>First person's monthly contribution: ${formatMoney(plan.contribution)} · Destination: ${escapeHtml(destination ? destination.name || 'Unnamed asset' : 'None')} · First person's employer match: ${plan.matchRate}% up to ${plan.matchLimit}% of their salary · Withdrawal benchmark: ${plan.withdrawalRate}%</p>
        <h3>Housing changes (today's dollars)</h3><ul>${items(housingChanges, change => `<li>Starting at age ${change.age}: ${formatMoney(change.amount)} per year</li>`)}</ul>
        <h3>Annual return schedule</h3><p>Each scheduled rate applies to all investable assets from its starting age until the next change. Before the first change, each asset uses its own rate.</p><ul>${items([...plan.returnChanges].sort((a, b) => a.age - b.age), change => `<li>Starting at first person's age ${change.age}: ${change.rate}% annually</li>`)}</ul>
        <h3>Assets</h3><ul>${items(plan.assets, asset => `<li>${escapeHtml(asset.name || 'Unnamed asset')} (${escapeHtml(asset.type)}): ${formatMoney(asset.balance)}, ${asset.rate}% annual growth, ${asset.investable ? 'investable' : 'not investable'}</li>`)}</ul>
        <h3>Debts</h3><ul>${items(plan.debts, debt => `<li>${escapeHtml(debt.name || 'Unnamed debt')}: ${formatMoney(debt.balance)}, ${debt.rate}% annual interest, ${formatMoney(debt.payment)} monthly payment</li>`)}</ul>
      </section>
      <section class="report-method"><h2>Important context</h2><p>Educational illustration only, not individualized financial, tax, investment, or legal advice. Federal tax estimates use 2026 ordinary-income brackets and standard deductions as a historical baseline, inflated from the start of the plan at the assumed inflation rate, not automatically updated law. Traditional withdrawals, part-time income and other retirement income are fully taxable; Roth withdrawals are assumed qualified. Social Security is partially taxable based on modeled income and fixed statutory thresholds. Filing status does not change after a death. Taxes before retirement, state and payroll taxes, capital gains, basis, Roth qualification, early withdrawal penalties, conversions, RMDs, other deductions and credits are not modeled. Brokerage and other non-retirement withdrawals are assumed untaxed. Estimates may materially overstate or understate taxes; consult a qualified professional.</p><p>Withdrawals occur after annual growth, in the asset order listed. The expense strategy attempts to fund spending and estimated federal taxes after income; the initial portfolio percentage strategy withdraws a gross percentage of retirement assets, adjusted for inflation. Both contributions and employer match go into the selected destination and receive its tax treatment, which may not reflect actual plan rules. Excess income and withdrawals are not saved. Debt interest and payments are calculated monthly. Household spending begins at first person's retirement or death. The second person's salary is only used for match, not household cash flow. Social Security and survivor benefits are user estimates, not calculated eligibility or benefits; survivor estimates replace both benefits immediately after a modeled death. No cash flows are modeled after the last death; assets continue growing and debts remain outstanding, not an estate projection. Returns and inflation are assumptions, not guarantees; fees, contribution limits and housing transactions are omitted. The planning horizon is not a life expectancy estimate.</p></section>
      <section><p>Before retirement, scheduled debt payments are assumed funded externally. In retirement, available annual cash after tax and other spending pays debts in listed order, applied to monthly payments. Unpaid debt remains outstanding; the funding gap includes scheduled unpaid payments but not overdue payments from prior years.</p></section>
      <section><h2>Insights for ${escapeHtml(selected.scenario.name || 'Unnamed scenario')}</h2><p>These are rule-based educational comparisons, not individualized advice.</p>${insights.map(item => `<h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.body)}</p>`).join('')}</section>
      <section><h2>Investment paths</h2>${chartMarkup(projections)}<h2>Retirement cash flows: ${escapeHtml(selected.scenario.name || 'Unnamed scenario')}</h2>${cashflowChart(selected)}</section>
      ${projections.map(({ scenario, result }) => {
        const final = result.rows[result.rows.length - 1];
        const strategy = scenario.strategy === 'rate' ? `Initial portfolio percentage: ${scenario.rate}%` : 'Cover expenses';
        return `<section class="report-scenario">
          <h2>${escapeHtml(scenario.name || 'Unnamed scenario')}</h2>
          <p>Retirement age: ${scenario.retireAge} · Part-time income: ${formatMoney(scenario.partTimeIncome)} per year until age ${scenario.partTimeEnd} (today's dollars) · Strategy: ${strategy}</p>
          <p>Social Security (monthly estimates in today's dollars): first person ${formatMoney(scenario.primaryMonthly)} at age ${scenario.primaryClaimAge}${plan.partner ? ` · Second person ${formatMoney(scenario.partnerMonthly)} at age ${scenario.partnerClaimAge} · Second person retires at ${scenario.partnerRetireAge} · Total survivor benefit for first person ${formatMoney(scenario.primarySurvivorMonthly)}, for second person ${formatMoney(scenario.partnerSurvivorMonthly)}` : ''}.</p>
          <p><strong>Investable assets at age ${plan.horizon}: ${formatMoney(final.end)}</strong>${scenario.strategy === 'rate' ? ` · ${result.firstShortfallAge === null ? 'No unfunded withdrawal target' : `First unfunded withdrawal target at age ${result.firstShortfallAge}`}` : ''} · ${result.firstSpendingGapAge === null ? 'No funding gap' : `First funding gap at age ${result.firstSpendingGapAge}`}${result.negativeAmortization ? ' · Warning: a debt payment does not cover interest' : ''}</p>
          <p>Annual values are future dollars. The unfunded target applies only to the percentage strategy; the funding gap includes any unpaid spending and estimated tax.</p>
          <table><thead><tr><th>Age</th><th>Years left</th><th>Investable start</th><th>Growth</th><th>Contributions + match</th><th>Social Security</th><th>Housing</th><th>Debt paid</th><th>Gross withdrawals</th><th>Unfunded target</th><th>Federal tax</th><th>Funding gap</th><th>Investable end</th><th>Debt end</th></tr></thead><tbody>${result.rows.map(row => `<tr><td>${row.age}–${row.age + 1}</td><td>${row.yearsLeft}</td><td>${formatMoney(row.start)}</td><td>${formatMoney(row.investmentGrowth)}</td><td>${formatMoney(row.contribution)}</td><td>${formatMoney(row.socialSecurity)}</td><td>${formatMoney(row.housing)}</td><td>${formatMoney(row.debtPaid)}</td><td>${formatMoney(row.grossWithdrawal)}</td><td>${formatMoney(row.shortfall)}</td><td>${formatMoney(row.federalTax)}</td><td>${formatMoney(row.spendingGap)}</td><td>${formatMoney(row.end)}</td><td>${formatMoney(row.debtEnd)}</td></tr>`).join('')}</tbody></table>
        </section>`;
      }).join('')}`;
  }

  function renderResults() {
    const errors = validate();
    $('export-results').disabled = errors.length > 0;
    $('errors').hidden = errors.length === 0;
    $('errors').innerHTML = errors.map(error => `<div>${escapeHtml(error)}</div>`).join('');
    if (errors.length) {
      for (const target of ['total-assets', 'total-debts', 'net-worth', 'investable', 'match-summary']) $(target).textContent = '—';
      $('partner-match-summary').textContent = '—';
      $('scenario-results').innerHTML = '<p class="empty">Complete the fields above to see your projections.</p>';
      $('ledger-body').innerHTML = '';
      $('projection-chart').innerHTML = '';
      $('cashflow-chart').innerHTML = '';
      $('insights').innerHTML = '<p class="empty">Complete the fields above to see insights.</p>';
      $('insights-context').textContent = 'Insights update as you edit your plan or change the selected scenario.';
      $('print-report').innerHTML = '';
      return;
    }
    const totalAssets = plan.assets.reduce((sum, asset) => sum + asset.balance, 0);
    const totalDebts = plan.debts.reduce((sum, debt) => sum + debt.balance, 0);
    const investable = plan.assets.filter(asset => asset.investable).reduce((sum, asset) => sum + asset.balance, 0);
    $('total-assets').textContent = formatMoney(totalAssets);
    $('total-debts').textContent = formatMoney(totalDebts);
    $('net-worth').textContent = formatMoney(totalAssets - totalDebts);
    $('investable').textContent = formatMoney(investable);
    $('match-summary').textContent = `First person's estimated employer match: ${formatMoney(PlannerModel.matchAnnual(plan))} per year. Plan-specific rules and limits are not included.`;
    $('partner-match-summary').textContent = plan.partner ? `Second person's estimated employer match: ${formatMoney(PlannerModel.matchAnnual(plan.partner))} per year. Plan-specific rules and limits are not included.` : '';
    const projections = plan.scenarios.map(scenario => ({ scenario, result: PlannerModel.project(plan, scenario) }));
    const selected = projections.find(item => item.scenario.id === $('ledger-scenario').value) || projections[0];
    const insights = PlannerInsights.build(plan, selected, projections);
    $('insights-context').textContent = `Based on "${selected.scenario.name || 'Unnamed scenario'}". Change the scenario selected in the projection above to explore another.`;
    $('insights').innerHTML = insights.map(item => `<article><span>${escapeHtml(item.category)}</span><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.body)}</p></article>`).join('');
    $('projection-chart').innerHTML = chartMarkup(projections);
    $('cashflow-chart').innerHTML = cashflowChart(selected);
    renderPrintReport(projections, selected, insights);
    $('scenario-results').innerHTML = `<div class="result-grid">${projections.map(({ scenario, result }) => {
      const retirement = result.firstRetirement;
      const final = result.rows[result.rows.length - 1];
      let benchmark = 'No retirement year within this projection.';
      if (retirement) {
        const ratio = retirement.start > 0 ? retirement.needed / retirement.start * 100 : null;
        benchmark = ratio === null ? (retirement.needed > 0 || result.rows.find(row => row.age === retirement.age).spendingGap > 0.005 ? 'No starting investments to fund the first year.' : 'No first-year withdrawal needed.') : `First-year gross withdrawal${scenario.strategy === 'rate' ? ' target' : ''}: ${ratio.toFixed(1)}% of starting investments (${plan.withdrawalRate}% benchmark).`;
      }
      return `<article class="result-card"><h3>${escapeHtml(scenario.name || 'Unnamed scenario')}</h3><span>INVESTABLE AT AGE ${plan.horizon}</span><strong>${formatMoney(final.end)}</strong>${scenario.strategy === 'rate' ? `<p>${result.firstShortfallAge === null ? 'No unfunded withdrawal target in this illustration.' : `First unfunded withdrawal target at age ${result.firstShortfallAge}.`}</p>` : ''}<p>${result.firstSpendingGapAge === null ? 'Modeled spending and estimated taxes covered throughout retirement.' : `First funding gap at age ${result.firstSpendingGapAge}.`}</p><p class="result-detail">${benchmark}</p>${result.negativeAmortization ? '<p>Warning: at least one debt payment does not cover interest; its balance grows.</p>' : ''}</article>`;
    }).join('')}</div>`;
    $('ledger-body').innerHTML = selected.result.rows.map(row => `<tr><td>${row.age}–${row.age + 1}</td><td>${row.yearsLeft}</td><td>${formatMoney(row.start)}</td><td>${formatMoney(row.investmentGrowth)}</td><td>${formatMoney(row.contribution)}</td><td>${formatMoney(row.socialSecurity)}</td><td>${formatMoney(row.housing)}</td><td>${formatMoney(row.debtPaid)}</td><td>${formatMoney(row.grossWithdrawal)}${row.shortfall > 0.005 ? ` <strong title="Unfunded percentage target">(${formatMoney(row.shortfall)} of target unfunded)</strong>` : ''}</td><td>${formatMoney(row.federalTax)}</td><td>${formatMoney(row.spendingGap)}</td><td>${formatMoney(row.end)}</td><td>${formatMoney(row.debtEnd)}</td></tr>`).join('');
  }

  function load() {
    numberFields.forEach(key => { $(key).value = inputValue(plan[key]); });
    $('taxStatus').value = plan.taxStatus;
    $('deathAge').value = plan.deathAge ?? '';
    $('partner-enabled').checked = Boolean(plan.partner);
    $('partner-fields').hidden = !plan.partner;
    $('partner-savings').hidden = !plan.partner;
    if (plan.partner) partnerNumberFields.forEach(key => { $(`partner-${key}`).value = plan.partner[key] ?? ''; });
    renderEntries();
    renderResults();
  }

  document.addEventListener('input', event => {
    const target = event.target;
    if (numberFields.includes(target.id)) plan[target.id] = target.value === '' ? NaN : Number(target.value);
    else if (target.id === 'taxStatus') plan.taxStatus = target.value;
    else if (target.id === 'deathAge') plan.deathAge = target.value === '' ? null : Number(target.value);
    else if (target.id === 'partner-enabled') {
      if (!target.checked) savedPartner = plan.partner;
      plan.partner = target.checked ? savedPartner || { age: plan.age, deathAge: null, salary: 0, contribution: 0, matchRate: 0, matchLimit: 0, destination: '' } : null;
      load();
      return;
    }
    else if (target.id.startsWith('partner-') && plan.partner) {
      const key = target.id.slice('partner-'.length);
      if (key === 'destination') plan.partner.destination = target.value;
      else if (partnerNumberFields.includes(key)) plan.partner[key] = target.value === '' ? (key === 'deathAge' ? null : NaN) : Number(target.value);
      else return;
    }
    else if (target.id === 'destination') plan.destination = target.value;
    else if (target.dataset.collection) {
      const item = plan[target.dataset.collection].find(entry => entry.id === target.dataset.id);
      if (!item) return;
      const key = target.dataset.key;
      item[key] = key === 'investable' ? target.value === 'true' : target.type === 'number' ? (target.value === '' ? NaN : Number(target.value)) : target.value;
      if (key === 'name') {
        const button = target.closest('.entry-top').querySelector('button.remove');
        if (button) button.setAttribute('aria-label', removeLabel(target.dataset.collection, item, plan[target.dataset.collection].indexOf(item)));
      }
      if ((target.dataset.collection === 'assets' && (key === 'name' || key === 'investable')) || (target.dataset.collection === 'scenarios' && key === 'name')) updateSelectors();
    } else if (target.id !== 'ledger-scenario') return;
    renderResults();
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'reset') { savedPartner = null; plan = example(); load(); return; }
    if (button.id === 'export-results') {
      if (validate().length) return;
      window.print();
      return;
    }
    if (button.id === 'add-asset') plan.assets.push({ id: id(), name: 'New asset', type: 'Brokerage', balance: 0, rate: 6, investable: true });
    else if (button.id === 'add-debt') plan.debts.push({ id: id(), name: 'New debt', balance: 0, rate: 0, payment: 0 });
    else if (button.id === 'add-housing-change') {
      const used = new Set(plan.housingChanges.map(change => change.age));
      const available = Array.from({ length: 102 }, (_, index) => 18 + index).filter(age => !used.has(age));
      if (!available.length) return;
      plan.housingChanges.push({ id: id(), age: available.find(age => age >= 70) ?? available[0], amount: plan.housing });
    }
    else if (button.id === 'add-return-change') {
      const used = new Set(plan.returnChanges.map(change => change.age));
      const available = Array.from({ length: 102 }, (_, index) => index + 18).find(age => age >= plan.age && !used.has(age)) ?? Array.from({ length: 102 }, (_, index) => index + 18).find(age => !used.has(age));
      if (available === undefined) return;
      const previous = [...plan.returnChanges].filter(change => change.age <= available && Number.isFinite(change.rate)).sort((a, b) => b.age - a.age)[0];
      const rate = previous ? previous.rate : plan.assets.find(asset => asset.investable)?.rate ?? 0;
      plan.returnChanges.push({ id: id(), age: available, rate });
    }
    else if (button.id === 'add-scenario') {
      const retirementAge = Number.isInteger(plan.horizon) && plan.horizon >= 19 && plan.horizon <= 120 ? Math.min(65, plan.horizon - 1) : 65;
      plan.scenarios.push(newScenario('New scenario', retirementAge, 0, retirementAge));
    }
    else if (button.dataset.remove) plan[button.dataset.remove] = plan[button.dataset.remove].filter(item => item.id !== button.dataset.id);
    else return;
    renderEntries();
    renderResults();
  });
  plan = example();
  load();
})();
