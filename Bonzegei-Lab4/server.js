const http = require('node:http')
const {readFileSync} = require('node:fs')
const {randomUUID} = require('node:crypto')
const clients = new Map()
const colors = ['#54ffe2','#ff739e','#ab91ff','#74bcff','#fb985b','#c7fa69','#ff91ff','#ffffff']
const crystal = () => ({x:40+Math.random()*880,y:45+Math.random()*450})
const gems = Array.from({length:12},crystal)
let winner='', restart=0
const files = {'/':'index.html','/game.js':'game.js'}
http.createServer((req,res)=>{
  const url = new URL(req.url,'http://localhost')
  const path = url.pathname
  if(Object.hasOwn(files,path)){
    res.setHeader('Content-Type',path==='/'?'text/html; charset=utf-8':'text/javascript')
    return res.end(readFileSync(__dirname+'/'+files[path]))
  }
  if(path==='/join'){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'})
    const color=colors.find(c=>![...clients.values()].some(p=>p.color===c))
    if(!color) return res.end('event: full\ndata: full\n\n')
    const key=randomUUID()
    const i=colors.indexOf(color)
    const name=(url.searchParams.get('name')||'').trim().slice(0,16)||'Pilot '+(i+1)
    clients.set(key,{res,name,color,x:120+240*(i%4),y:i<4?140:400,dx:0,dy:0,vx:0,vy:0,angle:0,score:0,until:0,ready:0})
    res.write('event: ready\ndata: '+JSON.stringify({key,color})+'\n\n')
    res.on('close',()=>clients.delete(key))
    return
  }
  if(path==='/move' && req.method==='POST'){
    const p=clients.get(req.headers['x-player'])
    if(p){
      const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||0))
      const q=url.searchParams
      p.target=q.has('aim')?[clamp(q.get('x'),20,940),clamp(q.get('y'),32,520)]:null
      p.turn=p.target?0:clamp(q.get('turn'),-1,1)
      p.dx=clamp(q.get('x'),-1,1)
      p.dy=clamp(q.get('y'),-1,1)
      p.until=Date.now()+500
      const now=Date.now()
      if(!winner && q.has('boost') && (p.dx||p.dy||p.turn) && now>=p.ready){
        p.ready=now+3000
      }
    }
    return res.writeHead(p?204:403).end()
  }
  res.writeHead(404).end()
}).listen(8183,'0.0.0.0',()=>{
  console.log('Open http://localhost:8183')
  for(const a of Object.values(require('node:os').networkInterfaces()).flat())
    if(a.family==='IPv4'&&!a.internal) console.log('LAN http://'+a.address+':8183')
})

// The server owns movement, pickups and round resets.
setInterval(()=>{
  if(!clients.size) return
  const now=Date.now()
  if(winner && now>=restart){
    winner=''
    for(const p of clients.values()){p.score=0;p.ready=0;p.vx=p.vy=0}
    gems.forEach(g=>Object.assign(g,crystal()))
  }
  for(const p of clients.values()){
    if(winner) break
    const pace=p.ready-now>2700?19:9
    let dx=0,dy=0
    if(now<p.until){
      if(p.target){
        dx=p.target[0]-p.x
        dy=p.target[1]-p.y
      }else if(p.turn){
        p.angle+=p.turn*Math.PI/24
        dx=Math.cos(p.angle)
        dy=Math.sin(p.angle)
      }else{
        dx=p.dx
        dy=p.dy
      }
    }
    const distance=Math.hypot(dx,dy)
    if(distance>.001 && !p.turn)p.angle=Math.atan2(dy,dx)
    // Ease off near the pointer on the server, independent of network latency.
    const speed=p.target?Math.min(pace,distance*.24):pace
    const scale=distance>.001?speed/distance:0
    const blend=(!scale || (p.target && speed<pace)) ? .68 : .44
    p.vx+=(dx*scale-p.vx)*blend
    p.vy+=(dy*scale-p.vy)*blend
    if(Math.hypot(p.vx,p.vy)<.02)p.vx=p.vy=0
    p.x=Math.max(20,Math.min(940,p.x+p.vx))
    p.y=Math.max(32,Math.min(520,p.y+p.vy))
    if(p.x===20||p.x===940)p.vx=0
    if(p.y===32||p.y===520)p.vy=0
    for(const g of gems){
      if(Math.hypot(p.x-g.x,p.y-g.y)>25) continue
      Object.assign(g,crystal())
      if(++p.score===10){
        winner=p.name
        restart=now+4000
        break
      }
    }
  }
  const players=Array.from(clients.values(),({name,color,x,y,score,ready})=>({
    name,color,x,y,score,cooldown:Math.max(0,ready-now)
  }))
  const countdown=Math.max(0,Math.ceil((restart-now)/1000))
  const frame='data: '+JSON.stringify({players,gems,winner,countdown})+'\n\n'
  for(const p of clients.values()) if(!p.res.writableNeedDrain) p.res.write(frame)
},1000/30)
