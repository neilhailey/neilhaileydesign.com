import {preset} from './presets.mjs'
const {cos,sin,PI,hypot,min,max}=Math
export function outline(type,n=8,depth=23){
 let extra=preset(type,n);if(extra)return extra
 let count=type=='Star'?2*n:type=='Polygon'?n:240
 return Array.from({length:count},(_,i)=>{
 let t=i*2*PI/count,r=type=='Star'&&i%2?1-depth/100:type=='Flower'?.9+.1*cos(n*t):type=='Square'?1/(cos(t)**6+sin(t)**6)**(1/6):1
 if(type=='Heart')return [-(sin(t)**3),(13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t)+2)/16]
 return [-sin(t)*r,cos(t)*r]
 })
}
export function trace(points){
 let lo=[0,1].map(k=>Math.min(...points.map(p=>p[k]))),hi=[0,1].map(k=>Math.max(...points.map(p=>p[k])))
 let bins=Array(120).fill(0)
 for(let [x,y] of points){
 x-=(lo[0]+hi[0])/2;y=(lo[1]+hi[1])/2-y
 let i=(Math.round(Math.atan2(y,x)*60/PI)+120)%120
 bins[i]=max(bins[i],hypot(x,y))
 }
 if(bins.filter(Boolean).length<80)throw Error('Use a single closed silhouette around its center.')
 for(let i=0;i<120;i++)if(!bins[i]){
 let j=1;while(!bins[(i+j)%120])j++
 bins[i]=(bins[(i+119)%120]*j+bins[(i+j)%120])/(j+1)
 }
 for(let j=0;j<6;j++)bins=bins.map((r,i)=>(2*r+bins[(i+119)%120]+bins[(i+1)%120])/4)
 return bins.map((r,i)=>[r*cos(i*PI/60),r*sin(i*PI/60)])
}
export function model(path,size,height,gap,rings){
 const span=k=>max(...path.map(p=>p[k]))-min(...path.map(p=>p[k]))
 const scale=2/max(span(0),span(1))
 let P=path.map(([x,y])=>[x*scale,y*scale])
 let reach=max(...P.map(p=>hypot(...p)))
 let a=min(...P.map(([x,y],i)=>{let [u,v]=P[(i+1)%P.length];return (x*v-y*u)/hypot(x-u,y-v)}))
 if(a<.14)return {limit:0}
 let bevel=min(.4*height/reach,(gap+.85)/a),space=size/2-bevel-3/a
 let limit=max(0,min(60,Math.floor((space*a+gap)/(.88+gap))))
 if(limit<2||bevel*a-gap<.45)return {limit:0}
 rings=min(rings,limit)
 let pitch=min((space+gap/a)/rings,2.65/a),wall=pitch-gap/a
 let parts=[]
 for(let j=0;j<rings;j++){
 let R=size/2-j*pitch,verts=[]
 let loops=[[R-bevel,0],[R,height/2],[R-bevel,height],[R-wall-bevel,height],[R-wall,height/2],[R-wall-bevel,0]].map(([r,z])=>P.map(([x,y])=>[x*r,y*r,z]))
 loops.forEach((row,k)=>row.forEach((p,i)=>{
 let next=loops[(k+1)%6],l=(i+1)%P.length
 verts.push(...p,...row[l],...next[l],...p,...next[l],...next[i])
 }))
 parts.push(new Float32Array(verts))
 }
 return {parts,limit,wall:wall*a,lock:bevel*a-gap,rings}
}
export function stl(parts,header=''){
 let count=parts.reduce((s,p)=>s+p.length/9,0),b=new ArrayBuffer(84+50*count),d=new DataView(b),o=84
 // The 80-byte STL header carries the license note. It must not start with "solid" or readers treat the file as text.
 for(let i=0;i<Math.min(80,header.length);i++)d.setUint8(i,header.charCodeAt(i)&127)
 d.setUint32(80,count,true)
 for(let p of parts)for(let i=0;i<p.length;i+=9){
 let [x,y,z,u,v,w,l,m,n]=p.subarray(i,i+9)
 u-=x;v-=y;w-=z;l-=x;m-=y;n-=z
 let A=v*n-w*m,B=w*l-u*n,C=u*m-v*l,L=hypot(A,B,C)
 for(let f of [A/L,B/L,C/L,...p.subarray(i,i+9)]){d.setFloat32(o,f,true);o+=4}
 o+=2
 }
 return b
}
