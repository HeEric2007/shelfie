// Handing a finished picture over: the phone's share menu, or a saved file.
import { app } from '../friends/core.js';

export const canShare = () => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } };
// iPhones only allow sharing right after a tap, so the picture is made beforehand and this only waits for the last bit.
export async function ready(get, name) {
  for (let i = 0; !get() && i < 80; i++) await new Promise((ok) => setTimeout(ok, 100));
  if (!get()) throw new Error('The picture isn’t ready yet. Try again in a moment.');
  return new File([get()], `${(name || 'shelfie').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shelfie'}.jpg`, { type: 'image/jpeg' });
}
export async function send(get, name) { try { await navigator.share({ files: [await ready(get, name)] }); } catch (e) { if (e.name === 'NotAllowedError') app.toast('Tap Share once more'); else if (e.name !== 'AbortError') app.toast(e.message); } }
export async function keep(get, name) { try { const f = await ready(get, name), u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 3e4); app.toast('Picture saved'); } catch (e) { app.toast(e.message); } }
