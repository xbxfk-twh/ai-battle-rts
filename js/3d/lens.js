'use strict';
// View rectangles and input are in unscaled tile units. A tilt towards the
// horizon on close-ups gives way to a true plan view at the full extent.
const PineLens=(()=>{
 const {max,min,sin,cos,PI}=Math;
 const smooth=x=>(x=min(1,max(0,x)),x*x*(3-2*x));
 function optics(width,w,orbit=0,pitch=0,ratio=.5){
   const detail=smooth((width/w-1)/1.346);
   const elevation=min(PI/2,max(.413,1.57+detail*(.636+.422*smooth((w-8)/35)+pitch-1.57)));
   const yaw=detail*(.199+orbit);
   const a=cos(yaw),b=sin(yaw),c=sin(elevation),d=cos(elevation);
   const span=w*(1+.027*(1-detail));
   const rise=.68*detail;
   function offset([u,v],y=0){
     const h=(u-.5)*span,l=((v-.5)*span*ratio+(y-rise)*d)/c;
     return [a*h+b*l,-b*h+a*l];
   }
   return {a,b,c,d,rise,span,ratio,offset};
 }
 function create(W,H,heights){
   const camera=new THREE.OrthographicCamera(-1,1,.5,-.5,.1,512);
   let X,Z,opt,view;
   function set(rect){
     view=rect;
     const ratio=rect.h?rect.h/rect.w:.5;
     X=rect.x+rect.w/2;Z=rect.y+rect.w*ratio/2;
     opt=optics(W,rect.w,rect.orbit,rect.pitch,ratio);
     camera.top=ratio;camera.bottom=-ratio;
     const {a,b,c,d,rise,span}=opt;
     camera.position.set(X+b*d*221,rise+c*221,Z+a*d*221);
     camera.up.set(-b*c,d,-a*c);
     camera.lookAt(X,rise,Z);
     camera.zoom=2/span;camera.updateProjectionMatrix();
   }
   function project(x,z,above=0,ground=heights(x,z)){
     const {a,b,c,d,rise,span}=opt;
     return [.5+((x-X)*a-(z-Z)*b)/span,.5+(((x-X)*b+(z-Z)*a)*c+(rise-ground-above)*d)/(span*opt.ratio)];
   }
   function world(uv){
     const [u,v]=opt.offset(uv);
     let x=X+u,z=Z+v;
     for(let i=0;i<3;i++){
       const step=opt.offset(uv,heights(x,z));x=X+step[0];z=Z+step[1];
     }
     return [x,z];
   }
   function solve(anchor,uv,span,orbit,pitch,ratio=.5){
     const [x,z]=optics(W,span,orbit,pitch,ratio).offset(uv,heights(...anchor));
     return [anchor[0]-x-span/2,anchor[1]-z-span*ratio/2];
   }
   set({x:0,y:0,w:W,h:H});
   return {camera,set,project,world,solve,get view(){return view},get projection(){return opt}};
 }
 // Horizontal extents of weapon tips across a whole swing, in plinth units.
 // Fit the orbit once per view angle, without chasing the blade frame by frame.
 const reach={
   vanguard:[[-1.8,.86,-1.36,1.29],[-1.98,-1.28,-1.72,-1.73,-1.98,.51,-1.45,1,-.75,2.08,.29,2.61,1,2.52,1.21,1.91]],
   giant:[[-2.26,.02,-2.26,.76,-1.99,1.19,-1.45,1.62],[-2.4,.4,-2.4,-.7,-2.22,-1.14,-1.41,-1.71,-2,1.2,-1.5,1.9,-.59,2.61,-.13,2.71,.72,2.54,1.27,2]],
   rider:[[],[-.18,2.14]],guard:[[],[.58,1.91,0,1.83]],sage:[[],[.31,1.96,-.45,1.72]]
 };
 function pedestalScale(kind,tier=1){
   return {rider:.863,vanguard:1.088,sage:1.104,guard:1.141,worker:1.176,giant:1.213,bow:1.156,wolf:1.187,bear:1.116,
     base:tier===2?.56:.631,tower:.738,camp:.789,barracks:.699,farm:1.108,mine:1.24,beacon:1.233}[kind];
 }
 function miniature(kind,mode,ratio,yaw,zoom=1){
   const swing=mode>1,points=reach[kind]?.[+swing];
   let left=-1.64,right=1.64;
   for(let i=0;i<(points?.length||0);i+=2){
     const x=points[i]*Math.cos(yaw)+points[i+1]*Math.sin(yaw);
     left=Math.min(left,x-.077);right=Math.max(right,x+.077);
   }
   const tall=swing&&(kind==='giant'||kind==='vanguard');
   const height=tall?2.281:mode===3?2.12:swing?2.026:1.944;
   const half=Math.max(height,(right-left)*.5/ratio)/zoom;
   const width=half*zoom*ratio;
   const offset=max(right-width,min(0,left+width))/zoom;
   const middle=(tall?1.185:.982)+(zoom-1)*.749;
   return {left:offset-half*ratio,right:offset+half*ratio,top:half,bottom:-half,middle};
 }
 return {create,miniature,pedestalScale};
})();
