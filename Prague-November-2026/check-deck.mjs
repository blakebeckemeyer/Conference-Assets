import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const deckUrl = new URL('index.html', import.meta.url);
const deckHtml = readFileSync(deckUrl, 'utf8');
const slideCount = (deckHtml.match(/<section class="slide/g) ?? []).length;
const noteCount = (deckHtml.match(/<template class="speaker-notes">/g) ?? []).length;
assert.equal(slideCount, 25, 'The Prague talk must contain its complete 25-slide sequence');
assert.equal(noteCount, slideCount, 'Every slide must have exactly one private speaker-note template');
assert.doesNotMatch(deckHtml, /Prague-November-2026|in progress/i, 'Audience copy must be current and presentation-relative');

const timings = [...deckHtml.matchAll(/data-time="(\d{2}):(\d{2})–(\d{2}):(\d{2})"/g)]
  .map(([, sh, sm, eh, em]) => ({ start: +sh * 60 + +sm, end: +eh * 60 + +em }));
assert.equal(timings.length, slideCount, 'Every slide needs an explicit target time');
assert.equal(timings[0].start, 0, 'The talk must start at 00:00');
assert.equal(timings.at(-1).end, 60, 'The complete talk must end at 01:00');
assert.ok(timings.every((timing, index) =>
  timing.end > timing.start && (index === 0 || timing.start === timings[index - 1].end)
), 'Slide timings must be positive and contiguous');

const localAssets = [...deckHtml.matchAll(/(?:href|src)="([^"]+)"/g)]
  .map(([, path]) => path)
  .filter(path => !path.startsWith('#') && !/^https?:/.test(path));
for (const asset of localAssets) {
  assert.ok(existsSync(fileURLToPath(new URL(asset, deckUrl))), `Missing local deck asset: ${asset}`);
}
assert.ok(deckHtml.includes('blake-contact-qr.png'), 'The speaker introduction needs a contact QR');
assert.ok(deckHtml.includes('sessionize-feedback.png'), 'The closing slide needs the Sessionize feedback QR');

function element(id) {
  return {
    id, dataset: {}, disabled: false, hidden: false, inert: false, textContent: '',
    attrs: {}, events: {}, classes: new Set(),
    classList: { toggle(name, on) { on ? this.owner.classes.add(name) : this.owner.classes.delete(name); } },
    setAttribute(name, value) { this.attrs[name] = value; },
    removeAttribute(name) { delete this.attrs[name]; },
    addEventListener(name, fn) { this.events[name] = fn; }
  };
}
const slides = Array.from({ length: 3 }, (_, i) => {
  const slide = element(`s${i}`);
  slide.classList.owner = slide;
  slide.dataset.time = `time ${i}`;
  slide.querySelector = query => query === 'template.speaker-notes' ? { innerHTML: `<p>note ${i}</p>` } : { textContent: `Title ${i}` };
  return slide;
});
const ids = Object.fromEntries(['previous', 'next', 'notice', 'position', 'time', 'presenter', 'fullscreen'].map(id => [id, element(id)]));
const documentEvents = {}, windowEvents = {}, sent = [];
const presenter = { closed: false, postMessage: value => sent.push(value), focus() {} };
const location = { hash: '#s1' };
const document = {
  title: '', documentElement: { classList: { add() {} } },
  querySelectorAll: () => slides, getElementById: id => ids[id],
  addEventListener: (name, fn) => { documentEvents[name] = fn; },
  fullscreenEnabled: false
};
const window = {
  addEventListener: (name, fn) => { windowEvents[name] = fn; },
  scrollTo() {}, open: () => presenter
};
const history = { replaceState(_state, _title, hash) { location.hash = hash; } };
runInNewContext(readFileSync(new URL('deck.js', import.meta.url), 'utf8'), { document, window, history, location });
assert.equal(ids.position.textContent, '2 / 3');
assert.equal(slides[1].inert, false);
assert.equal(slides[0].inert, true);
ids.next.events.click();
assert.equal(location.hash, '#s2');
assert.equal(ids.next.disabled, true);
ids.presenter.events.click();
windowEvents.message({ source: presenter, data: { type: 'prague-presenter-ready' } });
assert.equal(sent.at(-1).title, 'Title 2');
assert.equal(sent.at(-1).notes, '<p>note 2</p>');
windowEvents.message({ source: {}, data: { type: 'prague-presenter-command', action: 'previous' } });
assert.equal(location.hash, '#s2');
windowEvents.message({ source: presenter, data: { type: 'prague-presenter-command', action: 'previous' } });
assert.equal(location.hash, '#s1');
let prevented = false;
documentEvents.keydown({ key: 'Home', target: { tagName: 'DIV' }, preventDefault() { prevented = true; } });
assert.ok(prevented);
assert.equal(location.hash, '#s0');
windowEvents.beforeprint();
assert.ok(slides.every(slide => !slide.inert && !('aria-hidden' in slide.attrs)));
windowEvents.afterprint();
assert.ok(slides[1].inert);
console.log('Prague deck structure, 60-minute timing, local assets, navigation, presenter sync and print state passed.');
