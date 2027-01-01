const browser = ['document', 'window', 'location', 'localStorage', 'devicePixelRatio', 'performance', 'addEventListener', 'requestAnimationFrame', 'setInterval', 'URLSearchParams', 'matchMedia', 'ResizeObserver', 'Worker', 'postMessage'];

export default [
  {
    files: ['**/*.js'],
    languageOptions: { globals: Object.fromEntries(browser.map((name) => [name, 'readonly'])) },
    rules: {
      'no-dupe-keys': 'error', // a second text with the same key would silently replace the first
      'no-undef': 'error',
      'no-unused-vars': 'error',
      'no-const-assign': 'error',
      'no-import-assign': 'error',
      'no-dupe-class-members': 'error',
      'no-unreachable': 'error',
    },
  },
];
