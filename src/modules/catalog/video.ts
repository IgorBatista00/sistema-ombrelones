/**
 * Vídeos do YouTube nos produtos — regras puras (servidor e navegador).
 * Guardamos só o código do vídeo (11 caracteres); a página mostra a capa e o vídeo só carrega ao clicar.
 */

const ID = /^[A-Za-z0-9_-]{11}$/;
export const MAX_VIDEOS = 6;

/** Código do vídeo a partir de qualquer link do YouTube (watch, youtu.be, shorts, embed, live) ou do próprio código. */
export function youtubeId(input: string): string | null {
  const t = input.trim();
  if (ID.test(t)) return t;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); } catch { return null; }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v");
    if (!id) { const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/); id = m?.[1] ?? null; }
  }
  return id && ID.test(id) ? id : null;
}

/** Texto do formulário (um link por linha, ou separados por vírgula) → códigos válidos + linhas não reconhecidas. */
export function parseVideos(text: string | null | undefined) {
  const ids: string[] = []; const invalid: string[] = [];
  for (const line of (text ?? "").split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean)) {
    const id = youtubeId(line);
    if (!id) invalid.push(line); else if (!ids.includes(id)) ids.push(id);
  }
  return { ids, invalid };
}

export const videoThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const videoLink = (id: string) => `https://youtu.be/${id}`;
/** Modo de privacidade do YouTube: sem cookies antes de o cliente dar play. */
export const videoEmbed = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&modestbranding=1`;
