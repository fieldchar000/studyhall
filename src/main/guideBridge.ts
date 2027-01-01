// Added to one of your HTML guides when it's opened in the Guides page: it tells Armillary what you've highlighted and
// (when asked) which part you're reading, so the chat beside it knows. The guide keeps its own sealed page: this only
// sends text out, to the window that holds it.
export const GUIDE_BRIDGE = `<script>(function(){
if(window.parent===window)return
var post=function(m){m.sh='guide';window.parent.postMessage(m,'*')}
var clean=function(s){return String(s||'').replace(/[ \\t\\u00a0]+/g,' ').replace(/\\n\\s*\\n+/g,'\\n').trim()}
var last=''
function sel(){
  var s=window.getSelection(),t=clean(s&&s.toString()).slice(0,4000)
  if(t===last)return
  last=t
  var r=t&&s.rangeCount?s.getRangeAt(0).getBoundingClientRect():null
  post({kind:'sel',text:t,rect:r?{x:r.left,y:r.top,w:r.width,h:r.height}:null})
}
document.addEventListener('mouseup',function(){setTimeout(sel,10)})
document.addEventListener('keyup',function(e){if(e.shiftKey||e.key==='Escape')sel()})
document.addEventListener('scroll',function(){if(last)post({kind:'move'})},true)
document.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&(e.key==='j'||e.key==='b')){e.preventDefault();post({kind:'key',key:e.key})}},true)
function shown(el){var r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>-200&&r.top<innerHeight+400}
function where(){
  var hs=[].slice.call(document.querySelectorAll('h1,h2,h3,h4')).filter(function(h){var r=h.getBoundingClientRect();return r.width>0&&clean(h.innerText)})
  var above=hs.filter(function(h){return h.getBoundingClientRect().top<innerHeight*0.45}),h=above[above.length-1]||hs[0]
  return h?clean(h.innerText).slice(0,120):''
}
function text(){
  var root=document.querySelector('main')||document.body,out=[],n=0
  var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),x,p=null
  while((x=w.nextNode())&&n<9000){
    var e=x.parentElement,t=clean(x.nodeValue)
    if(!t||!e||/^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.tagName)||!shown(e))continue
    var b=e.closest('p,li,td,th,h1,h2,h3,h4,h5,div,section')
    out.push((b!==p&&out.length?'\\n':' ')+t);n+=t.length;p=b
  }
  return clean(out.join(''))
}
window.addEventListener('message',function(e){
  if(e.source!==window.parent||!e.data||e.data.sh!=='studyhall')return
  if(e.data.ask==='context')post({kind:'context',id:e.data.id,title:document.title,section:where(),text:text(),selection:last})
})
post({kind:'ready',title:document.title})
})()</script>`
/** The guide's page with the bridge at the end of it. */
export function withBridge(html: string): string {
  const i = html.toLowerCase().lastIndexOf('</body>')
  return i < 0 ? html + GUIDE_BRIDGE : html.slice(0, i) + GUIDE_BRIDGE + html.slice(i)
}
