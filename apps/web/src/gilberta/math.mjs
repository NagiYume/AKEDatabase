export const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value))
export const mix = (from, to, t) => from + (to - from) * t

export function ramp(value, start = 0, end = 1) {
    const t = clamp((value - start) / (end - start))
    return t * t * (3 - 2 * t)
}
