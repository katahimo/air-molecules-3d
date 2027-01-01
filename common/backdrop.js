// The background of the 3D pictures: navy, or white for a projector or a bright room. look.js switches it.
export const WHITE = 0xf4f2ec;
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
export function setLight(on) {
  onLight.value = on ? 1 : 0;
  document.documentElement.classList.toggle('lightBack', on); // for the style sheet
  for (const change of followers) change(on);
}
