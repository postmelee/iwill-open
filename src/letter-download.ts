import {zip} from 'fflate';

// PNGs are already compressed. Store the original bytes without resizing/re-encoding.
export async function createLetterZip(images:Blob[]):Promise<Uint8Array>{
 const files:Record<string,Uint8Array>={};
 for(let i=0;i<images.length;i++){
  files[`iwill-letter-${String(i+1).padStart(3,'0')}.png`]=new Uint8Array(await images[i].arrayBuffer());
 }
 return new Promise((resolve,reject)=>zip(files,{level:0},(error,data)=>error?reject(error):resolve(data)));
}
