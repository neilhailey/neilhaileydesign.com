import {groups,controls} from './presets.mjs'
import * as T from './three.module.js'
import {outline,trace,model,stl} from './model.mjs'
const $=id=>document.getElementById(id)
// Membership: every design feature is free. On neilhaileydesign.com, downloading the STL needs a paid plan (ask the members service).
// Anywhere else (local copy) everything is unlocked.
let me={loggedIn:false,plan:'local',features:{library:true,premiumTools:true,commercial:true}},site
try{site=await import('/js/membership.js?v=2');me=await site.membership()}catch{}
const premium=()=>true
const paid=()=>!!me.features.library
const FREE_GROUP='Classic'
const svg=body=>'<svg viewBox="0 0 24 24">'+body+'</svg>'
for(let [id,d] of Object.entries({guide:'M12 6Q8 3 2 5V20Q8 18 12 21Q16 18 22 20V5Q16 3 12 6V21',download:'M12 3V15M7 10L12 15 17 10M3 15V20H21V15',draw:'M4 15L16 3Q18 1 21 5L8 19 3 20Z M14 5L18 9M12 21H22',upload:'M12 16V3M6 9L12 3 18 9M3 15V21H21V15',reset:'M4 4V10H10M4 10A8 8 0 1 1 5 17',play:'M7 4.5V19.5L19 12Z',angle:'M12 2L22 7.5V17L12 22 2 17V7.5ZM2 7.5L12 13 22 7.5M12 13V22',topview:'M4 4H20V20H4Z',minus:'M5 12H19',plus:'M5 12H19M12 5V19',fit:'M9 4H4V9M15 4H20V9M4 15V20H9M20 15V20H15'}))$(id).insertAdjacentHTML('afterbegin',svg('<path d="'+d+'"/>'))
const poly=(p,r)=>'<polygon points="'+p.map(([x,y])=>[12+x*r,12-y*r].join(',')).join(' ')+'"/>'
$('logo').innerHTML=svg([11,7.5,4].map(r=>poly(outline('Star',8,29),r)).join(''))
let shape='Star',custom,parts,palette=0,tilt=.60,turn=.18,zoom=1,travel=0,playing=false,phase=0,blend=0,last=0,dragging=false,auto=true,grab=null,Z=[],V=[],view=1
const defaults={size:120,n:8,rings:16,height:14,depth:23,gap:.45}
let v={...defaults}
function showGroup(key){
 for(let b of $('groups').children)b.classList.toggle('active',b.dataset.group===key)
 for(let b of $('shapes').children)b.hidden=!groups[key].includes(b.textContent)
}
for(let key in groups){
 let tab=document.createElement('button');tab.textContent=key;tab.dataset.group=key;if(key!=FREE_GROUP&&!premium())tab.textContent=key+' 🔒';tab.onclick=()=>showGroup(key);$('groups').append(tab)
 for(let name of groups[key]){
 let b=document.createElement('button'),n=controls[name]?.[1]||8
 b.innerHTML=svg(poly(outline(name,name=='Star'?5:n,48),9.6))+name
 b.onclick=()=>{if(key!=FREE_GROUP&&!premium())return unlock(name+' is a member shape.');shape=name;v.n=n;update()};$('shapes').append(b)
 }
}
showGroup('Classic')
let inputs={}
for(let [key,title,min,max,step,unit] of [['size','Size',40,250,1,'mm'],['n','Points',3,20,1,''],['rings','Rings',2,60,1,''],['height','Height',8,32,1,'mm'],['depth','Point depth',10,40,1,'%'],['gap','Clearance',.3,.8,.05,'mm']]){
 let el=document.createElement('div')
 el.innerHTML='<label><b style="font-weight:500">'+title+'</b><span><input type="number"> '+unit+'</span></label><input type="range" aria-label="'+title+'">'
 let [num,range]=el.querySelectorAll('input')
 for(let i of [num,range])Object.assign(i,{min,max,step})
 range.oninput=()=>{v[key]=+range.value;update()}
 num.onchange=()=>{range.value=num.value||v[key];range.oninput()}
 inputs[key]={el,num,range};$(key=='gap'||key=='depth'?'advanced':'params').append(el)
}
const palettes=[['#6335ee','#c54cef','#ff698b','#ffad63'],['#155cca','#20dfcc'],['#e23855','#ffb330'],['#8462f6','#8462f6'],['#23bea4','#23bea4'],['#333443','#333443']]
palettes.forEach((p,i)=>{let b=document.createElement('button');b.title=['Sunset','Ocean','Mango','Violet','Mint','Graphite'][i];b.style.background='linear-gradient(135deg,'+p.join(',')+')';b.onclick=()=>{palette=i;update()};$('colors').append(b)})
let canvas=$('view'),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,2000),group=new T.Group()
let renderer
try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})}catch{}
let ctx=renderer?null:canvas.getContext('2d')
scene.add(group,new T.HemisphereLight(0xfffaff,0xcfcaff,1.45))
let light=new T.DirectionalLight(0xfff8fa,2.05);light.position.set(-4,6,8);scene.add(light)
camera.position.z=600
canvas.style.filter='drop-shadow(0px 14px 10px #34225838) drop-shadow(0px 4px 3px #36226c25)'
let path
function render(){
 let w=canvas.clientWidth,h=canvas.clientHeight,lift=blend*2*travel*Math.max(0,(parts?.length||1)-1)*Math.sin(tilt)/v.size
 let scale=Math.min(w*.81,h*.64/(Math.max(.83,Math.cos(tilt))+lift))/v.size*zoom
 if(w<560)scale=Math.min(w*.84,h*.58/(1+lift))/v.size*zoom
 view=scale
 motion()
 group.rotation.set(-tilt,0,turn)
 if(renderer){
 renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false)
 Object.assign(camera,{left:-w/2/scale,right:w/2/scale,top:(h*.5-12)/scale,bottom:-(h*.5+12)/scale});camera.updateProjectionMatrix();renderer.render(scene,camera)
 }else{
 canvas.width=w*2;canvas.height=h*2;ctx.setTransform(2*scale,0,0,-2*scale,w,h-22)
 let faces=[]
 for(let mesh of group.children){
 let p=mesh.geometry.attributes.position.array
 for(let i=0;i<p.length;i+=9){
 let q=[0,3,6].map(k=>new T.Vector3(...p.subarray(i+k,i+k+3)).add(mesh.position).applyEuler(group.rotation))
 let [a,b,c]=q,N=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
 if(N.z>0)faces.push({q,z:a.z+b.z+c.z,color:mesh.material.color.clone().multiplyScalar(.36+.7*Math.max(0,N.dot(light.position.clone().normalize()))).getStyle()})
 }}
 for(let {q,color} of faces.sort((a,b)=>a.z-b.z)){ctx.beginPath();q.forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();ctx.fillStyle=ctx.strokeStyle=color;ctx.lineWidth=.35/scale;ctx.fill();ctx.stroke()}
 }
}
function update(){
 path=shape=='Custom'?custom:shape=='Heart'?trace(outline('Heart').map(([x,y])=>[x,-y])):outline(shape,v.n,v.depth)
 let result=model(path,v.size,v.height,v.gap,v.rings)
 parts=result.parts
 // Each ring flares at mid-height, so it slides until its flare meets the taper of the next ring.
 travel=parts?v.gap*v.height/(2*(result.lock+v.gap)):0
 if(Z.length!=(parts?.length||0)){Z=Array((parts?.length||0)).fill(0);V=Z.map(()=>0);grab=null}
 $('download').disabled=!parts
 if(!parts&&playing)play(false)
 
 inputs.rings.range.max=inputs.rings.num.max=result.limit||60
 let ctl=controls[shape]
 inputs.n.el.hidden=!ctl
 if(ctl){
 inputs.n.el.querySelector('b').textContent=ctl[0]
 inputs.n.range.setAttribute('aria-label',ctl[0])
 for(let el of [inputs.n.num,inputs.n.range]){el.min=ctl[2];el.max=ctl[3]}
 }
 inputs.depth.el.hidden=shape!='Star'
 for(let [k,{range,num}] of Object.entries(inputs)){
 range.value=num.value=k=='rings'&&parts?result.rings:v[k]
 let t=(range.value-range.min)/(range.max-range.min)*100
 range.style.background='linear-gradient(to right,#7548eb '+t+'%,#e8e6f0 '+t+'%)'
 }
 for(let b of $('shapes').children)b.classList.toggle('active',b.textContent==shape)
 Array.from($('colors').children).forEach((b,i)=>b.classList.toggle('chosen',i==palette))
 $('status').className=parts?'':'bad'
 $('status').textContent=parts? status():'Increase size or height, reduce points or simplify the outline to enable export.'
 $('checks').textContent=parts?'Up to '+result.limit+' rings · '+result.wall.toFixed(2)+' mm minimum horizontal wall · '+result.lock.toFixed(2)+' mm minimum capture overlap.':'Insufficient space for retained rings.'
 for(let m of [...group.children]){group.remove(m);m.geometry.dispose();m.material.dispose()}
 let colors=palettes[palette]
 parts?.forEach((p,j)=>{
 let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.computeVertexNormals()
 let t=j/(parts.length-1)*(colors.length-1),i=Math.min(Math.floor(t),colors.length-2)
 let color=new T.Color(colors[i]).lerp(new T.Color(colors[i+1]),t-i)
 let mesh=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.57}));mesh.position.z=-v.height/2;group.add(mesh)
 })
 render()
}
function status(){return playing?(auto?'Drag a ring up or down, or tap it to press it':'Each ring slides '+travel.toFixed(1)+' mm, then catches the next one'):'Drag to rotate   ·   Scroll to zoom'}
function motion(){group.children.forEach((m,j)=>m.position.z=-v.height/2+blend*(Z[j]||0))}
// Ring 0 is the outer ring, held in the hand. Neighbouring rings can be at most `travel` apart before their flares catch.
function catches(fixed){
 let n=Z.length
 for(let pass=0;pass<n+4;pass++)for(let j=0;j+1<n;j++){
 let d=Z[j+1]-Z[j],over=Math.abs(d)-travel
 if(over<=0)continue
 let a=fixed(j),b=fixed(j+1),s=Math.sign(d)*over
 if(a&&b)continue
 if(a)Z[j+1]-=s;else if(b)Z[j]+=s;else{Z[j]+=s/2;Z[j+1]-=s/2}
 }
}
function step(dt){
 let n=Z.length,old=Z.slice(),g=grab?.j
 for(let j=0;j<n;j++){
 if(j==g){Z[j]=grab.target;continue}
 if(j==0&&g!=null){V[j]=0;continue}
 // Gravity and friction settle each ring back to flat, with a little bounce.
 V[j]+=(-55*Z[j]-6.5*V[j])*dt;Z[j]+=V[j]*dt
 }
 catches(j=>j==g||(j==0&&g!=null&&g!=0))
 for(let j=0;j<n;j++)V[j]=j==g?0:(Z[j]-old[j])/dt
}
function demo(){
 let n=Z.length,f=Math.sin(phase*2*Math.PI),D=travel*(n-1)*Math.max(-1,Math.min(1,1.3*f))
 Z.forEach((_,j)=>{let k=n-1-j;Z[j]=D>0?Math.max(0,D-k*travel):Math.min(0,D+k*travel);V[j]=0})
}
function tick(t){
 let dt=Math.min(.033,(t-(last||t))/1000);last=t
 blend=playing?Math.min(1,blend+dt*1.5):Math.max(0,blend-dt*2)
 if(playing&&auto){phase=(phase+dt/6)%1;demo();if(!dragging&&tilt)turn+=dt*.25}
 else if(dt>0)for(let i=0;i<4;i++)step(dt/4)
 if(!playing&&blend==0){phase=0;auto=true;Z.fill(0);V.fill(0)}
 render()
 if(playing||blend>0)requestAnimationFrame(tick);else last=0
}
let ray=new T.Raycaster()
function pick(e){
 if(!renderer||!playing||!parts)return
 let b=canvas.getBoundingClientRect()
 group.updateMatrixWorld(true)
 ray.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),camera)
 let hit=ray.intersectObjects(group.children,false)[0]
 return hit&&group.children.indexOf(hit.object)
}
function play(on=!playing){
 if(on&&!parts)return
 let start=on&&!playing&&blend==0;playing=on
 $('play').classList.toggle('active',on);$('play').lastChild.textContent=on?'Stop':'Motion'
 if(on&&tilt==0){tilt=.60;turn=.18;buttons()}
 if(parts)$('status').textContent=status()
 if(start)requestAnimationFrame(tick)
}
$('play').onclick=()=>play()
function mode(top=false){tilt=top?0:.60;turn=top?0:.18;zoom=1;buttons();render()}
function buttons(){$('angle').classList.toggle('active',tilt!=0);$('topview').classList.toggle('active',tilt==0)}
$('angle').onclick=$('fit').onclick=()=>mode()
$('topview').onclick=()=>{play(false);mode(true)}
function magnify(f){zoom=Math.max(.35,Math.min(5,zoom*f));render()}
$('plus').onclick=()=>magnify(1.2);$('minus').onclick=()=>magnify(1/1.2)
canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0015))}
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId);dragging=true
 let j=pick(e)
 if(j==null||j<0)return
 if(auto){auto=false;$('status').textContent=status()}
 grab={j,y:e.clientY,x:e.clientX,z:Z[j],target:Z[j],time:performance.now(),moved:false}
}
canvas.onpointerup=canvas.onpointercancel=e=>{
 dragging=false
 // A quick tap presses the ring down, like a fingertip push.
 if(grab&&!grab.moved&&performance.now()-grab.time<300&&e.type=='pointerup'){let j=grab.j;grab=null;V[j]-=Math.max(60,travel*45);if(j==0)V.forEach((_,k)=>V[k]-=30)}
 grab=null
}
canvas.onpointermove=e=>{
 if(grab){
 let dy=grab.y-e.clientY;if(Math.hypot(dy,e.clientX-grab.x)>5)grab.moved=true
 let lim=grab.j?grab.j*travel:2*travel
 grab.target=Math.max(-lim,Math.min(lim,grab.z+dy/(view*Math.max(.3,Math.sin(tilt)))))
 return
 }
 if(canvas.hasPointerCapture(e.pointerId)){turn+=e.movementX*.009;tilt=Math.min(Math.PI,Math.max(0,tilt+e.movementY*.009));buttons();render()}}
$('reset').onclick=()=>{play(false);showGroup('Classic');v={...defaults};shape='Star';palette=0;mode();update()}
$('guide').onclick=()=>$('help').showModal()
const PAYWALL='Downloading the STL is for paid members. Designing is free, so keep playing as long as you like.'
$('download').onclick=async()=>{if(!paid())return unlock(PAYWALL)
 // On the site, each paid download gets a code that goes first in the STL header, so shared files can be traced.
 let code=''
 if(site?.downloadCode){let r=await site.downloadCode('fidget-studio',shape+' · '+parts.length+' rings · '+v.size+' mm');if(r.denied){me={...me,features:{}};return unlock(PAYWALL)}code=r.code||''}
 let biz=me.features.commercial,header=(code?code+' ':'')+(biz?'Neil Hailey Design - commercial license: '+(me.name||'member'):'Neil Hailey Design - personal use only, no selling')
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([stl(parts,header)],{type:'model/stl'}));a.download='Fidget-'+shape+'-'+parts.length+'rings-'+v.size+'mm'+(biz?'':'-personal-use')+'.stl';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
let pad=$('pad'),c=pad.getContext('2d'),points=[]
function clear(){points=[];c.clearRect(0,0,420,420);c.fillStyle='#b5adce';c.fillRect(206,209,9,2);c.fillRect(209,206,2,9);$('error').textContent=''}
$('draw').onclick=()=>{if(!premium())return unlock('Drawing your own shape is a member feature.');clear();$('editor').showModal()}
function add(p){let a=points.at(-1)||p,n=Math.ceil(Math.hypot(a[0]-p[0],a[1]-p[1]));for(let i=1;i<n;i++)points.push(a.map((x,k)=>x+(p[k]-x)*i/n));points.push(p);c.lineTo(...p);c.stroke()}
function pos(e){let b=pad.getBoundingClientRect();return [(e.clientX-b.left)*420/b.width,(e.clientY-b.top)*420/b.height]}
pad.onpointerdown=e=>{clear();pad.setPointerCapture(e.pointerId);c.beginPath();c.strokeStyle='#7044e8';c.lineWidth=3;add(pos(e))}
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))add(pos(e))}
function use(pts){let p=trace(pts);if(!model(p,250,32,.45,2).limit)throw Error('Try a simpler, broader silhouette.');custom=p;shape='Custom';update()}
$('apply').onclick=()=>{try{if(points.length<60)throw Error('Draw a larger loop.');add(points[0]);use(points);$('editor').close()}catch(e){$('error').textContent=e.message}}
$('upload').title='Upload a single silhouette on a plain or transparent background. Holes and folds are simplified.'
$('upload').onclick=()=>premium()?$('file').click():unlock('Turning an image into a fidget is a member feature.')
$('file').onchange=async e=>{
 let file=e.target.files[0];if(!file)return;e.target.value=''
 try{
 let img=await createImageBitmap(file),s=320/Math.max(img.width,img.height),w=Math.round(img.width*s),h=Math.round(img.height*s),a=document.createElement('canvas');a.width=w;a.height=h
 let g=a.getContext('2d');g.drawImage(img,0,0,w,h);img.close()
 let d=g.getImageData(0,0,w,h).data,pts=[]
 for(let i=0;i<d.length;i+=4)if(d[i+3]>100&&(d[3]<100||Math.hypot(d[i]-d[0],d[i+1]-d[1],d[i+2]-d[2])>95))pts.push([i/4%w,Math.floor(i/4/w)])
 use(pts)
 }catch{alert('Choose a PNG, JPEG or WebP with one clear silhouette on a plain or transparent background.')}
}
function unlock(why){
 site?.paywallHit?.('fidget-studio')
 $('unlock-why').textContent=why
 $('unlock-login').href=site?site.loginUrl():'/api/login'
 $('unlock-login').hidden=me.loggedIn
 $('unlock').showModal()
}
if(site){let b=site.badge(me);b.style.marginLeft='auto';$('guide').style.marginLeft='0';$('guide').before(b)}
$('license-note').textContent=me.features.commercial?'Your membership includes a commercial license: you may sell prints of designs made here.':paid()?'Your downloads are for personal use. Selling prints needs a Seller membership.':'Designing is free. Downloading the STL needs a paid membership, and selling prints needs a Seller membership.'
update();new ResizeObserver(render).observe(canvas)
