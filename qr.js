// Lecteur de QR code minimal : seulement le format montré par JARVIS (version 2, sans correction d'erreur, le code porte son propre contrôle).
'use strict';
const lisQR=(()=>{const N=25;
function noir(g,w,h){ // seuil local : la lumière de la pièce varie
  const S=new Float64Array((w+1)*(h+1)),b=new Uint8Array(w*h),r=Math.max(8,Math.round(Math.min(w,h)/10));
  for(let y=0;y<h;y++){let s=0;for(let x=0;x<w;x++){s+=g[y*w+x];S[(y+1)*(w+1)+x+1]=S[y*(w+1)+x+1]+s}}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=Math.max(0,x-r),c=Math.min(w,x+r+1),d=Math.max(0,y-r),e=Math.min(h,y+r+1),m=(S[e*(w+1)+c]-S[d*(w+1)+c]-S[e*(w+1)+a]+S[d*(w+1)+a])/((c-a)*(e-d));b[y*w+x]=g[y*w+x]<m-6?1:0}
  return b}
function coupe(b,w,h,x,y,dx,dy){ // les 5 bandes 1-1-3-1-1 autour d'un point : rend le milieu et la taille d'un carré
  const c=[0,0,0,0,0],v=(i,j)=>i<0||j<0||i>=w||j>=h?-1:b[j*w+i];let i=x,j=y,p=0,q=0;
  while(v(i,j)===1){c[2]++;i-=dx;j-=dy;p++}while(v(i,j)===0){c[1]++;i-=dx;j-=dy}while(v(i,j)===1){c[0]++;i-=dx;j-=dy}
  i=x+dx;j=y+dy;while(v(i,j)===1){c[2]++;i+=dx;j+=dy;q++}while(v(i,j)===0){c[3]++;i+=dx;j+=dy}while(v(i,j)===1){c[4]++;i+=dx;j+=dy}
  const t=c[0]+c[1]+c[2]+c[3]+c[4],m=t/7;if(t<7||Math.abs(c[2]-3*m)>1.6*m)return null;for(const k of[0,1,3,4])if(!c[k]||Math.abs(c[k]-m)>.75*m+.6)return null;
  return{d:(q-p+1)/2,m}}
function coins(b,w,h){const F=[];
  for(let y=0;y<h;y+=2)for(let x=0;x<w;){if(!b[y*w+x]){x++;continue}let e=x;while(e<w&&b[y*w+e])e++;const m=(x+e-1)>>1;x=e;
    const H=coupe(b,w,h,m,y,1,0);if(!H)continue;const cx=Math.round(m+H.d),V=coupe(b,w,h,cx,y,0,1);if(!V)continue;const cy=y+V.d,Z=coupe(b,w,h,cx,Math.round(cy),1,0);if(!Z||Z.m>V.m*2||V.m>Z.m*2)continue;
    const px=cx+Z.d,t=(Z.m+V.m)/2,k=F.find(f=>Math.hypot(f.x-px,f.y-cy)<4*t);if(k){k.x=(k.x*k.n+px)/(k.n+1);k.y=(k.y*k.n+cy)/(k.n+1);k.m=(k.m*k.n+t)/(k.n+1);k.n++}else F.push({x:px,y:cy,m:t,n:1})}
  return F.sort((a,c)=>c.n-a.n).slice(0,6)}
function plan(P,Q){ // la perspective qui envoie 4 points de la grille sur 4 points de l'image
  const A=[];for(let i=0;i<4;i++){const[u,v]=P[i],[x,y]=Q[i];A.push([u,v,1,0,0,0,-u*x,-v*x,x],[0,0,0,u,v,1,-u*y,-v*y,y])}
  for(let i=0;i<8;i++){let p=i;for(let r=i+1;r<8;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;if(Math.abs(A[p][i])<1e-9)return null;[A[i],A[p]]=[A[p],A[i]];for(let r=0;r<8;r++)if(r!==i){const f=A[r][i]/A[i][i];for(let c=i;c<9;c++)A[r][c]-=f*A[i][c]}}
  const s=A.map((l,i)=>l[8]/l[i]);return(u,v)=>{const d=s[6]*u+s[7]*v+1;return[(s[0]*u+s[1]*v+s[2])/d,(s[3]*u+s[4]*v+s[5])/d]}}
const MASQUES=[(i,j)=>(i+j)%2,(i,j)=>i%2,(i,j)=>j%3,(i,j)=>(i+j)%3,(i,j)=>((i>>1)+(j/3|0))%2,(i,j)=>i*j%2+i*j%3,(i,j)=>(i*j%2+i*j%3)%2,(i,j)=>((i+j)%2+i*j%3)%2],
AL='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const reserve=(i,j)=>i<9&&j<9||i<9&&j>N-9||i>N-9&&j<9||i===6||j===6||i>15&&i<21&&j>15&&j<21;
function texte(M){const f=[2,3,4].map(j=>M[8][j]),m=MASQUES[(f[0]<<2|f[1]<<1|f[2])^5],B=[];
  for(let c=N-1,haut=true;c>0;c-=2){if(c===6)c--;for(let k=0;k<N;k++){const i=haut?N-1-k:k;for(const j of[c,c-1])if(!reserve(i,j))B.push(M[i][j]^(m(i,j)===0?1:0))}haut=!haut}
  let p=0;const lit=n=>{let v=0;while(n--)v=v<<1|(B[p++]||0);return v},g=lit(4);let r='';
  if(g===4){let n=lit(8);if(n>32)return'';while(n--)r+=String.fromCharCode(lit(8))}
  else if(g===2){let n=lit(9);if(n>47)return'';for(;n>1;n-=2){const v=lit(11);if(v>2024)return'';r+=AL[v/45|0]+AL[v%45]}if(n)r+=AL[lit(6)]||''}
  return r}
return(px,w,h,bon)=>{const g=new Uint8Array(w*h);for(let i=0;i<g.length;i++)g[i]=(px[i*4]*77+px[i*4+1]*150+px[i*4+2]*29)>>8;
  const b=noir(g,w,h),F=coins(b,w,h);
  for(let i=0;i<F.length;i++)for(let j=0;j<F.length;j++)for(let k=j+1;k<F.length;k++){if(i===j||i===k)continue;let a=F[i],c=F[j],d=F[k];
    const u=[c.x-a.x,c.y-a.y],v=[d.x-a.x,d.y-a.y],lu=Math.hypot(...u),lv=Math.hypot(...v),cr=u[0]*v[1]-u[1]*v[0];
    if(lu/lv>1.5||lv/lu>1.5||Math.abs(u[0]*v[0]+u[1]*v[1])>.45*lu*lv)continue;if(cr<0)[c,d]=[d,c];
    const n=(lu+lv)/2/((a.m+c.m+d.m)/3);if(n<13||n>24)continue;
    const e=(lu+lv)/36,X=c.x+d.x-a.x,Y=c.y+d.y-a.y;
    for(const[ex,ey]of ESSAIS){const f=plan([[3.5,3.5],[21.5,3.5],[3.5,21.5],[21.5,21.5]],[[a.x,a.y],[c.x,c.y],[d.x,d.y],[X+ex*e,Y+ey*e]]);if(!f)continue;
      const M=[];for(let y=0;y<N;y++){M.push([]);for(let x=0;x<N;x++){const[q,s]=f(x+.5,y+.5),z=Math.floor(s)*w+Math.floor(q);M[y].push(q<0||s<0||q>=w||s>=h?0:b[z])}}
      const t=texte(M);if(t&&bon(t))return t}}
  return''}})();
const ESSAIS=[];for(let r=0;r<=3;r++)for(let x=-r;x<=r;x++)for(let y=-r;y<=r;y++)if(Math.max(Math.abs(x),Math.abs(y))===r)ESSAIS.push([x*.8,y*.8]);
if(typeof module!=='undefined')module.exports={lisQR};
