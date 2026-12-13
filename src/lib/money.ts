/** €10, €7.50 */
export const euros = (n: number) => `€${Number.isInteger(n) ? n : n.toFixed(2)}`
