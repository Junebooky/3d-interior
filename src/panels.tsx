import {clearance} from './arrange.ts'
import {DecorIcon} from './DecorIcon.tsx'
import {isDecor, type DecorKind} from './decor.ts'
import {AssetStudio} from './AssetStudio.tsx'
import type {Asset} from './assets.ts'
import { useState } from 'react'
import {
  ArrowUpRight,
  Check,
  Copy,
  RotateCw,
  Trash2,
  Upload,
  TriangleAlert,
  Sofa,
  BedDouble,
  Refrigerator,
  Table2,
  Armchair,
  PanelsTopLeft,
  Tv,
  Monitor,
  WashingMachine,
  AirVent,
  DoorClosed,
  Archive,
  RectangleHorizontal,
  Lamp,
  PanelLeftClose,
  SquareDashed,
  Box,
  Columns2,
  Speaker,
} from 'lucide-react'
import {
  chains,
  detail,
  masterClear,
  defaults,
  limits,
  doorNames,
  type BuiltIn,
  type BuiltInEdit,
  type BuiltInMode,
  type DoorWidths,
  type Config,
  type House,
} from './architecture.ts'
import { inspect, inside, supportHeight } from './checks.ts'
import {
  catalog,
  hasInteractiveModel,
  hasLampLight,
  hasLiftTop,
  hasSpeakerAudio,
  hasWardrobeDoors,
  hasWasherDoors,
  isFridge,
  isRug,
  itemZ,
  validUrl,
  type Item,
  type Kind,
} from './project.ts'
import { readModel, dispose } from './geometry.ts'
import { HomeIcon } from './home-icons.tsx'
export function Field({
  label,
  value,
  onChange,
  min = 1,
  max = 20000,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
}) {
  return (
    <label className="field">
      {label}
      <input
        type="number"
        aria-label={label}
        defaultValue={value}
        key={value}
        min={min}
        max={max}
        step="any"
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.currentTarget.value = String(value)
            e.currentTarget.blur()
          }
        }}
        onBlur={(e) => {
          const n = e.currentTarget.valueAsNumber
          if (Number.isFinite(n) && n >= min && n <= max && n !== value) onChange(n)
          else e.currentTarget.value = String(value)
        }}
      />
    </label>
  )
}
export function TextField({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (v: string) => void
}) {
  return (
    <label className="field">
      {label}
      <input
        aria-label={label}
        maxLength={4000}
        defaultValue={value}
        key={value}
        onBlur={(e) => {
          if (e.target.value !== value) change(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
export function Swatch({ name, value, set }: { name: string; value: string; set: (v: string) => void }) {
  return (
    <label className="line">
      {name}
      <input aria-label={name} type="color" value={value} onChange={(e) => set(e.target.value)} />
    </label>
  )
}
const iconMap: Record<Exclude<Kind,DecorKind>, typeof Box> = {
  sofa: Sofa,
  bed: BedDouble,
  fridge: Refrigerator,
  dining: Table2,
  chair: Armchair,
  frameDesk: PanelsTopLeft,
  desk: PanelsTopLeft,
  tv: Monitor,
  tvstand: Tv,
  washer: WashingMachine,
  dryer: AirVent,
  closet: DoorClosed,
  drawers: Archive,
  table: RectangleHorizontal,
  lamp: Lamp,
  curtain: PanelLeftClose,
  rug: SquareDashed,
  custom: Box,
  homeWardrobe1: DoorClosed,
  homeWardrobe2: Columns2,
  homeSofa: Sofa,
  homeFridge: Refrigerator,
  homeRecycleBin: Trash2,
  homeBed: BedDouble,
  homeGamingDesk: PanelsTopLeft,
  homeGamingMonitor: Monitor,
  homeWasherTower: WashingMachine,
  homeAirPurifier: AirVent,
  homeDishwasher: Archive,
  homeTv: Tv,
  homeTvStand: PanelsTopLeft,
  homeSpeaker: Speaker,
  homeShelf: Archive,
  homeMiniFridge: Refrigerator,
  homeLiftTable: RectangleHorizontal,
  homeUmbrellaStand: Box,
  homeFloorLamp: Lamp,
}
const furnitureCategories = ["화분·오브제","미술작품·거울","중문·파티션","소파","냉장고","침대","테이블·의자","책상·모니터","TV·오디오","옷장·수납장","세탁·건조","생활가전","조명","커튼·러그","생활용품","직접 만들기"] as const
type FurnitureCategory = (typeof furnitureCategories)[number]
export const categoryByKind: Record<Kind, FurnitureCategory> = {
  strelitzia:'화분·오브제', oliveTree:'화분·오브제', budVase:'화분·오브제', monstera:'화분·오브제', bonsaiPine:'화분·오브제',
  rubberTree:'화분·오브제', hangingPlanter:'화분·오브제', ceramicVaseSet:'화분·오브제',
  archPrint:'미술작품·거울', mistPrint:'미술작품·거울', haloMirror:'미술작품·거울', archMirror:'미술작품·거울', woodRelief:'미술작품·거울', wallClock:'미술작품·거울',
  entrySlider:'중문·파티션', oakScreen:'중문·파티션',
  phPendant:'조명', mushroomLamp:'조명', arcFloorLamp:'조명', wallSconce:'조명', linearPendant:'조명', pleatedLamp:'조명',
  chaiseSofa:'소파',
  boucleChair:'테이블·의자', rattanBench:'테이블·의자', travertineTable:'테이블·의자', islandStool:'테이블·의자', knitPouf:'테이블·의자',
  wishboneChair:'테이블·의자', velvetBench:'테이블·의자', roundDining:'테이블·의자', glassCoffeeTable:'테이블·의자', consoleDesk:'테이블·의자', trolleyCart:'테이블·의자',
  rattanCabinet:'옷장·수납장', magazineRack:'옷장·수납장', openBookshelf:'옷장·수납장', fireplaceConsole:'옷장·수납장',
  layeredRug:'커튼·러그',
  turntableStand:'TV·오디오',
  sofa: '소파',
  homeSofa: '소파',
  fridge: '냉장고',
  homeFridge: '냉장고',
  homeMiniFridge: '냉장고',
  bed: '침대',
  homeBed: '침대',
  dining: '테이블·의자',
  chair: '테이블·의자',
  table: '테이블·의자',
  homeLiftTable: '테이블·의자',
  frameDesk: '책상·모니터',
  desk: '책상·모니터',
  homeGamingDesk: '책상·모니터',
  homeGamingMonitor: '책상·모니터',
  tv: 'TV·오디오',
  tvstand: 'TV·오디오',
  homeTv: 'TV·오디오',
  homeTvStand: 'TV·오디오',
  homeSpeaker: 'TV·오디오',
  closet: '옷장·수납장',
  drawers: '옷장·수납장',
  homeWardrobe1: '옷장·수납장',
  homeWardrobe2: '옷장·수납장',
  homeShelf: '옷장·수납장',
  washer: '세탁·건조',
  dryer: '세탁·건조',
  homeWasherTower: '세탁·건조',
  homeDishwasher: '생활가전',
  homeAirPurifier: '생활가전',
  lamp: '조명',
  homeFloorLamp: '조명',
  curtain: '커튼·러그',
  rug: '커튼·러그',
  homeRecycleBin: '생활용품',
  homeUmbrellaStand: '생활용품',
  custom: '직접 만들기',
}

export function Library({ add,assets,save,place }: { add: (k: Kind) => void;assets:Asset[];save:(a:Asset[])=>void;place:(a:Asset,register?:boolean)=>void }) {
  const [query, search] = useState('')
  const [category, setCategory] = useState<FurnitureCategory | ''>('')
  const needle = query.trim().toLocaleLowerCase('ko-KR')
  const searchable = (value: string) => value.toLocaleLowerCase('ko-KR').replace(/\s/g, '')
  const matched = catalog.filter(([k, name]) =>
    (!category || categoryByKind[k] === category) &&
    searchable(name + ' ' + categoryByKind[k] + (isDecor(k) ? ' 소품 인테리어 ' + ({
      strelitzia:'식물 플랜테리어', oliveTree:'식물 플랜테리어', budVase:'꽃병',
      monstera:'식물 플랜테리어 화초', bonsaiPine:'식물 플랜테리어 분재 소나무',
      rubberTree:'식물 플랜테리어 고무나무 멜라니 도자기화분 화초',
      hangingPlanter:'식물 플랜테리어 행잉화분 아이비 덩굴 공중식물',
      ceramicVaseSet:'화병 도자기 오브제 트레이 꽃병세트',
      archPrint:'그림 아트 포스터', mistPrint:'그림 아트 포스터', haloMirror:'미러 벽거울',
      archMirror:'전신거울 스탠딩미러', woodRelief:'그림 아트 우드액자',
      wallClock:'벽시계 시계 브라스 월클락',
      entrySlider:'현관 유리문 슬라이딩', oakScreen:'가벽 칸막이',
      phPendant:'천장등 식탁등 펜던트등', mushroomLamp:'단스탠드 무드등 협탁조명',
      arcFloorLamp:'장스탠드 플로어스탠드 거실조명', wallSconce:'벽등 브라켓 무드조명',
      linearPendant:'식탁등 라인조명 바펜던트 천장조명', pleatedLamp:'단스탠드 플리츠램프 세라믹스탠드 무드등',
      chaiseSofa:'데이베드 카우치 모듈소파 라운지소파 패브릭소파',
      boucleChair:'1인용소파 라운지체어 안락의자', rattanBench:'벤치 라탄 긴의자',
      travertineTable:'사이드테이블 협탁 보조테이블 대리석', islandStool:'바체어 바스툴 홈바의자',
      knitPouf:'스툴 오토만 발받침 좌식', rattanCabinet:'수납장 거실장 라탄장 협탁',
      wishboneChair:'식탁의자 원목의자 위시본체어 카페의자', velvetBench:'수납벤치 벨벳스툴 현관벤치 침대벤치',
      roundDining:'원형식탁 카페테이블 세라믹식탁 티테이블', glassCoffeeTable:'유리테이블 모듈테이블 소파테이블 크롬테이블',
      consoleDesk:'콘솔테이블 화장대 복도콘솔 슬림테이블', openBookshelf:'책장 북선반 오픈선반 장식선반',
      trolleyCart:'트롤리 홈바카트 이동식선반 사이드카트',
      layeredRug:'원형러그 오가닉러그 발매트 거실러그 카페트',
      fireplaceConsole:'벽난로 맨틀피스 벽난로콘솔 불멍 장식장',
      magazineRack:'북선반 잡지꽂이 책꽂이', turntableStand:'LP장 레코드 턴테이블 오디오장'
    })[k] : '')).includes(searchable(needle)),
  )
  const visible=(a:Asset)=>(!category||categoryByKind[a.kind]===category)&&searchable(a.name+a.brand+categoryByKind[a.kind]).includes(searchable(needle))
  const homeItems = matched.filter(([k]) => k.startsWith('home'))
  const decorItems = matched.filter(([k]) => isDecor(k))
  const baseItems = matched.filter(([k]) => !k.startsWith('home') && !isDecor(k))
  const renderGrid = (list: typeof matched, className: string, title: string) => (
    <div className="catalogCollection" role="group" aria-label={title}>
      <h3 className="catalogTitle">{title}<small>{list.length}개</small></h3>
      <div className={className}>
        {furnitureCategories.map((name) => {
          const group = list.filter(([k]) => categoryByKind[k] === name)
          if (!group.length) return null
          return (
            <div className="catalogGroup" key={name} role="group" aria-label={name}>
              <h4 className="catalogGroupTitle">{name}</h4>
              <div className="catalogGroupGrid">
                {group.map(([k, name, w, d, , color]) => {
                  const Icon = isDecor(k) ? Box : iconMap[k]
                  return (
                    <button
                      key={k}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', k)
                        e.dataTransfer.effectAllowed = 'copy'
                      }}
                      onClick={() => add(k)}
                    >
                      {isDecor(k) ? <DecorIcon kind={k} color={color}/> : k.startsWith('home') ? <HomeIcon kind={k} /> : <Icon size={28} strokeWidth={1.45} />}
                      <b>{name}</b>
                      <small>{w} × {d}</small>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
  return (
    <>
      <p>눌러서 추가하거나 원하는 곳에 끌어 놓으세요.</p>
      <div className="catalogFilters">
        <input
          type="search"
          aria-label="가구 검색"
          placeholder="가구 검색"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="가구 종류"
          value={category}
          onChange={(e) => setCategory(e.target.value as FurnitureCategory | '')}
        >
          <option value="">전체 종류</option>
          {furnitureCategories.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      <AssetStudio assets={assets} save={save} place={place} visible={visible}/>
      {decorItems.length > 0 && renderGrid(decorItems, 'decor-catalog', '인테리어 소품')}
      {homeItems.length > 0 && renderGrid(homeItems, 'home-catalog', '우리집 가구')}
      {baseItems.length > 0 && renderGrid(baseItems, 'catalog', '기본 가구')}
      {matched.length === 0 && !assets.some(visible) && (
        <div className="catalogEmpty" role="status">
          <p>해당하는 가구가 없어요.</p>
          <button onClick={() => { search(''); setCategory('') }}>전체 가구 보기</button>
        </div>
      )}
    </>
  )
}
export function Architecture({
  group,
  highlight,
  house,
  save,
}: {
  house: House
  group: string
  highlight: (group: string) => void
  save: (v: Config, w: DoorWidths) => void
}) {
  const [c, edit] = useState(house.config)
  const [widthsByDoor, setDoors] = useState(house.widths)
  const keys = Object.keys(limits) as (keyof Config)[]
  const widths = [
    c.west - (c.outside + c.inside) / 2,
    c.east - c.inside,
    c.living - c.inside,
    masterClear(c),
  ]
  return (
    <>
      <h3>56A 확장형 · 상세 치수</h3>
      <p>공간을 선택하면 현재 적용된 길이를 평면에서 볼 수 있어요. 단위는 mm예요.</p>
      <div className="columns two detailGroups">
        {['거실', '안방 · 드레스룸', '침실 · 발코니', '주방 · 욕실'].map((name) => (
          <button
            key={name}
            aria-pressed={group === name}
            onClick={() => highlight(group === name ? '' : name)}
          >
            {name}
          </button>
        ))}
      </div>
      {group && (
        <div className="dimensionList">
          {house.dimensions
            .filter((d) => d.group === group)
            .map((d) => (
              <div className="line" key={d.name}>
                {d.name}
                <b>{d.mm.toLocaleString('ko-KR')}</b>
              </div>
            ))}
          {group === '거실' && (
            <p>
              소파 벽은 걸레받이 {detail.living.base} 위로 {house.config.height - detail.living.base},
              아트월은 걸레받이 없이 높이 {house.config.height}예요.
            </p>
          )}
          {group === '안방 · 드레스룸' && (
            <p>
              안방은 도면의 침실 1이에요. 창 쪽 합계 3,350을 기준으로 삼고 수납장 쪽은 80 들어간 것으로
              추정했어요.
            </p>
          )}
          {group === '침실 · 발코니' && (
            <p>앱의 침실 1과 2는 도면의 침실 2와 3이에요. 창과 문은 틀을 포함한 구간이에요.</p>
          )}
          {group === '주방 · 욕실' && (
            <p>냉장고장 높이 {detail.kitchen.height} · 1,000과 800은 나란한 두 구간으로 해석했어요.</p>
          )}
        </div>
      )}
      <p>벽 두께와 창틀은 추정값이에요. 변경은 모든 시안에 적용돼요.</p>
      <details>
        <summary>도면의 위아래 기준 폭</summary>
        {(
          [
            ['상단', chains.north],
            ['하단', chains.south],
          ] as const
        ).map(([name, chain]) => (
          <p key={name}>
            {name} · {(house.mirrored ? [...chain].reverse() : chain).join(' + ')} ={' '}
            {chain.reduce((a, b) => a + b, 0).toLocaleString('ko-KR')} mm
          </p>
        ))}
        <p>
          도면에서 두 합계가 610 mm 달라요. 가로 기준은 하단을 따르고 벽과 창은 상세 치수를 우선했어요.
        </p>
      </details>
      <section>
        <h3>실측한 안쪽 폭 · mm</h3>
        <p>
          양쪽 벽의 안쪽 면 사이를 재서 입력하세요. 안방은 창 쪽을 기준으로 해요. 아래 기준 폭도 함께
          바뀌어요.
        </p>
        <div className="columns two">
          {(['west', 'east', 'living', 'master'] as const).map((k, i) => (
            <Field
              key={k}
              label={['침실 1', '침실 2', '거실', '안방'][i] + ' 안쪽'}
              value={widths[i]}
              onChange={(v) => {
                const next = Math.round(v + c[k] - widths[i])
                edit({
                  ...c,
                  [k]: next,
                  ...(k === 'living' ? { kitchen: c.kitchen + next - c.living } : {}),
                })
              }}
            />
          ))}
        </div>
      </section>
      <section>
        <h3>기준 치수와 높이 · mm</h3>
        <div className="columns two">
          {keys.map((k) => {
            const [name, min, max] = limits[k]
            return (
              <div key={k}>
                <Field
                  label={name}
                  value={c[k]}
                  min={min}
                  max={max}
                  onChange={(v) => edit({ ...c, [k]: v })}
                />
                <small>
                  {c[k] !== defaults[k] ? '직접 변경' : keys.indexOf(k) < 11 ? '도면 표기' : '추정값'} ·{' '}
                  {min}~{max}
                </small>
              </div>
            )
          })}
        </div>
      </section>
      <section>
        <h3>문틀 사이 폭 · mm</h3>
        <p>경첩 위치는 고정돼요. 직접 입력한 문은 방 크기를 바꿔도 폭을 유지해요.</p>
        <div className="columns two">
          {house.doors.map((d) => (
            <div key={d.id}>
              <Field
                label={doorNames[d.id] + ' 문'}
                value={widthsByDoor[d.id] ?? Math.round(d.r - 40)}
                min={400}
                max={1250}
                onChange={(v) => setDoors({ ...widthsByDoor, [d.id]: v })}
              />
              <small>{widthsByDoor[d.id] ? '직접 변경' : '추정값'}</small>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h3>모델 안쪽 폭 · mm</h3>
        {widths.map((v, i) => (
          <div className="line" key={i}>
            {['침실 1', '침실 2', '거실', '안방'][i]}
            <b>{v}</b>
          </div>
        ))}
        <p>가장 긴 벽 구간을 기준으로 계산해요. 걸레받이와 창틀, 시공 오차는 현장에서 확인하세요.</p>
      </section>
      <div className="actions sticky">
        <button
          onClick={() => {
            edit(defaults)
            setDoors({})
          }}
        >
          기본값
        </button>
        <button className="primary" onClick={() => save(c, widthsByDoor)}>
          치수 적용
        </button>
      </div>
    </>
  )
}
async function toData(file: File) {
  if (file.size > 12 * 1024 * 1024) throw Error('12 MB 이하 파일을 선택해 주세요.')
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}
export function Detail({
  locked,combined,
  f,
  items,
  house,
  update,
  copy,
  remove,
  alert,
  fridgeOpen,
  toggleFridge,
}: {
  locked:boolean
  combined:boolean
  f: Item
  items: Item[]
  house: House
  update: (v: Partial<Item>) => void
  copy: () => void
  remove: () => void
  alert: (m: string) => void
  fridgeOpen?: boolean
  toggleFridge?: () => void
}) {
  const { issues, gaps } = inspect(f, items, house)
  const [side,setSide]=useState(-1)
  const dirs=['왼쪽','오른쪽','뒤','앞']
  const center = () => {
    const d = (gaps[1] - gaps[0]) / 2,
      a = (f.a * Math.PI) / 180
    update({
      x: Math.round((f.x + d * Math.cos(a)) * 100) / 100,
      y: Math.round((f.y + d * Math.sin(a)) * 100) / 100,
    })
  }
  const room = house.rooms.find((r) => inside(f, r))
  const fields = (list: [keyof Item, string][], min = 0, max = 20000) => (
    <div className={'columns ' + (list.length % 3 === 0 ? 'three' : 'two')}>
      {list.map(([key, label]) => (
        <Field
          key={key}
          label={label}
          value={f[key] as number}
          min={min}
          max={max}
          onChange={(v) => update({ [key]: v })}
        />
      ))}
    </div>
  )
  const importAsset = async (file: File, model: boolean) => {
    try {
      const data = await toData(file)
      if (!model) {
        if (!/^data:image\/(jpeg|webp|png);/.test(data))
          throw Error('PNG, JPG 또는 WebP 파일을 선택해 주세요.')
        update({ image: data })
        return
      }
      const src = data.replace(/^data:.*?;base64,/, 'data:application/octet-stream;base64,')
      const { scene, size } = await readModel(src)
      dispose(scene)
      update({ model: src })
      alert('모델 불러옴 · 원본 폭 ' + Math.round(size.x * 1000) + ' mm')
    } catch (e) {
      alert(e instanceof Error ? e.message : '파일을 읽지 못했어요.')
    }
  }
  return (
    <>
      <div className="line">
        <b>{room?.name ?? '도면 밖'}</b>
        <small>단위 mm</small>
      </div>
      <div className={'result ' + (issues.length ? 'warn' : '')} role="status">
        {issues.length ? <TriangleAlert /> : <Check />}
        <div>{issues.length ? issues.map((x) => <div key={x}>{x}</div>) : '모델상 간섭 없음'}</div>
      </div>
      {f.product&&<p>제품 v{f.product.version} · 가로 {f.product.sources.w} / 깊이 {f.product.sources.d} / 높이 {f.product.sources.h}</p>}
      {isFridge(f.kind) && (
        <div className="dimensionList">
          <b>냉장고장과 제품 비교 · mm</b>
          <p>
            도면상 한 칸을 기준으로 제품의 설치 여유를 포함해 비교해요. 위치와 회전은 별도로 확인하세요.
          </p>
          {(
            [
              ['가로', detail.kitchen.fridge, f.w + 2 * f.side],
              ['깊이', detail.kitchen.depth, f.d + f.back],
              ['높이', detail.kitchen.height, f.h + f.top],
            ] as const
          ).map(([label, size, used]) => (
            <div className="line" key={label}>
              {label} {size}
              <b className={used > size ? 'shortfall' : ''}>
                {Math.abs(size - used)} {used <= size ? '여유' : label === '깊이' ? '돌출' : '초과'}
              </b>
            </div>
          ))}
        </div>
      )}
      <TextField label="제품명" value={f.name} change={(v) => update({ name: v.trim() || f.name })} />
      <fieldset className="positionFields" disabled={locked}>
      {fields(
        [
          ['w', '가로'],
          ['d', '깊이'],
          ['h', '높이'],
        ],
        1,
      )}
      {fields(
        [
          ['x', '중심 X'],
          ['y', '중심 Y'],
          ['a', '회전 °'],
        ],
        -30000,
        30000,
      )}
      {!isRug(f.kind) && (() => {
        const z = itemZ(f)
        const maxZ = Math.max(0, house.config.height - f.h)
        const supportZ = supportHeight(f, items, house)
        return (
          <div className="elevatePanel">
            <Field
              label="바닥 거리"
              value={z}
              min={0}
              max={maxZ}
              onChange={(v) => update({ z: Math.round(v) || undefined })}
            />
            <div className="actions">
              <button
                type="button"
                disabled={z <= 0}
                onClick={() => update({ z: Math.max(0, z - 100) || undefined })}
              >
                -100
              </button>
              <button
                type="button"
                disabled={z >= maxZ}
                onClick={() => update({ z: Math.min(maxZ, z + 100) || undefined })}
              >
                +100
              </button>
              {supportZ > 0 && z !== supportZ ? (
                <button type="button" onClick={() => update({ z: supportZ })}>
                  위에 올리기 ({supportZ})
                </button>
              ) : (
                z > 0 && (
                  <button type="button" onClick={() => update({ z: undefined })}>
                    바닥 (0)
                  </button>
                )
              )}
            </div>
          </div>
        )
      })()}
      </fieldset>
      <div className="actions">
        <button disabled={locked} onClick={() => update({ a: (f.a + 90) % 360 })}>
          <RotateCw />
          90°
        </button>
        <button onClick={copy}>
          <Copy />
          복제
        </button>
        <button disabled={locked} onClick={remove}>
          <Trash2 />
          삭제
        </button>
      </div>
      {hasInteractiveModel(f.kind) && toggleFridge && (
        <button className="wide" onClick={toggleFridge}>
          {hasLiftTop(f.kind)
            ? fridgeOpen
              ? '상판 내리기'
              : '상판 올리기'
            : hasLampLight(f.kind)
              ? fridgeOpen
                ? '간접조명 끄기'
                : '간접조명 켜기'
              : hasSpeakerAudio(f.kind)
                ? fridgeOpen
                  ? '음악 정지'
                  : '음악 재생'
                : hasWardrobeDoors(f.kind)
                ? fridgeOpen
                  ? '옷장 문 닫기'
                  : '옷장 문 열기'
                : hasWasherDoors(f.kind)
                  ? fridgeOpen
                    ? '세탁기·건조기 문 닫기'
                    : '세탁기·건조기 문 열기'
                  : fridgeOpen
                    ? '냉장고 문 닫기'
                    : '냉장고 문 열기'}
        </button>
      )}
      <section>
        <h3>방향별 여유 · mm</h3>
        <div className="gaps">
          {gaps.map((v, i) => (
            <div key={i}>
              <small>{dirs[i]}</small>
              {side === i && !locked && !combined ? (
                <input
                  autoFocus
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={v}
                  aria-label={dirs[i] + ' 간격'}
                  onFocus={(e) => e.target.select()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') {
                      e.currentTarget.value = String(v)
                      e.currentTarget.blur()
                    }
                  }}
                  onBlur={(e) => {
                    setSide(-1)
                    const mm = e.target.valueAsNumber
                    if (mm === v) return
                    const pos = clearance(f, items, house, i, mm)
                    if (!pos) return alert('간격을 확인하세요. 반대편 공간 안에서 정수 mm로 입력해 주세요.')
                    update(pos)
                  }}
                />
              ) : (
                <button
                  disabled={locked || combined || !Number.isFinite(v)}
                  aria-label={dirs[i] + ' 간격 수정'}
                  onClick={() => setSide(i)}
                >
                  <b>{Number.isFinite(v) ? v.toLocaleString() : '—'}</b>
                </button>
              )}
            </div>
          ))}
        </div>
        <p>
          삼각형이 가구 앞쪽이에요.{' '}
          {combined
            ? '간격을 수정하려면 단일 가구를 선택하세요.'
            : '숫자를 눌러 첫 장애물까지의 거리를 바꿔요.'}
        </p>
        <button
          className="wide"
          disabled={combined || locked || !Number.isFinite(gaps[0] + gaps[1]) || gaps[0] + gaps[1] < 1}
          onClick={center}
        >
          좌우 여유 같게 맞추기
        </button>
      </section>
      <section>
        <h3>제품별 설치 여유 · mm</h3>
        {fields(
          [
            ['side', '양옆 각각'],
            ['back', '뒤쪽'],
            ['front', '앞쪽'],
            ['top', '위쪽'],
            ['open', isFridge(f.kind) ? '양문 반경' : '개폐 깊이'],
          ],
          0,
          10000,
        )}
        <p>
          0은 검사할 여유를 지정하지 않은 값이에요.{' '}
          {isFridge(f.kind) ? '양문이 각각 90° 열리는 것으로 계산해요. ' : ''}제품 설명서의 필요
          공간을 입력하세요.
        </p>
      </section>
      <section className="itemFinish">
        <h3>마감</h3>
        <Swatch name="색상" value={f.color} set={(color) => update({ color })} />
        {isDecor(f.kind) ? <p>소품은 부위별 재질을 유지해요. 색상은 화기, 프레임, 루버 또는 작품의 포인트 색에 적용돼요.</p> : <div className="actions">
          {['패브릭', '가죽', '우드', '금속'].map((material) => (
            <button
              key={material}
              className={f.material === material ? 'on' : ''}
              onClick={() => update({ material })}
            >
              {material}
            </button>
          ))}
        </div>}
      </section>
      <details>
        <summary>제품 정보와 3D 파일</summary>
        <TextField label="브랜드" value={f.brand} change={(brand) => update({ brand })} />
        <Field
          label="가격 (원)"
          value={f.price}
          min={0}
          max={1e13}
          onChange={(price) => update({ price })}
        />
        <TextField label="구매 링크" value={f.url} change={(url) => update({ url })} />
        {validUrl(f.url) && (
          <a href={f.url} target="_blank" rel="noopener noreferrer">
            제품 보기 <ArrowUpRight size={13} />
          </a>
        )}
        {f.image && <img className="photo" src={f.image} alt="등록한 제품" />}
        {['제품 사진', 'GLB · glTF'].map((t, i) => (
          <label key={t} className="upload">
            <Upload />
            {t}
            <input
              type="file"
              hidden
              accept={i ? '.glb,.gltf' : 'image/png,image/jpeg,image/webp'}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void importAsset(file, !!i)
                e.target.value = ''
              }}
            />
          </label>
        ))}
        {f.model && <button onClick={() => update({ model: undefined })}>기본 모델 복원</button>}
        <p>
          12 MB 이하, 모든 자료가 내장된 파일만 지원해요. 외부 모델은 원본 비율과 마감을 유지하며 입력한
          치수 안에 맞춰져요. 간섭은 입력한 외곽 치수를 기준으로 확인해요.
        </p>
      </details>
    </>
  )
}
export function BuiltInDetail({
  b,
  house,
  update,
  reset,
}: {
  b: BuiltIn
  house: House
  update: (v: Partial<BuiltInEdit>) => void
  reset: () => void
}) {
  const room = house.rooms.find((r) => inside(b, r))
  const partition = b.kind === 'partition'
  return (
    <>
      <div className="line">
        <b>{room?.name ?? '경계'}</b>
        <small>{partition ? '유리벽 · 가벽' : '기존 설비'} · mm</small>
      </div>
      {partition && (
        <section>
          <h3>형태</h3>
          <div className="actions">
            {(
              [
                ['glass', '유리벽'],
                ['wall', '일반 벽'],
                ['open', '철거 · 개방'],
              ] as [BuiltInMode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                className={b.mode === m ? 'on' : ''}
                onClick={() => update({ mode: m, hidden: m === 'open' })}
              >
                {label}
              </button>
            ))}
          </div>
          {b.mode === 'open' && <p>현재 철거 · 개방 상태예요. 위 버튼으로 다시 세울 수 있어요.</p>}
        </section>
      )}
      <TextField label="이름" value={b.name} change={(v) => update({ name: v.trim() || b.name })} />
      {partition ? (
        <div className="columns three">
          <Field
            label="길이"
            value={Math.round(b.axis === 'h' ? b.w : b.d)}
            min={200}
            max={10000}
            onChange={(v) => update({ w: v })}
          />
          <Field
            label="두께"
            value={Math.round(b.axis === 'h' ? b.d : b.w)}
            min={20}
            max={600}
            onChange={(v) => update({ d: v })}
          />
          <Field
            label="높이"
            value={Math.round(b.h)}
            min={200}
            max={house.config.height}
            onChange={(v) => update({ h: v })}
          />
        </div>
      ) : (
        <div className="columns three">
          <Field label="가로" value={Math.round(b.w)} min={20} max={20000} onChange={(v) => update({ w: v })} />
          <Field label="깊이" value={Math.round(b.d)} min={20} max={20000} onChange={(v) => update({ d: v })} />
          <Field label="높이" value={Math.round(b.h)} min={50} max={20000} onChange={(v) => update({ h: v })} />
        </div>
      )}
      <div className={'columns ' + (partition ? 'two' : 'three')}>
        <Field
          label="중심 X"
          value={Math.round(b.x)}
          min={-30000}
          max={30000}
          onChange={(v) => update({ dx: Math.round(v - b.baseX) })}
        />
        <Field
          label="중심 Y"
          value={Math.round(b.y)}
          min={-30000}
          max={30000}
          onChange={(v) => update({ dy: Math.round(v - b.baseY) })}
        />
        {!partition && (
          <Field
            label="회전 °"
            value={Math.round(b.a)}
            min={-30000}
            max={30000}
            onChange={(v) => update({ a: v })}
          />
        )}
      </div>
      {!partition && (
        <div className="actions">
          <button onClick={() => update({ a: ((Math.round(b.a) + 90) % 360 + 360) % 360 })}>
            <RotateCw />
            90°
          </button>
          <button className={b.hidden ? 'on' : ''} onClick={() => update({ hidden: !b.hidden })}>
            {b.hidden ? '다시 표시' : '숨기기'}
          </button>
        </div>
      )}
      <section className="itemFinish">
        <h3>마감</h3>
        <Swatch name="색상" value={b.color} set={(color) => update({ color })} />
      </section>
      <button className="wide" disabled={!b.edited} onClick={reset}>
        원래대로
      </button>
    </>
  )
}
