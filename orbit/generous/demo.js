import animation from './slider-demo.webp'
import still from './slider-still.webp'

const image=document.querySelector('#slider'),button=document.querySelector('#play')
let playing=false
button.hidden=false
button.onclick=()=>{
  playing=!playing
  image.src=playing?animation:still
  button.textContent=playing?'Stop demo':'Play demo'
}

const film=document.querySelector('.film-play')
film.addEventListener('click',event=>{
  if(event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return
  event.preventDefault()
  const player=document.createElement('iframe')
  player.title='Generous launch film'
  player.allow='autoplay; fullscreen; picture-in-picture; encrypted-media'
  player.allowFullscreen=true
  player.src='https://player.vimeo.com/video/75027236?autoplay=1&playsinline=1&dnt=1'
  film.replaceWith(player)
  player.focus()
})

if('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches){
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting)continue
      target.classList.replace('entering','entered')
      observer.unobserve(target)
    }
  },{threshold:0})
  for(const item of document.querySelectorAll('.home,.lead > *,figure,.story > *,.gallery > h2,.source,.results > *')){
    item.classList.add('entering')
    observer.observe(item)
  }
}
