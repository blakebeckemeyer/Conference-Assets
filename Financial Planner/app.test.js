const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const PlannerModel = require('./model.js');
const PlannerInsights = require('./insights.js');

function app() {
  const elements = new Map();
  const listeners = {};
  class Element {
    constructor(id) {
      this.id = id;
      this.dataset = {};
      this._value = '';
      this._html = '';
      this.options = null;
    }
    set innerHTML(html) {
      this._html = html;
      if (['destination', 'partner-destination', 'ledger-scenario'].includes(this.id)) {
        this.options = [...html.matchAll(/<option value="([^"]*)"/g)].map(match => match[1]);
        this._value = this.options[0] || '';
      }
    }
    get innerHTML() { return this._html; }
    set value(value) {
      this._value = this.options && !this.options.includes(String(value)) ? '' : String(value);
    }
    get value() { return this._value; }
  }
  const get = id => {
    if (!elements.has(id)) elements.set(id, new Element(id));
    return elements.get(id);
  };
  const document = {
    getElementById: get,
    addEventListener: (type, callback) => { listeners[type] = callback; }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('./app.js'), 'utf8'), {
    document, PlannerModel, PlannerInsights, Intl, window: { print() {} }
  });
  return {
    get,
    click(id) { listeners.click({ target: { closest: () => get(id) } }); },
    input(id, value, checked) {
      const target = get(id);
      target.value = value;
      if (checked !== undefined) target.checked = checked;
      listeners.input({ target });
    },
    editEntry(collection, id, key, value, button) {
      listeners.input({ target: {
        id: '', type: key === 'retireAge' ? 'number' : 'text', value, dataset: { collection, id, key },
        closest: () => ({ querySelector: () => button })
      } });
    }
  };
}

test('remove controls identify their entry and update when a name changes', () => {
  const ui = app();
  ui.click('add-debt');
  ui.click('add-housing-change');
  ui.click('add-housing-change');
  ui.click('add-return-change');
  ui.click('add-return-change');
  const html = ['assets', 'debts', 'housing-changes', 'return-changes', 'scenario-cards'].map(id => ui.get(id).innerHTML).join('');
  const labels = [...html.matchAll(/<button class="remove" aria-label="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(labels).size, labels.length);
  for (const kind of ['asset', 'debt', 'housing change', 'return change', 'scenario']) {
    assert.ok(labels.some(label => label.startsWith(`Remove ${kind} `)));
  }
  const id = /data-remove="debts" data-id="([^"]+)"/.exec(html)[1];
  const button = { setAttribute: (key, value) => { button[key] = value; } };
  ui.editEntry('debts', id, 'name', 'Updated & debt', button);
  assert.equal(button['aria-label'], 'Remove debt 1: Updated & debt');
});

test('line styles match legends in both charts and the print report', () => {
  const ui = app();
  for (let i = 0; i < 20; i++) ui.click('add-scenario');
  for (const chartId of ['projection-chart', 'cashflow-chart']) {
    const chart = ui.get(chartId).innerHTML;
    const paths = [...chart.matchAll(/<polyline [^>]+>/g)].map(match => match[0]);
    const markers = [...chart.matchAll(/<svg class="legend-marker"[^]*?<\/svg>/g)].map(match => match[0]);
    const style = html => /stroke-dasharray="([^"]+)"/.exec(html)?.[1] || 'solid';
    assert.deepEqual(paths.map(style), markers.map(style));
    assert.equal(new Set(paths.map(style)).size, paths.length);
    for (const marker of markers) {
      const length = Number(/viewBox="0 0 (\d+) 10"/.exec(marker)[1]);
      const pattern = style(marker);
      if (pattern !== 'solid') assert.ok(length >= pattern.split(' ').reduce((sum, value) => sum + Number(value), 0));
    }
    assert.ok(ui.get('print-report').innerHTML.includes(chart));
  }
});

test('partner details survive toggles but not reset', () => {
  const ui = app();
  ui.input('partner-enabled', '', true);
  const destination = ui.get('destination').value;
  for (const [key, value] of Object.entries({ age: 48, deathAge: 85, salary: 95000, contribution: 300, matchRate: 75, matchLimit: 5 })) {
    ui.input(`partner-${key}`, value);
  }
  ui.input('partner-destination', destination);
  ui.input('partner-enabled', '', false);
  ui.input('partner-enabled', '', true);
  for (const [key, value] of Object.entries({ age: 48, deathAge: 85, salary: 95000, contribution: 300, matchRate: 75, matchLimit: 5, destination })) {
    assert.equal(ui.get(`partner-${key}`).value, String(value));
  }
  ui.click('reset');
  ui.input('partner-enabled', '', true);
  assert.equal(ui.get('partner-age').value, '40');
  assert.equal(ui.get('partner-salary').value, '0');
  assert.equal(ui.get('partner-destination').value, '');
});

test('a temporarily unavailable partner destination is retained and validated', () => {
  const ui = app();
  ui.input('contribution', 0);
  ui.input('partner-enabled', '', true);
  const destination = ui.get('destination').value;
  ui.input('partner-contribution', 100);
  ui.input('partner-destination', destination);
  ui.input('partner-enabled', '', false);
  ui.editEntry('assets', destination, 'investable', 'false', null);
  ui.input('partner-enabled', '', true);
  assert.equal(ui.get('partner-destination').value, '');
  assert.match(ui.get('errors').innerHTML, /second person’s contributions/);
  ui.editEntry('assets', destination, 'investable', 'true', null);
  assert.equal(ui.get('partner-destination').value, destination);
  assert.equal(ui.get('errors').hidden, true);
});

test('a new scenario stays valid at the minimum and low planning horizons', () => {
  for (const [age, horizon] of [[18, 19], [40, 65], [40, 66]]) {
    const ui = app();
    ui.input('age', age);
    ui.input('horizon', horizon);
    // Existing scenarios must also be valid before adding another.
    const html = ui.get('scenario-cards').innerHTML;
    for (const match of html.matchAll(/data-collection="scenarios" data-id="([^"]+)" data-key="retireAge"/g)) {
      ui.editEntry('scenarios', match[1], 'retireAge', String(horizon - 1), null);
    }
    assert.equal(ui.get('errors').hidden, true);
    ui.click('add-scenario');
    assert.equal(ui.get('errors').hidden, true);
    const last = ui.get('scenario-cards').innerHTML.split('<div class="scenario-card">').at(-1);
    assert.match(last, new RegExp(`data-key="retireAge" value="${Math.min(65, horizon - 1)}"`));
    assert.match(last, new RegExp(`data-key="partTimeEnd" value="${Math.min(65, horizon - 1)}"`));
    assert.notEqual(ui.get('projection-chart').innerHTML, '');
  }
});
