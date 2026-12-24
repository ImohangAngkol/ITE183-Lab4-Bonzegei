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
    clients.set(key,{res,name,color,x:120+240*(i%4),y:i<4?140:400,dx:0,dy:0,score:0,until:0})
    res.write('event: ready\ndata: '+JSON.stringify({key,color})+'\n\n')
    res.on('close',()=>clients.delete(key))
    return
  }
  if(path==='/move' && req.method==='POST'){
    const p=clients.get(req.headers['x-player'])
    if(p){
      p.dx=Math.sign(Number(url.searchParams.get('x')))||0
      p.dy=Math.sign(Number(url.searchParams.get('y')))||0
      p.until=Date.now()+500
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
    for(const p of clients.values()) p.score=0
    gems.forEach(g=>Object.assign(g,crystal()))
  }
  for(const p of clients.values()){
    if(winner) break
    const speed=now<p.until?9/Math.max(1,Math.hypot(p.dx,p.dy)):0
    p.x=Math.max(20,Math.min(940,p.x+p.dx*speed))
    p.y=Math.max(32,Math.min(520,p.y+p.dy*speed))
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
  const players=Array.from(clients.values(),({name,color,x,y,score})=>({name,color,x,y,score}))
  const frame='data: '+JSON.stringify({players,gems,winner})+'\n\n'
  for(const p of clients.values()) if(!p.res.writableNeedDrain) p.res.write(frame)
},1000/30)

