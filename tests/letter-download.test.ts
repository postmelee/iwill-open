import {expect,it} from 'vitest';
import {unzipSync} from 'fflate';
import {createLetterZip} from '../src/letter-download';
it('archives every original image in page order without changing its bytes',async()=>{
 const images=[new Uint8Array([137,80,78,71,13,10,26,10,1]),new Uint8Array([137,80,78,71,13,10,26,10,2])];
 const archive=await createLetterZip(images.map(bytes=>new Blob([bytes],{type:'image/png'})));
 const files=unzipSync(archive);
 expect(Object.keys(files)).toEqual(['iwill-letter-001.png','iwill-letter-002.png']);
 expect(files['iwill-letter-001.png']).toEqual(images[0]);
 expect(files['iwill-letter-002.png']).toEqual(images[1]);
});
