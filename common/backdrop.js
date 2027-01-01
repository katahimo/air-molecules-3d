// The background of the 3D pictures: navy, or white for a projector or a bright room. 
// The choice holds for all pages of molecules.
export const BACK_TEXT = { detail: '背景を白にする（投影・明るい部屋向け）', easy: 'はいけいを 白く する' };
export const WHITE = 0xf4f2ec;
const KEY = 'airModelBack';
export const onLight = { value: 0 }; // 1 = white; shared by the shaders of the balls
const followers = [];

// change(light): called now and at every switch
export function withBackdrop(change) {
  followers.push(change);
  change(onLight.value === 1);
}
// gives a THREE.Color its navy or white version and returns it
export function tint(color, navy, white) {
  withBackdrop((light) => color.set(light ? white : navy));
  return color;
}
function setLight(on) {
  onLight.value = on ? 1 : 0;
  document.documentElement.classList.toggle('lightBack', on); // for the style sheet
  for (const change of followers) change(on);
}
// The checkbox of the page. ?back=white or ?back=navy in the address goes before the remembered choice.
export function backdropSwitch(input) {
  const asked = new URLSearchParams(location.search).get('back');
  if (asked === 'white' || asked === 'navy') localStorage.setItem(KEY, asked);
  input.checked = localStorage.getItem(KEY) === 'white';
  setLight(input.checked);
  input.addEventListener('change', () => {
    localStorage.setItem(KEY, input.checked ? 'white' : 'navy');
    setLight(input.checked);
  });
}
