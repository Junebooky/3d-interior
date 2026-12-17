import { Bath, FileText, Layers, Library, PaintRoller, Palette } from 'lucide-react'
import './finish-navigation.css'

const categories = [
  ['style','전체 스타일',Palette],
  ['wallpaper','벽지',Layers],
  ['bath','욕실',Bath],
  ['partial','부분 마감',PaintRoller],
  ['materials','내 자재',Library],
  ['sheet','마감 명세',FileText],
] as const
export type FinishCategory = (typeof categories)[number][0]
const bathCategories = [['wall','벽'],['floor','바닥'],['fixtures','설비'],['other','기타']] as const
export type BathCategory = (typeof bathCategories)[number][0]

export function FinishNavigation({category,bath,onCategory,onBath}:{
  category:FinishCategory; bath:BathCategory
  onCategory:(v:FinishCategory)=>void; onBath:(v:BathCategory)=>void
}) {
  return <div className="finish-navigation">
    <nav className="finish-categories" aria-label="마감 카테고리">
      {categories.map(([id,label,Icon])=><button type="button" key={id} aria-pressed={category===id} onClick={()=>onCategory(id)}><Icon aria-hidden="true"/><span>{label}</span></button>)}
    </nav>
    {category==='bath'&&<nav className="finish-bath-categories" aria-label="욕실 카테고리">
      {bathCategories.map(([id,label])=><button type="button" key={id} aria-pressed={bath===id} onClick={()=>onBath(id)}>{label}</button>)}
    </nav>}
  </div>
}
