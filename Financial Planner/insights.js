(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./model.js'));
  else root.PlannerInsights = factory(root.PlannerModel);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (model) {
  'use strict';

  const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const preciseDollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = value => dollars.format(value);
  const finalBalance = result => result.rows[result.rows.length - 1].end;
  const gap = result => result.firstSpendingGapAge === null ? 'no funding gap through the planning horizon' : `a first funding gap at age ${result.firstSpendingGapAge}`;

  function build(plan, selected, projections) {
    const { scenario, result } = selected;
    const insights = [];
    const add = (key, category, title, body) => insights.push({ key, category, title, body });
    const firstGap = result.rows.find(row => row.spendingGap > 0.005);
    if (firstGap) {
      add('gap', 'SPENDING PLAN', `A funding gap appears at age ${firstGap.age}`,
        `In the selected scenario, spending and estimated federal taxes exceed modeled income and withdrawals by ${money(firstGap.spendingGap)} in that year's dollars. ${scenario.strategy === 'rate' ? 'A percentage-based withdrawal target can leave a gap even when investments remain.' : 'The model cannot fund the entire amount from investable assets.'} Explore part-time income, a later retirement, or lower spending. The federal estimate is incomplete and Social Security benefit amounts and eligibility are not calculated.`);
    } else {
      add('gap', 'SPENDING PLAN', 'Expenses are covered in this illustration',
        `The selected scenario shows no funding gap during modeled years through age ${plan.horizon}, with ${money(finalBalance(result))} of modeled investable assets remaining in future dollars. No spending is modeled after the last hypothetical death, if entered. This is not a guarantee: the assumptions omit unentered market volatility, many taxes, and unexpected expenses. Use the stress test below to explore a less favorable assumption.`);
    }

    if (plan.assets.some(asset => asset.investable && asset.balance > 0) || plan.contribution > 0) {
      const lowerReturns = {
        ...plan,
        assets: plan.assets.map(asset => asset.investable ? { ...asset, rate: Math.max(-100, asset.rate - 2) } : asset),
        returnChanges: (plan.returnChanges || []).map(change => ({ ...change, rate: Math.max(-100, change.rate - 2) }))
      };
      const stressed = model.project(lowerReturns, scenario);
      add('returns', 'MARKET WHAT-IF', 'What if returns were lower?',
        `With each investable asset's annual rate and each scheduled rate 2 percentage points lower (floored at -100%), the selected scenario ends with ${money(finalBalance(stressed))} at age ${plan.horizon}, versus ${money(finalBalance(result))} in the baseline, and shows ${gap(stressed)}. Amounts are future dollars. This is a sensitivity test, not a forecast.`);
    }

    const eligible = plan.salary * plan.matchLimit / 100;
    const missingContribution = Math.max(0, eligible - plan.contribution * 12);
    if (scenario.retireAge > plan.age && plan.matchRate > 0 && eligible > 0) {
      if (missingContribution > 0.005) {
        const extraMatch = missingContribution * plan.matchRate / 100;
        add('match', 'FIRST PERSON’S EMPLOYER MATCH', 'Explore the first person’s remaining match',
          `Under the first person's entered formula, contributing another ${preciseDollars.format(missingContribution / 12)} per month could bring their contributions to the modeled match-eligible limit and add up to ${money(extraMatch)} in employer match per year while working. This is before taxes and assumes steady pay and contributions. Verify eligible compensation, payroll timing, vesting, affordability, and legal and plan limits; actual rules may differ.`);
      } else {
        add('match', 'FIRST PERSON’S EMPLOYER MATCH', 'First person’s entered match limit is met',
          `The first person's ${money(plan.contribution * 12)} annual contribution meets or exceeds the ${money(eligible)} eligible salary amount in their entered formula, producing an estimated ${money(model.matchAnnual(plan))} annual match while working. Verify payroll timing, plan limits, and vesting; this model does not check contribution limits.`);
      }
    }

    if (scenario.partTimeIncome === 0 && scenario.retireAge >= plan.age && (!plan.deathAge || plan.deathAge > scenario.retireAge)) {
      const until = Math.min(scenario.retireAge + 5, 120);
      const alternative = model.project(plan, { ...scenario, partTimeIncome: 12000, partTimeEnd: until });
      add('part-time', 'INCOME WHAT-IF', 'Test a gradual transition',
        `For comparison, adding ${money(12000)} per year of part-time income in today's dollars from retirement until age ${until} (or the end of the plan) produces ${gap(alternative)} and ${money(finalBalance(alternative))} at age ${plan.horizon}, versus ${money(finalBalance(result))} in the selected scenario. Income is inflation-adjusted and modeled before taxes. With a percentage withdrawal strategy, excess income is not saved.`);
    }

    if (plan.spending > 0) {
      const reduction = Math.min(6000, plan.spending);
      const alternative = model.project({ ...plan, spending: plan.spending - reduction }, scenario);
      add('spending', 'SPENDING WHAT-IF', 'Test a smaller spending target',
        `Reducing other retirement spending by ${money(reduction)} per year in today's dollars (excluding housing and debt) produces ${gap(alternative)} and ${money(finalBalance(alternative))} at age ${plan.horizon}, versus ${money(finalBalance(result))} in the selected scenario. This reduction is inflation-adjusted. Under a percentage withdrawal strategy, lowering spending does not automatically reduce the withdrawal target, and surplus withdrawals are not saved.`);
    }

    const retirementStart = Math.max(plan.age, scenario.retireAge);
    if (plan.otherIncome > 0 && plan.otherIncomeAge > retirementStart && retirementStart < plan.horizon) {
      const retirementRow = result.rows.find(row => row.age === retirementStart);
      const bridgeEnd = Math.min(plan.otherIncomeAge, plan.horizon);
      add('bridge', 'RETIREMENT INCOME', 'Plan for the income bridge',
        `Your other retirement income is set to start at age ${plan.otherIncomeAge}. The plan models ${bridgeEnd - retirementStart} years from retirement at age ${retirementStart} until that income begins or the plan ends at age ${plan.horizon}, whichever comes first. The first modeled gross withdrawal is ${money(retirementRow.grossWithdrawal)} in future dollars. Explore how part-time income, cash reserves, or retirement timing could cover that bridge; eligibility and changes to benefit start dates are not modeled.`);
    }

    const other = projections.find(item => item.scenario.id !== scenario.id);
    if (other) {
      add('compare', 'SCENARIO COMPARISON', 'Compare your paths',
        `The selected scenario ends with ${money(finalBalance(result))} and ${gap(result)}. "${other.scenario.name || 'Unnamed scenario'}" ends with ${money(finalBalance(other.result))} and ${gap(other.result)}. These are future-dollar illustrations; differences may reflect retirement age, part-time income, and withdrawal strategy together.`);
    }

    const latestChange = [...plan.housingChanges].filter(change => change.age < plan.horizon).sort((a, b) => b.age - a.age)[0];
    if (latestChange) {
      const withoutChange = model.project({ ...plan, housingChanges: plan.housingChanges.filter(change => change.id !== latestChange.id) }, scenario);
      add('housing', 'HOUSING WHAT-IF', 'See the effect of your housing change',
        `With your housing change at age ${latestChange.age} to ${money(latestChange.amount)} per year in today's dollars, the selected scenario ends with ${money(finalBalance(result))} and ${gap(result)}. Without that change, keeping your other changes, it ends with ${money(finalBalance(withoutChange))} and ${gap(withoutChange)}. Home sale proceeds, moving costs, and mortgage changes are not modeled.`);
    }

    const growingDebt = plan.debts.find(debt => debt.balance > 0 && debt.payment < debt.balance * debt.rate / 100 / 12);
    if (growingDebt) {
      add('debt', 'DEBT WATCH', 'A payment may not cover interest',
        `For "${growingDebt.name || 'Unnamed debt'}", the first month's estimated interest is ${preciseDollars.format(growingDebt.balance * growingDebt.rate / 100 / 12)}, above the ${preciseDollars.format(growingDebt.payment)} payment. The modeled balance grows while this continues. Review the loan terms and consider testing a higher payment; the model does not account for fees or changing rates.`);
    }

    if (plan.assets.some(asset => ['Traditional IRA', 'Traditional 401(k)', 'Roth IRA', 'Roth 401(k)'].includes(asset.type) && asset.balance > 0)) {
      const window = plan.otherIncome > 0 && plan.otherIncomeAge > retirementStart
        ? ` Your plan has ${Math.min(plan.otherIncomeAge, plan.horizon) - retirementStart} modeled years between age ${retirementStart} and the start of other retirement income or the planning horizon, whichever comes first; that period may be worth discussing for conversion timing, but it does not establish a lower tax bracket.`
        : '';
      add('tax', 'TAX PLANNING', 'Explore conversion and distribution timing',
        `In the first modeled retirement year, gross withdrawals are ${money(result.rows.find(row => row.age === result.firstRetirement.age).grossWithdrawal)}, including ${money(result.rows.find(row => row.age === result.firstRetirement.age).traditionalWithdrawal)} from traditional accounts, and estimated federal tax is ${money(result.rows.find(row => row.age === result.firstRetirement.age).federalTax)} in future dollars. The estimate assumes Roth withdrawals are qualified and excludes basis, gains, penalties, and many other taxes.${window} Before considering a Roth conversion or backdoor Roth contribution, discuss your tax bracket, eligibility, reporting, and the IRA pro-rata rule with a tax professional. Required minimum distributions may apply; no conversion or RMD is calculated here.`);
    }
    return insights;
  }

  return { build };
});
