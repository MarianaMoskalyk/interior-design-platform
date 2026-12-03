/** Адреса сторінки перегляду на цьому самому сайті. */
export const shareUrl = (
  token: string,
  base = location.origin + location.pathname,
) => `${base}#/shared/${encodeURIComponent(token)}`;

export const isLocalHost = (host: string) =>
  /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/.test(host);
