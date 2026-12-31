// The window with the explanations, opened by the ⓘ icons (data-info) and by the list of topics below the model.
// topics: keys in their order; title(key), body(key): HTML in the present text mode
// live: { key: () => HTML } for the elements data-live="key" in a body, renewed while the window is open
export function makeDialog({ topics, title, body, live = {} }) {
  const [dialog, select, heading, text, prev, next, close] = ['Dlg', 'Topic', 'Title', 'Body', 'Prev', 'Next', 'Close'].map((k) => document.getElementById(`info${k}`));
  let topic = topics[0];
  const plain = (html) => html.replace(/<rt>.*?<\/rt>|<[^>]+>/g, ''); // an option of a list holds no ruby

  function refreshLive() {
    for (const el of text.querySelectorAll('[data-live]')) el.innerHTML = live[el.dataset.live]();
  }
  function showTopic(key) {
    topic = key;
    select.innerHTML = topics.map((k) => `<option value="${k}"${k === key ? ' selected' : ''}>${plain(title(k))}</option>`).join('');
    heading.innerHTML = title(key);
    text.innerHTML = body(key);
    refreshLive();
    dialog.scrollTop = 0;
  }
  const step = (by) => showTopic(topics[(topics.indexOf(topic) + by + topics.length) % topics.length]);

  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-info]');
    if (opener) {
      e.preventDefault(); // an icon inside a label must not operate its control
      if (!dialog.open) dialog.showModal();
      showTopic(opener.dataset.info);
    } else if (e.target === dialog) dialog.close(); // backdrop
  });
  select.addEventListener('change', () => showTopic(select.value));
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  close.addEventListener('click', () => dialog.close());
  if (Object.keys(live).length)
    setInterval(() => {
      if (dialog.open) refreshLive();
    }, 500);

  return {
    isOpen: () => dialog.open,
    listTopics() {
      document.getElementById('topicList').innerHTML = topics.map((key) => `<li><button type="button" data-info="${key}">${title(key)}</button></li>`).join('');
    },
  };
}
