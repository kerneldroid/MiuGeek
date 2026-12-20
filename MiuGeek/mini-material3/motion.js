function spring(ratio, k, duration) {
  const w = Math.sqrt(k),
    a = Math.sqrt(1 - ratio ** 2)
  return (
    'linear(' +
    Array.from({ length: 41 }, (_, i) => {
      const x = (w * duration * i) / 40
      return i === 40
        ? 1
        : +(1 - Math.exp(-ratio * x) * (a ? Math.cos(a * x) + (ratio / a) * Math.sin(a * x) : 1 + x)).toFixed(
            4,
          )
    }).join(',') +
    ')'
  )
}

export { spring }
