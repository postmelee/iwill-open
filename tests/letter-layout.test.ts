import {describe,it,expect} from 'vitest';
import {paginate,wrapText,PAPER} from '../src/letter-layout';
import {appendStarter} from '../src/WritingStarters';
describe('letter layout',()=>{
 const measure=(s:string)=>Array.from(s).length*20;
 it('preserves Korean, English, whitespace and long words when wrapping',()=>{
  for(const text of ['소중한 사람에게 함께한 기억','A verylongwordwithoutspaces and words','  indented text  ','한글 English 😀']){
   const lines=wrapText(text,100,measure);
   expect(lines.join('')).toBe(text);expect(lines.every(l=>measure(l)<=100)).toBe(true);
  }
 });
 it('paginates long writing without dropping lines',()=>{
  const body=Array.from({length:100},(_,i)=>`line ${i}`).join('\n');
  const pages=paginate('Title',body,measure);
  expect(pages.length).toBeGreaterThan(1);
  expect(pages.flat()).toEqual(['Title','',...body.split('\n')]);
  expect(pages.every(p=>p.length<=Math.floor((PAPER.height-2*PAPER.margin)/PAPER.lineHeight))).toBe(true);
 });
 it('preserves blank paragraphs',()=>expect(wrapText('a\n\nb',100,measure)).toEqual(['a','','b']));
 it('adds prompts without overwriting or trimming the draft',()=>{
  expect(appendStarter('My existing text  \n','Prompt')).toBe('My existing text  \n\n\nPrompt');
  expect(appendStarter('','Prompt')).toBe('Prompt');
 });
});
