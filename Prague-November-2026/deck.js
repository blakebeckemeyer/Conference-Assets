(() => {
  const slides = [...document.querySelectorAll('.slide')];
  const previous = document.getElementById('previous');
  const next = document.getElementById('next');
  const notice = document.getElementById('notice');
  let current = 0;
  let presenter = null;
  const titleOf = slide => {
    const heading = slide.querySelector('h1,h2');
    return (heading.innerText || heading.textContent).replace(/\s+/g, ' ').trim();
  };

  function updatePresenter() {
    if (!presenter || presenter.closed) return;
    const slide = slides[current];
    presenter.postMessage({
      type: 'prague-presenter-state', index: current, count: slides.length,
      title: titleOf(slide),
      nextTitle: slides[current + 1] ? titleOf(slides[current + 1]) : 'End of presentation',
      time: slide.dataset.time, notes: slide.querySelector('template.speaker-notes').innerHTML
    }, '*');
  }
  function show(index, updateHash = true) {
    current = Math.max(0, Math.min(slides.length - 1, index));
    slides.forEach((slide, i) => {
      slide.classList.toggle('active', i === current);
      slide.setAttribute('aria-hidden', String(i !== current));
      slide.inert = i !== current;
    });
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    document.getElementById('position').textContent = `${current + 1} / ${slides.length}`;
    document.getElementById('time').textContent = slides[current].dataset.time;
    document.title = `${titleOf(slides[current])} | Prague 2026`;
    if (updateHash) history.replaceState(null, '', `#${slides[current].id}`);
    window.scrollTo(0, 0);
    updatePresenter();
  }
  function fromHash() {
    const index = slides.findIndex(slide => `#${slide.id}` === location.hash);
    show(index < 0 ? 0 : index, false);
  }
  function openPresenter() {
    notice.hidden = true;
    if (presenter && !presenter.closed) { presenter.focus(); updatePresenter(); return; }
    presenter = window.open('presenter.html', 'prague-presenter', 'popup,width=1000,height=760');
    if (!presenter) { notice.textContent = 'Presenter window blocked. Allow popups and try again.'; notice.hidden = false; }
  }
  async function fullscreen() {
    try {
      if (!document.fullscreenEnabled) throw new Error('Full screen is unavailable');
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (error) { notice.textContent = `${error.message}. Use your browser full-screen command.`; notice.hidden = false; }
  }
  previous.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  document.getElementById('presenter').addEventListener('click', openPresenter);
  document.getElementById('fullscreen').addEventListener('click', fullscreen);
  window.addEventListener('message', event => {
    if (!presenter || event.source !== presenter) return;
    if (event.data?.type === 'prague-presenter-ready') updatePresenter();
    if (event.data?.type === 'prague-presenter-command') {
      if (event.data.action === 'previous') show(current - 1);
      if (event.data.action === 'next') show(current + 1);
    }
  });
  window.addEventListener('hashchange', fromHash);
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(event.target.tagName)) return;
    const actions = { ArrowRight: () => show(current + 1), PageDown: () => show(current + 1), ' ': () => show(current + 1), ArrowLeft: () => show(current - 1), PageUp: () => show(current - 1), Home: () => show(0), End: () => show(slides.length - 1), p: openPresenter, P: openPresenter, f: fullscreen, F: fullscreen };
    if (actions[event.key]) { event.preventDefault(); actions[event.key](); }
  });
  window.addEventListener('beforeprint', () => slides.forEach(slide => { slide.removeAttribute('aria-hidden'); slide.inert = false; }));
  window.addEventListener('afterprint', () => show(current, false));
  fromHash();
  document.documentElement.classList.add('js');
})();
