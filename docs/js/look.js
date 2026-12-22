// Runs before anything is drawn, so the app never flashes the wrong colours. Lights are off unless someone turned them on.
document.documentElement.toggleAttribute('data-dark', (() => { try { return localStorage.getItem('shelfie-lights') !== 'on'; } catch { return true; } })());
