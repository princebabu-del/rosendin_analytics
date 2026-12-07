/**
 * Suggestion bubble above "Generate Report". Appears 5s after page load, then shows each suggested report for
 * 5s (typed in character by character), then hides and starts the next cycle 5 minutes later. Clicking the
 * bubble asks that question in the Generate Report panel. Hovering or
 * focusing it pauses the rotation so it can be read and clicked.
 */
import { SUGGESTED_REPORTS } from './reports.js';
import { $ } from './utils.js';

const SHOW_MS = 5000;
const FIRST_DELAY_MS = 5000; // first cycle waits until the user has been on the page this long
const REST_MS = 5 * 60 * 1000;
const TYPE_MS = 35; // per character
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function initAskBubble({ onAsk }) {
  const bubble = $('#ask-bubble');
  const sizer = $('#ask-bubble-sizer');
  const text = $('#ask-bubble-text');
  if (!bubble || !text || !sizer) return;

  let index = 0;
  let timer = null;
  let typer = null;
  let paused = false;

  // Type the question in character by character; the 5s clock starts with the first character.
  const show = (i) => {
    const q = SUGGESTED_REPORTS[i].question;
    clearInterval(typer);
    sizer.textContent = q;
    bubble.setAttribute('aria-label', `Suggested report: ${q}`);
    bubble.hidden = false;
    if (reduceMotion.matches) { text.textContent = q; text.classList.remove('is-typing'); return; }
    let n = 0;
    text.textContent = '';
    text.classList.add('is-typing');
    typer = setInterval(() => {
      n += 1;
      text.textContent = q.slice(0, n);
      if (n >= q.length) { clearInterval(typer); text.classList.remove('is-typing'); }
    }, TYPE_MS);
  };

  const next = () => {
    if (paused || document.body.classList.contains('list-panel-open')) { timer = setTimeout(next, SHOW_MS); return; }
    index += 1;
    if (index < SUGGESTED_REPORTS.length) {
      show(index);
      timer = setTimeout(next, SHOW_MS);
    } else {
      clearInterval(typer);
      bubble.hidden = true;
      index = 0;
      timer = setTimeout(startCycle, REST_MS);
    }
  };

  function startCycle() {
    index = 0;
    show(0);
    timer = setTimeout(next, SHOW_MS);
  }

  bubble.addEventListener('click', () => {
    const q = SUGGESTED_REPORTS[index]?.question;
    clearTimeout(timer);
    clearInterval(typer);
    bubble.hidden = true;
    timer = setTimeout(startCycle, REST_MS);
    if (q) onAsk(q);
  });
  const pause = () => { paused = true; };
  const resume = () => { paused = false; };
  bubble.addEventListener('mouseenter', pause);
  bubble.addEventListener('mouseleave', resume);
  bubble.addEventListener('focus', pause);
  bubble.addEventListener('blur', resume);

  timer = setTimeout(startCycle, FIRST_DELAY_MS);
}
