const fmt2 = new Intl.NumberFormat("uk-UA", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const fmt = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 });

export const num2 = (n: number) => fmt2.format(n);
export const num = (n: number) => fmt.format(n);
export const uah = (n: number) => `${fmt.format(n)} грн`;
export const uah2 = (n: number) => `${fmt2.format(n)} грн`;
