export const groups={
 Classic:['Star','Heart','Flower','Polygon','Circle','Square'],
 Nature:['Daisy','Clover','Sun','Snowflake','Starfish','Teardrop'],
 Play:['Gear','Cat','Ghost','Pumpkin','Spirograph','Diamond']
}
export const controls={
 Star:['Points',8,3,20],Flower:['Petals',8,3,16],Polygon:['Sides',6,3,20],
 Gear:['Teeth',10,6,16],Daisy:['Petals',10,5,14],Sun:['Rays',12,6,18],
 Snowflake:['Arms',6,5,8],Spirograph:['Lobes',7,4,12]
}
// Radius at successive angles from the top, mirrored about the vertical axis.
const anchors={
 Cat:[[0,.61],[19,.65],[36,1.05],[40,1.06],[56,.86],[65,.82],[83,.96],[99,1],[119,.95],[145,.84],[180,.79]],
 Ghost:[[0,1],[25,.96],[50,.87],[70,.78],[90,.74],[113,.82],[132,1.07],[137,1.05],[149,.77],[162,.96],[180,.77]],
 Pumpkin:[[0,.94],[6,.93],[13,.69],[30,.78],[45,.84],[60,.85],[74,.96],[90,1],[110,.96],[123,.86],[138,.87],[154,.81],[169,.76],[180,.69]]
}
export function preset(type,n){
 if(!anchors[type]&&!['Gear','Daisy','Clover','Sun','Snowflake','Starfish','Teardrop','Spirograph','Diamond'].includes(type))return
 const {PI,sin,cos,abs,pow}=Math
 if(type==='Diamond')return [[0,1],[-.76,0],[0,-1],[.76,0]]
 let count=anchors[type]?360:type==='Gear'?4*n:type==='Sun'?2*n:type==='Snowflake'?12*n:240
 let radii=Array.from({length:count},(_,i)=>{
 let t=2*PI*i/count
 if(anchors[type]){
 let a=Math.min(i,360-i),p=anchors[type],j=p.findIndex(([x])=>x>=a)
 if(!j)return p[0][1]
 let [x,y]=p[j-1],[u,v]=p[j]
 return y+(v-y)*(a-x)/(u-x)
 }
 switch(type){
 case 'Gear':return [1,1,.83,.83][i%4]
 case 'Sun':return i%2?.75:1
 case 'Snowflake':return [1,.96,.73,.83,.79,.64,.61,.64,.79,.83,.73,.96][i%12]
 case 'Starfish':return .51+.49*pow((1+cos(5*t))/2,2.6)
 case 'Daisy':return .66+.34*Math.sqrt(.03+.97*(1+cos(n*t))/2)
 case 'Clover':return .78-.21*cos(4*t)-.025*cos(8*t)
 case 'Teardrop':return 1
 case 'Spirograph':return .84+.145*cos(n*t)+.055*sin(2*n*t)
 }
 })
 if(anchors[type])for(let k=0;k<({Cat:12,Ghost:16,Pumpkin:7})[type];k++)radii=radii.map((r,i)=>(2*r+radii[(i+359)%360]+radii[(i+1)%360])/4)
 return radii.map((r,i)=>{
 let t=2*PI*i/count
 if(type==='Gear')t+=([-.65,-.35,-.65,-.35][i%4])*2*PI/count
 if(type==='Teardrop'){return [-.74*sin(t)*(1-.35*cos(t)),cos(t)-.35*abs(sin(t))*(1+cos(t))/2]}
 return [-sin(t)*r,cos(t)*r]
 })
}
