import type { Sample, Target } from './samples.ts'
// Product codes and nominal sizes are from the linked catalogues. Colours are illustrative.
type Product = Omit<Sample, 'id' | 'rate' | 'image'>
const paper = (name: string, sku: string, number: number, color: string): Product => ({
  target: 'paper',
  name: 'LX 디아망 ' + name,
  sku,
  color,
  size: '600x600',
  url: 'https://www.lxzin.com/zin/product/' + number,
})
const tile = (target: Exclude<Target, 'paper'>, sku: string, color: string): Product => ({
  target,
  name: target === 'wall' ? '대림바스 벽 타일' : '대림바스 포세린',
  sku,
  color,
  size: target === 'wall' ? '300x600' : '600x600',
  url:
    target === 'wall'
      ? 'https://www.daelimbath.com/upload/down/2025_bk_bath_catalog_2.pdf#page=42'
      : 'https://www.daelimbath.com/upload/down/2025_bk_bath_catalog.pdf#page=44',
})
export const materialCatalog = [
  paper('회벽 화이트', 'PR002-01', 11441, '#f3f2ed'),
  paper('회벽 크림 화이트', 'PR002-12', 102540, '#f4eee0'),
  paper('모던회벽 화이트', 'PR028-01', 13396, '#ecece8'),
  paper('회벽 퓨어화이트', 'PR002-10', 100709, '#fafaf8'),
  paper('내추럴회벽 크림 화이트', 'PR031-02', 100691, '#eee6d6'),
  paper('내추럴회벽 화이트', 'PR031-01', 100690, '#efefe8'),
  paper('러스틱 회벽 화이트', 'PR033-01', 100702, '#ebe9e3'),
  tile('wall', 'TW0130(BM-3)', '#ebeae6'),
  tile('wall', 'OZ824', '#c3c2bd'),
  tile('wall', 'OZ856', '#eee5e3'),
  tile('wall', 'OZ881', '#e4e4df'),
  tile('floor', 'TH0001', '#c3bdb4'),
  tile('floor', 'TH0003', '#c7c9c9'),
  tile('floor', 'TH0004', '#eae1d1'),
  tile('floor', 'TH0182', '#c5c6c4'),
]
