export type Point={x:number;y:number};
export type View={scale:number;x:number;y:number};
export function constrain(view:View,width:number,height:number,pageWidth:number,pageHeight:number):View{
 const scale=Math.min(5,Math.max(1,view.scale));
 const boundX=Math.max(0,(pageWidth*scale-width)/2),boundY=Math.max(0,(pageHeight*scale-height)/2);
 return {scale,x:Math.min(boundX,Math.max(-boundX,view.x)),y:Math.min(boundY,Math.max(-boundY,view.y))};
}
export function pinch(view:View,oldCenter:Point,newCenter:Point,ratio:number):View{
 const scale=Math.min(5,Math.max(1,view.scale*ratio)),factor=scale/view.scale;
 return {scale,x:newCenter.x-(oldCenter.x-view.x)*factor,y:newCenter.y-(oldCenter.y-view.y)*factor};
}
export function swipe(dx:number,dy:number){return Math.abs(dx)>=60&&Math.abs(dx)>Math.abs(dy)*1.5?(dx<0?1:-1):0;}

// A pinch remains a pinch until every finger is lifted, even after returning to fit.
export function canSwipe(startedFitted:boolean,hadPinch:boolean,cancelled:boolean,pointers:number,scale:number){
 return startedFitted&&!hadPinch&&!cancelled&&pointers===1&&scale===1;
}
