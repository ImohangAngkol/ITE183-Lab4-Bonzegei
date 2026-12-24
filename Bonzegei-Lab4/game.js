const $=s=>document.querySelector(s)
const canvas=$('canvas'), gl=canvas.getContext('webgl',{antialias:true})
const form=$('form'), notice=$('#notice')
function message(s){
  notice.hidden=!s
  notice.textContent=s
}
if(!gl){
  form.hidden=true
  message('WebGL unavailable. Enable hardware acceleration and reload.')
  throw Error('WebGL unavailable')
}
const program=gl.createProgram()
function shader(type,source){
  const s=gl.createShader(type)
  gl.shaderSource(s,source)
  gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
}
shader(gl.VERTEX_SHADER,'attribute vec2 pos; attribute vec4 tint; varying lowp vec4 c; void main(){c=tint;gl_Position=vec4(pos.x/480.-1.,1.-pos.y/270.,0.,1.);}')
shader(gl.FRAGMENT_SHADER,'precision mediump float; varying lowp vec4 c; void main(){gl_FragColor=c;}')
gl.linkProgram(program)
gl.useProgram(program)
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
for(const [name,size,offset] of [['pos',2,0],['tint',4,8]]){
  const a=gl.getAttribLocation(program,name)
  gl.enableVertexAttribArray(a)
  gl.vertexAttribPointer(a,size,gl.FLOAT,false,24,offset)
}
gl.enable(gl.BLEND)
gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
gl.clearColor(.035,.055,.135,1)
let vertices=[]
function tri(hex,x,y,u,v,w,z,alpha=1){
  const n=parseInt(hex.slice(1),16)
  const c=[(n>>16)/255,((n>>8)&255)/255,(n&255)/255,alpha]
  vertices.push(x,y,...c,u,v,...c,w,z,...c)
}
function disk(x,y,r,c,a){
  for(let i=0;i<32;i++){
    const t=i*Math.PI/16,s=(i+1)*Math.PI/16
    tri(c,x,y,x+r*Math.cos(t),y+r*Math.sin(t),x+r*Math.cos(s),y+r*Math.sin(s),a)
  }
}
disk(160,410,390,'#524fff',.09)
disk(820,70,300,'#00ceda',.07)
for(let i=0;i<420;i++){
  const x=Math.random()*960,y=Math.random()*540,r=Math.random()*1.8+.5
  tri('#cceaff',x-r,y,x+r,y,x,y-r,Math.random()*.8+.15)
}
for(let x=0;x<960;x+=40)for(let y=0;y<540;y+=40)
  tri('#7ea2ff',x-1,y,x+1,y,x,y-2,.45)
const sky=vertices
const boost=$('#boost'), bursts=[]
let boostRequest=false
boost.onclick=()=>{boostRequest=true;boost.blur()}
let state={players:[],gems:Array.from({length:15},(_,i)=>({x:55+i%5*210,y:80+Math.floor(i/5)*180+30*Math.sin(i)}))}
let key,color,source,target
const keys=new Set(), sprites=new Map()
let lastDraw=0
function draw(t){
  const dt=Math.min(100,t-lastDraw)
  lastDraw=t
  vertices=sky.slice()
  for(let i=bursts.length-1;i>=0;i--){
    const {x,y,start}=bursts[i],age=(t-start)/480
    if(age>=1){bursts.splice(i,1);continue}
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8,r=12+(55+j%3*12)*age
      const u=Math.cos(a),v=Math.sin(a)
      tri(j%2?'#fff8bf':'#ffbc39',x+r*u,y+r*v,
        x+(r-10)*u+2*v,y+(r-10)*v-2*u,x+(r-10)*u-2*v,y+(r-10)*v+2*u,1-age)
    }
  }
  state.gems.forEach(({x,y},i)=>{
    const h=12+2*Math.sin(t*.004+i)
    disk(x,y,h*1.9,'#ffbe36',.06)
    disk(x,y,h*1.3,'#ffbe36',.12)
    tri('#fff6ad',x,y-h,x-9,y,x,y+3)
    tri('#ffca43',x,y-h,x+9,y,x,y+3)
    tri('#ff902c',x-9,y,x,y+h,x+9,y)
    tri('#ffe261',x-9,y,x,y+h,x,y+3)
  })
  for(const p of state.players){
    const s=sprites.get(p.color)
    const dx=p.x-s.x,dy=p.y-s.y
    if(Math.hypot(dx,dy)>.3)s.heading=Math.atan2(dy,dx)
    const delta=s.heading-s.angle
    s.angle+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt/48))
    const follow=1-Math.exp(-dt/34)
    s.x+=dx*follow;s.y+=dy*follow
    const {x,y,angle}=s,c=p.color
    const fast=p.cooldown>2700
    if(Math.hypot(dx,dy)>1)s.trail.push({x,y,t,fast})
    s.trail=s.trail.filter(q=>t-q.t<(q.fast?340:160))
    for(const q of s.trail){
      const fade=1-(t-q.t)/(q.fast?340:160)
      disk(q.x,q.y,(q.fast?10:5)*fade,c,.32*fade)
    }
    const pt=(u,v)=>[x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle)]
    disk(x,y,26,c,.1)
    disk(x,y,19,c,.15)
    if(fast)tri('#ffffff',...pt(-8,-5),...pt(-8,5),...pt(-44,0),.95)
    tri(c,...pt(-7,-5),...pt(-7,5),...pt(-20-4*Math.sin(t*.03),0),.7)
    tri(c,...pt(19,0),...pt(-14,-13),...pt(-7,0))
    tri(c,...pt(19,0),...pt(-14,13),...pt(-7,0),.75)
    tri('#ffffff',...pt(12,0),...pt(-6,-4),...pt(-6,4))
    s.label.style.left=Math.max(9,Math.min(91,x/9.6))+'%'
    s.label.style.top=Math.max(5,(y-17)/5.4)+'%'
  }
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW)
  gl.drawArrays(gl.TRIANGLES,0,vertices.length/6)
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
let last=''
form.onsubmit=e=>{
  e.preventDefault()
  form.hidden=true
  source=new EventSource('/join?name='+encodeURIComponent($('input').value))
  source.addEventListener('ready',e=>({key,color}=JSON.parse(e.data)))
  source.addEventListener('full',()=>{source.close();message('Arena full. Reload when a spot opens.')})
  source.onerror=()=>{key=null;message('Reconnecting...')}
  source.onmessage=e=>{
    state=JSON.parse(e.data)
    const me=state.players.find(p=>p.color===color)
    boost.hidden=me?.cooldown==null
    if(!boost.hidden){
      boost.style.setProperty('--fill',(100-me.cooldown/30)+'%')
      boost.textContent=me.cooldown?'BOOST '+(Math.ceil(me.cooldown/100)/10).toFixed(1)+'s':'⚡ BOOST'
    }
    message(state.winner?state.winner+' wins! Next round in '+state.countdown+'s':'')
    const id=JSON.stringify(state.players.map(p=>[p.name,p.color,p.score,color]))
    if(id===last)return
    last=id
    $('#statusText').textContent='● '+state.players.length+' / 8 ONLINE'
    $('#scores').replaceChildren()
    for(const [c,s] of sprites)if(!state.players.some(p=>p.color===c)){
      s.label.remove();sprites.delete(c)
    }
    for(const p of [...state.players].sort((a,b)=>b.score-a.score)){
      if(!sprites.has(p.color)){
        const label=document.createElement('span')
        $('#labels').append(label)
        sprites.set(p.color,{...p,label,angle:0,heading:0,trail:[]})
      }
      const sprite=sprites.get(p.color)
      if(p.score>sprite.score)bursts.push({x:p.x,y:p.y,start:performance.now()})
      sprite.score=p.score
      const label=sprite.label
      label.style.color=p.color
      label.textContent=p.name+(color===p.color?' (you)':'')
      const score=label.cloneNode(true)
      score.removeAttribute('style')
      score.style.color=p.color
      score.textContent+='  '+p.score+'/10'
      $('#scores').append(score)
    }
  }
}
function steer(e){
  const r=canvas.getBoundingClientRect()
  target=[(e.clientX-r.left)*960/r.width,(e.clientY-r.top)*540/r.height]
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);steer(e)}
canvas.onpointermove=e=>{if(e.buttons)steer(e)}
canvas.onlostpointercapture=()=>target=null
window.onblur=()=>{keys.clear();target=null;boostRequest=false}
window.onkeydown=e=>{
  if(!key)return
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)boostRequest=true;return}
  if(e.key.startsWith('Arrow'))e.preventDefault()
  keys.add(e.key.toLowerCase())
}
window.onkeyup=e=>keys.delete(e.key.toLowerCase())
const down=(a,b)=>Number(keys.has(a)||keys.has(b))
let previous='',sent=0,busy=false
setInterval(async()=>{
  if(!key||busy)return
  let x=down('d','arrowright')-down('a','arrowleft'),y=down('s','arrowdown')-down('w','arrowup')
  const me=state.players.find(p=>p.color===color)
  const turn=Number(keys.has('e'))-Number(keys.has('q'))
  const moving=target&&me?Math.hypot(target[0]-me.x,target[1]-me.y)>3:x||y||turn
  const dash=boostRequest && moving && me?.cooldown===0 && !state.winner
  boostRequest=false
  const input=target?'aim=1&x='+Math.round(target[0])+'&y='+Math.round(target[1])
    :'x='+x+'&y='+y+'&turn='+turn
  const path='/move?'+input+(dash?'&boost=1':'')
  if(path===previous&&(!(target||x||y||turn)||Date.now()-sent<150))return
  busy=true
  try{
    await fetch(path,{method:'POST',headers:{'x-player':key}})
    previous=path;sent=Date.now()
  }catch{previous=''}finally{busy=false}
},30)
