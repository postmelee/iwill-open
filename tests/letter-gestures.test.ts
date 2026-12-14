import {describe,it,expect} from 'vitest';
import {constrain,pinch,swipe,canSwipe} from '../src/letter-gestures';
describe('letter touch geometry',()=>{
 it('keeps the pinch midpoint anchored while scaling',()=>{
  expect(pinch({scale:1,x:0,y:0},{x:30,y:40},{x:30,y:40},2)).toEqual({scale:2,x:-30,y:-40});
 });
 it('bounds panning and resets translation at fit size',()=>{
  expect(constrain({scale:2,x:1000,y:-1000},300,500,300,400)).toEqual({scale:2,x:150,y:-150});
  expect(constrain({scale:0.5,x:100,y:100},300,500,300,400)).toEqual({scale:1,x:0,y:0});
 });
 it('limits zoom and ignores vertical and short swipes',()=>{
  expect(pinch({scale:4,x:0,y:0},{x:0,y:0},{x:0,y:0},2).scale).toBe(5);
  expect(swipe(-100,10)).toBe(1);expect(swipe(100,10)).toBe(-1);
  expect(swipe(30,2)).toBe(0);expect(swipe(70,100)).toBe(0);
 });
});

describe('page-turn gesture isolation',()=>{
 it('only turns on a single-finger gesture that starts and ends fitted',()=>{
  expect(canSwipe(true,false,false,1,1)).toBe(true);
  expect(canSwipe(false,false,false,1,2.5)).toBe(false);
  expect(canSwipe(false,false,false,1,1)).toBe(false);
  expect(canSwipe(true,false,false,1,1.01)).toBe(false);
 });
 it('never turns after pinching back to fit or cancelling a pointer',()=>{
  expect(canSwipe(true,true,false,2,2)).toBe(false);
  expect(canSwipe(true,true,false,1,1)).toBe(false);
  expect(canSwipe(true,false,true,1,1)).toBe(false);
 });
});
