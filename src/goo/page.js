// One lattice for the whole page. A line runs down the left edge of the text,
// one sits under the wordmark and one under the first line of the introduction.
// `mark` and `note` are the text's own boxes in page pixels.
const CELLS_PER_PAGE=54
const around=boxes=>({x0:Math.min(...boxes.map(b=>b.x0)),y0:Math.min(...boxes.map(b=>b.y0)),x1:Math.max(...boxes.map(b=>b.x1)),y1:Math.max(...boxes.map(b=>b.y1))})

export function survey({width,height,left,baseline,second,mark,note}){
  const drop=second-baseline,ideal=Math.sqrt(width*height/CELLS_PER_PAGE)
  const unit=drop/Math.max(1,Math.round(drop/ideal))
  const ox=left-unit*Math.max(1,Math.round(left/unit)),oy=baseline-unit*Math.max(0,Math.round(baseline/unit))
  const world=b=>({x0:(b.x0-ox)/unit,y0:(b.y0-oy)/unit,x1:(b.x1-ox)/unit,y1:(b.y1-oy)/unit})
  const page=world({x0:0,y0:0,x1:width,y1:height})
  const text=[...mark.map(world),around(note.map(world))]
  return {unit,ox,oy,page,text,columns:Math.max(5,Math.round(page.x1)+1),rows:Math.max(5,Math.round(page.y1)+1)}
}
