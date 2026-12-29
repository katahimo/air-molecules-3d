// Explanation dialog, including the values taken from the picture.
import { app } from './state.js';
import { INFO, LIVE, TOPICS, topicTitle } from './info.js';
import { termList } from './terms.js';

const info = Object.fromEntries(['Dlg', 'Topic', 'Title', 'Body', 'Prev', 'Next', 'Close'].map((k) => [k, document.getElementById(`info${k}`)]));
let topic = 0;
let values = () => ({});
// fn returns { sim, state, h, steelC }: what the page shows now
export const showValues = (fn) => (values = fn);

function refreshLive() {
  for (const el of info.Body.querySelectorAll('[data-live]')) el.innerHTML = LIVE[el.dataset.live](values());
}
function showTopic(i) {
  topic = (i + TOPICS.length) % TOPICS.length;
  const [key] = TOPICS[topic];
  info.Topic.innerHTML = TOPICS.map((t, k) => `<option value="${k}"${k === topic ? ' selected' : ''}>${topicTitle(t)}</option>`).join('');
  info.Title.textContent = topicTitle(TOPICS[topic]);
  const entry = INFO[app.textMode][key];
  info.Body.innerHTML = (typeof entry === 'function' ? entry() : entry) + (app.textMode === 'detail' ? termList(key) : '');
  refreshLive();
  info.Dlg.scrollTop = 0;
}
document.addEventListener('click', (e) => {
  const opener = e.target.closest('[data-info]');
  if (opener) {
    e.preventDefault(); // an icon inside a label must not operate its control
    if (!info.Dlg.open) info.Dlg.showModal();
    showTopic(TOPICS.findIndex(([key]) => key === opener.dataset.info));
  } else if (e.target === info.Dlg) info.Dlg.close(); // backdrop
});
info.Topic.addEventListener('change', () => showTopic(Number(info.Topic.value)));
info.Prev.addEventListener('click', () => showTopic(topic - 1));
info.Next.addEventListener('click', () => showTopic(topic + 1));
info.Close.addEventListener('click', () => info.Dlg.close());
setInterval(() => {
  if (info.Dlg.open) refreshLive();
}, 500);
