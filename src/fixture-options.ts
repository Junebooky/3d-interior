export const fixtureOptions = {
  basin: { standard: '기본 세면대', floating: '벽걸이 세면대', oak: '오크 서랍장' },
  wc: { standard: '기본 양변기', compact: '로우탱크', suspended: '벽걸이 양변기' },
  tub: { standard: '기본 욕조', stone: '스톤 욕조', oak: '오크 패널 욕조' },
  tap: { standard: '기본 수전', round: '원형 수전', square: '사각 수전' },
  shower: { standard: '샤워기 없음', round: '원형 레인샤워', square: '사각 레인샤워' },
  mirror: { standard: '기본 거울장', oak: '오크 프레임', dark: '블랙 프레임' },
} as const
export type FixtureKey = keyof typeof fixtureOptions
export type Fixtures = { [K in FixtureKey]?: keyof (typeof fixtureOptions)[K] }
export const fixtureTitles: Record<FixtureKey, string> = {
  basin: '세면대',
  wc: '변기',
  tub: '욕조 · 공용만',
  tap: '수전 형태',
  shower: '샤워기',
  mirror: '거울장',
}
export const fixtureKeys = Object.keys(fixtureOptions) as FixtureKey[]
export function validFixtures(v: unknown) {
  return (
    !!v &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    Object.entries(v).every(
      ([k, value]) =>
        Object.hasOwn(fixtureOptions, k) &&
        typeof value === 'string' &&
        Object.hasOwn(fixtureOptions[k as FixtureKey], value),
    )
  )
}
export function fixtureName(k: FixtureKey, v?: Fixtures) {
  const labels: Record<string, string> = fixtureOptions[k]
  return labels[v?.[k] ?? 'standard']
}
