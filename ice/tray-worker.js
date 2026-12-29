// Runs freeze() of tray.js beside the page, so that the pictures keep moving.
// The page sends the address of tray.js, because its import map (with the ?v= of tools/stamp.js) does not reach in here.
addEventListener('message', async ({ data }) => {
  const { freeze } = await import(data.module);
  const work = freeze(data.steelC);
  let r = work.next();
  for (; !r.done; r = work.next()) postMessage({ share: r.value });
  postMessage({ ice: r.value });
});
