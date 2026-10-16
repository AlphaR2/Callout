/** a number that is never NaN or infinite: the fallback when it would be */
export const finite = (n: number, fallback: number) => (Number.isFinite(n) ? n : fallback);
