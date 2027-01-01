(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlannerModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function matchAnnual(plan) {
    return Math.min(plan.contribution * 12, plan.salary * plan.matchLimit / 100) * plan.matchRate / 100;
  }

  function debtYear(debt, budget = Infinity) {
    let balance = debt.balance;
    let paid = 0;
    let due = 0;
    let negativeAmortization = false;
    for (let month = 0; month < 12 && balance > 0.000001; month++) {
      const interest = balance * debt.rate / 100 / 12;
      const scheduled = Math.min(debt.payment, balance + interest);
      const payment = Math.min(scheduled, Math.max(0, budget - paid));
      if (payment + 0.000001 < interest) negativeAmortization = true;
      balance = Math.max(0, balance + interest - payment);
      paid += payment;
      due += scheduled;
    }
    return { balance, paid, due, negativeAmortization };
  }

  // 2026 ordinary income brackets and base standard deductions: IRS Rev. Proc. 2025-32.
  const federal2026 = {
    single: { deduction: 16100, brackets: [0, 12400, 50400, 105700, 201775, 256225, 640600], socialSecurity: [25000, 34000] },
    joint: { deduction: 32200, brackets: [0, 24800, 100800, 211400, 403550, 512450, 768700], socialSecurity: [32000, 44000] }
  };
  const rates = [0.10, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37];

  function federalIncomeTax(status, ordinaryIncome, benefits, inflationFactor) {
    if (status === 'none') return 0;
    const table = federal2026[status];
    if (!table) throw new Error('Unsupported federal filing status');
    const [base, upper] = table.socialSecurity;
    const combined = ordinaryIncome + benefits / 2;
    const taxableBenefits = combined <= base ? 0 : combined <= upper
      ? Math.min(benefits * 0.5, (combined - base) * 0.5)
      : Math.min(benefits * 0.85, (combined - upper) * 0.85 + Math.min(benefits * 0.5, (upper - base) * 0.5));
    const taxableIncome = Math.max(0, ordinaryIncome + taxableBenefits - table.deduction * inflationFactor);
    return rates.reduce((total, rate, index) => {
      const lower = table.brackets[index] * inflationFactor;
      const upperLimit = index + 1 < table.brackets.length ? table.brackets[index + 1] * inflationFactor : Infinity;
      return total + Math.max(0, Math.min(taxableIncome, upperLimit) - lower) * rate;
    }, 0);
  }

  function isTraditional(asset) {
    return asset.type === 'Traditional IRA' || asset.type === 'Traditional 401(k)';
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
      const scheduledDebt = householdAlive ? debts.reduce((sum, debt) => sum + debtYear(debt).paid, 0) : 0;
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
      const livingExpenses = retired && householdAlive ? plan.spending * inflationFactor + housing : 0;
      const expenses = retired && householdAlive ? livingExpenses + scheduledDebt : 0;
      const income = partTime + otherIncome + socialSecurity;
      const ordinaryIncome = partTime + otherIncome;
      const taxStatus = plan.taxStatus;
      const taxFor = traditional => federalIncomeTax(taxStatus, ordinaryIncome + traditional, socialSecurity, inflationFactor);
      if (retired && firstRetirement === null) firstRetirement = { age, start };
      const rateTarget = !retired || !householdAlive ? 0 : scenario.strategy === 'rate'
        ? firstRetirement.start * scenario.rate / 100 * Math.pow(1 + plan.inflation / 100, age - firstRetirement.age)
        : 0;
      let grossWithdrawal = 0;
      let traditionalWithdrawal = 0;
      let remainingTarget = rateTarget;
      for (const asset of assets) {
        if (!asset.investable || !retired || !householdAlive) continue;
        let withdrawn;
        if (scenario.strategy === 'rate') {
          withdrawn = Math.min(asset.balance, remainingTarget);
          remainingTarget -= withdrawn;
        } else {
          const gapAfter = amount => expenses - (income + grossWithdrawal + amount - taxFor(traditionalWithdrawal + (isTraditional(asset) ? amount : 0)));
          if (gapAfter(0) <= 0) break;
          if (!isTraditional(asset) || taxStatus === 'none') withdrawn = Math.min(asset.balance, gapAfter(0));
          else if (gapAfter(asset.balance) > 0) withdrawn = asset.balance;
          else {
            let low = 0, high = asset.balance;
            for (let i = 0; i < 60; i++) {
              const mid = (low + high) / 2;
              if (gapAfter(mid) > 0) low = mid;
              else high = mid;
            }
            withdrawn = high;
          }
        }
        asset.balance -= withdrawn;
        grossWithdrawal += withdrawn;
        if (isTraditional(asset)) traditionalWithdrawal += withdrawn;
      }
      const federalTax = retired && householdAlive ? taxFor(traditionalWithdrawal) : 0;
      let debtBudget = retired ? Math.max(0, income + grossWithdrawal - federalTax - livingExpenses) : Infinity;
      let debtPaid = 0;
      let debtDue = 0;
      for (const debt of householdAlive ? debts : []) {
        const result = debtYear(debt, debtBudget);
        debt.balance = result.balance;
        debtBudget -= result.paid;
        debtPaid += result.paid;
        debtDue += result.due;
        negativeAmortization ||= result.negativeAmortization;
      }
      const spendingGap = retired && householdAlive ? Math.max(0, livingExpenses + debtDue + federalTax - income - grossWithdrawal) : 0;
      const shortfall = scenario.strategy === 'rate' ? remainingTarget : 0;
      const needed = scenario.strategy === 'rate' ? rateTarget : grossWithdrawal;
      if (retired && firstRetirement.needed === undefined) firstRetirement.needed = needed;
      if (shortfall > 0.005 && firstShortfallAge === null) firstShortfallAge = age;
      if (spendingGap > 0.005 && firstSpendingGapAge === null) firstSpendingGapAge = age;
      rows.push({
        age, yearsLeft: plan.horizon - age, start, contribution, investmentGrowth, socialSecurity, housing, debtPaid, needed, grossWithdrawal, traditionalWithdrawal, federalTax, spendingGap,
        end: assets.filter(a => a.investable).reduce((sum, a) => sum + a.balance, 0),
        debtEnd: debts.reduce((sum, d) => sum + d.balance, 0), shortfall
      });
    }
    return { rows, firstShortfallAge, firstSpendingGapAge, firstRetirement, negativeAmortization };
  }

  return { matchAnnual, debtYear, federalIncomeTax, project };
});
