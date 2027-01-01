(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlannerModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function matchAnnual(plan) {
    return Math.min(plan.contribution * 12, plan.salary * plan.matchLimit / 100) * plan.matchRate / 100;
  }

  function debtYear(debt) {
    let balance = debt.balance;
    let paid = 0;
    let negativeAmortization = false;
    for (let month = 0; month < 12 && balance > 0.000001; month++) {
      const interest = balance * debt.rate / 100 / 12;
      const payment = Math.min(debt.payment, balance + interest);
      if (payment + 0.000001 < interest) negativeAmortization = true;
      balance = Math.max(0, balance + interest - payment);
      paid += payment;
    }
    return { balance, paid, negativeAmortization };
  }

  function project(plan, scenario) {
    const assets = plan.assets.map(asset => ({ ...asset }));
    const debts = plan.debts.map(debt => ({ ...debt }));
    const housingChanges = [...plan.housingChanges].sort((a, b) => a.age - b.age);
    const returns = [...(plan.returnChanges || [])].sort((a, b) => a.age - b.age);
    const partner = plan.partner;
    const alive = (deathAge, age) => !deathAge || age < deathAge;
    const rows = [];
    let housingAmount = plan.housing;
    let housingChangeIndex = 0;
    let returnRate = null;
    let returnChangeIndex = 0;
    let firstShortfallAge = null;
    let firstSpendingGapAge = null;
    let firstRetirement = null;
    let negativeAmortization = false;
    for (let age = plan.age; age < plan.horizon; age++) {
      const primaryAlive = alive(plan.deathAge, age);
      const partnerAge = partner ? partner.age + age - plan.age : null;
      const partnerAlive = partner && alive(partner.deathAge, partnerAge);
      const householdAlive = primaryAlive || partnerAlive;
      const retired = age >= scenario.retireAge || !primaryAlive;
      const years = age - plan.age;
      const inflationFactor = Math.pow(1 + plan.inflation / 100, years);
      while (housingChangeIndex < housingChanges.length && housingChanges[housingChangeIndex].age <= age) {
        housingAmount = housingChanges[housingChangeIndex++].amount;
      }
      while (returnChangeIndex < returns.length && returns[returnChangeIndex].age <= age) {
        returnRate = returns[returnChangeIndex++].rate;
      }
      const housing = retired && householdAlive ? housingAmount * inflationFactor : 0;
      const start = assets.filter(a => a.investable).reduce((sum, a) => sum + a.balance, 0);
      let debtPaid = 0;
      for (const debt of householdAlive ? debts : []) {
        const result = debtYear(debt);
        debt.balance = result.balance;
        debtPaid += result.paid;
        negativeAmortization ||= result.negativeAmortization;
      }
      let investmentGrowth = 0;
      for (const asset of assets) {
        const rate = asset.investable && returnRate !== null ? returnRate : asset.rate;
        const growth = asset.balance * rate / 100;
        if (asset.investable) investmentGrowth += growth;
        asset.balance += growth;
      }
      const primaryContribution = retired ? 0 : plan.contribution * 12 + matchAnnual(plan);
      const partnerContribution = partnerAlive && partnerAge < scenario.partnerRetireAge
        ? partner.contribution * 12 + matchAnnual(partner) : 0;
      const contribution = primaryContribution + partnerContribution;
      const destination = assets.find(asset => asset.id === plan.destination && asset.investable);
      if (destination) destination.balance += primaryContribution;
      const partnerDestination = partner && assets.find(asset => asset.id === partner.destination && asset.investable);
      if (partnerDestination) partnerDestination.balance += partnerContribution;
      const partTime = primaryAlive && retired && age < scenario.partTimeEnd ? scenario.partTimeIncome * inflationFactor : 0;
      const otherIncome = householdAlive && retired && age >= plan.otherIncomeAge ? plan.otherIncome * inflationFactor : 0;
      const ss = scenario;
      let socialSecurity = 0;
      if (retired) {
        if (primaryAlive && (!partner || partnerAlive)) {
          if (age >= ss.primaryClaimAge) socialSecurity += ss.primaryMonthly * 12 * inflationFactor;
          if (partnerAlive && partnerAge >= ss.partnerClaimAge) socialSecurity += ss.partnerMonthly * 12 * inflationFactor;
        } else if (primaryAlive && partner && !partnerAlive) {
          socialSecurity = ss.primarySurvivorMonthly * 12 * inflationFactor;
        } else if (!primaryAlive && partnerAlive) {
          socialSecurity = ss.partnerSurvivorMonthly * 12 * inflationFactor;
        }
      }
      const spendingNeed = retired && householdAlive ? Math.max(0, plan.spending * inflationFactor + housing + debtPaid - partTime - otherIncome - socialSecurity) : 0;
      if (retired && firstRetirement === null) firstRetirement = { age, start };
      const needed = !retired || !householdAlive ? 0 : scenario.strategy === 'rate'
        ? firstRetirement.start * scenario.rate / 100 * Math.pow(1 + plan.inflation / 100, age - firstRetirement.age)
        : spendingNeed;
      if (retired && firstRetirement.needed === undefined) firstRetirement.needed = needed;
      let remaining = needed;
      for (const asset of assets) {
        if (!asset.investable) continue;
        const withdrawn = Math.min(asset.balance, remaining);
        asset.balance -= withdrawn;
        remaining -= withdrawn;
      }
      if (remaining > 0.005 && firstShortfallAge === null) firstShortfallAge = age;
      const spendingGap = Math.max(0, spendingNeed - (needed - remaining));
      if (spendingGap > 0.005 && firstSpendingGapAge === null) firstSpendingGapAge = age;
      rows.push({
        age, yearsLeft: plan.horizon - age, start, contribution, investmentGrowth, socialSecurity, housing, debtPaid, needed, spendingGap,
        end: assets.filter(a => a.investable).reduce((sum, a) => sum + a.balance, 0),
        debtEnd: debts.reduce((sum, d) => sum + d.balance, 0), shortfall: remaining
      });
    }
    return { rows, firstShortfallAge, firstSpendingGapAge, firstRetirement, negativeAmortization };
  }

  return { matchAnnual, debtYear, project };
});
