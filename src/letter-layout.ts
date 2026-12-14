// A4 at 150 dpi. Layout is measured with the same loaded font used for export.
export const PAPER={width:1240,height:1754,margin:155,rightMargin:31,textInset:16,lineHeight:62,fontSize:41.333};
export function wrapText(text:string,width:number,measure:(s:string)=>number):string[]{
 const lines:string[]=[];
 for(const paragraph of text.replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n')){
  let line='';
  for(const token of paragraph.match(/\s+|[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*|[^\s]/gu)||[]){
   if(measure(line+token)<=width){line+=token;continue;}
   if(line){lines.push(line);line='';}
   for(const char of Array.from(token)){
    if(line&&measure(line+char)>width){lines.push(line);line='';}
    line+=char;
   }
  }
  lines.push(line);
 }
 return lines;
}
export function paginate(title:string,body:string,measure:(s:string)=>number):string[][]{
 const lines=[...wrapText(title,PAPER.width-PAPER.margin-PAPER.textInset-PAPER.rightMargin,measure),'',...wrapText(body,PAPER.width-PAPER.margin-PAPER.textInset-PAPER.rightMargin,measure)];
 const count=Math.floor((PAPER.height-2*PAPER.margin)/PAPER.lineHeight);
 const pages:string[][]=[];
 for(let i=0;i<lines.length;i+=count)pages.push(lines.slice(i,i+count));
 return pages;
}
