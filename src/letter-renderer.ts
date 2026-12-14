// HTML-to-canvas export adapted from Saurabh Daware's Text to Handwriting (MIT).
// See THIRD_PARTY_NOTICES.md and public/licenses/text-to-handwriting-MIT.txt.
import {PAPER} from './letter-layout';

export async function renderLetterPage(lines:string[],family:string,lined:boolean,_page:number,_total:number,shaded=true){
 const {default:html2canvas}=await import('html2canvas');
 const paper=document.createElement('div');
 // Keep the render surface out of view without hiding it from html2canvas.
 Object.assign(paper.style,{position:'fixed',left:'-10000px',top:'0',width:`${PAPER.width}px`,height:`${PAPER.height}px`,backgroundColor:'#fff',color:'#000f55',font:`${PAPER.fontSize}px ${family}`,lineHeight:`${PAPER.lineHeight}px`,letterSpacing:'0',textAlign:'left',overflow:'hidden',boxSizing:'border-box'});
 paper.setAttribute('aria-hidden','true');
 const count=Math.floor((PAPER.height-2*PAPER.margin)/PAPER.lineHeight);
 for(let i=0;i<count;i++){
  const row=document.createElement('div');
  Object.assign(row.style,{position:'absolute',left:`${PAPER.margin+PAPER.textInset}px`,top:`${PAPER.margin+i*PAPER.lineHeight}px`,width:`${PAPER.width-PAPER.margin-PAPER.textInset-PAPER.rightMargin}px`,height:`${PAPER.lineHeight}px`,whiteSpace:'pre'});
  row.textContent=lines[i]||'\u200b';
  // A zero-height inline block sits on the font's actual alphabetic baseline.
  const baseline=document.createElement('span');
  Object.assign(baseline.style,{display:'inline-block',width:'0',height:'0',verticalAlign:'baseline'});
  row.appendChild(baseline);
  paper.appendChild(row);
 }
 document.body.appendChild(paper);
 try{
  const firstRow=paper.firstElementChild!;
  const baseline=firstRow.firstElementChild!.getBoundingClientRect().top-firstRow.getBoundingClientRect().top;
  // Original notebook layout: 50px margins at a 400px page width,
  // pink margin borders, #999 rules and the original shadow gradient.
  if(lined){
   for(let y=PAPER.margin+baseline+2;y<PAPER.height;y+=PAPER.lineHeight){
    const rule=document.createElement('div');
    Object.assign(rule.style,{position:'absolute',left:'0',right:'0',top:`${y}px`,height:'2px',backgroundColor:'#999'});
    paper.insertBefore(rule,paper.firstChild);
   }
   const top=document.createElement('div'),left=document.createElement('div');
   Object.assign(top.style,{position:'absolute',left:'0',top:'0',width:'100%',height:`${PAPER.margin}px`,borderBottom:'3px solid pink',boxSizing:'border-box'});
   Object.assign(left.style,{position:'absolute',left:'0',top:'0',width:`${PAPER.margin}px`,height:'100%',borderRight:'3px solid pink',boxSizing:'border-box'});
   paper.appendChild(top);paper.appendChild(left);
  }
  const canvas=await html2canvas(paper,{scale:1,scrollX:0,scrollY:0,useCORS:false,logging:false,backgroundColor:'#fff',width:PAPER.width,height:PAPER.height});
  // Composite after rendering so ink, rules and paper receive identical lighting.
  if(shaded){
   const ctx=canvas.getContext('2d');
   if(!ctx)throw Error('canvas');
   ctx.save();ctx.setTransform(1,0,0,1,0,0);
   const light=ctx.createLinearGradient(0,0,canvas.width,canvas.height);
   light.addColorStop(0,'rgba(0,0,0,0)');
   light.addColorStop(1,'rgba(0,0,0,0.22)');
   ctx.fillStyle=light;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore();
  }
  return canvas;
 }finally{paper.remove();}
}
