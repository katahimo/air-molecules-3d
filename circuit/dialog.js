// Explanation dialog, used in the same way as on the page about water.
import { TOPICS, topicBody, topicTitle } from './info.js';

const el = (name) => document.getElementById(`info${name}`);
const dialog = el('Dlg');
let topic = TOPICS[0];
let mode = 'detail';

const plain = (html) => html.replace(/<rt>.*?<\/rt>|<[^>]+>/g, '');

function showTopic(key) {
  topic = key;
  el('Topic').innerHTML = TOPICS.map((k) => `<option value="${k}"${k === key ? ' selected' : ''}>${plain(topicTitle(k, mode))}</option>`).join('');
  el('Title').innerHTML = topicTitle(key, mode);
  el('Body').innerHTML = topicBody(key, mode);
  dialog.scrollTop = 0;
}
const step = (by) => showTopic(TOPICS[(TOPICS.indexOf(topic) + by + TOPICS.length) % TOPICS.length]);

// fills the list of topics below the model
export function listTopics(textMode) {
  mode = textMode;
  document.getElementById('topicList').innerHTML = TOPICS.map((key) => `<li><button type="button" data-info="${key}">${topicTitle(key, mode)}</button></li>`).join('');
}

document.addEventListener('click', (e) => {
  const opener = e.target.closest('[data-info]');
  if (opener) {
    if (!dialog.open) dialog.showModal();
    showTopic(opener.dataset.info);
  } else if (e.target === dialog) dialog.close(); // backdrop
});
el('Topic').addEventListener('change', (e) => showTopic(e.target.value));
el('Prev').addEventListener('click', () => step(-1));
el('Next').addEventListener('click', () => step(1));
el('Close').addEventListener('click', () => dialog.close());
