import {describe,it,expect} from 'vitest';
import {sequence} from './rotation';
import type {Camera,SlideshowConfig,SlideshowMode} from '../types';
const cams=Array.from({length:24},(_,id)=>({id,group_id:id%4} as Camera));
const plan=(mode:SlideshowMode)=>sequence(cams,{mode,camerasPerScreen:8,intervalSeconds:15,slideStep:1,pinnedCameraIds:[0,1]} as SlideshowConfig);
describe('full campus coverage',()=>{
  for(const mode of ['batch','random','pinned','primary','single','sliding','group'] as const){
    it(mode,()=>expect(new Set(plan(mode).flatMap(s=>s.cameras))).toHaveLength(24));
  }
  it('keeps both pins',()=>expect(plan('pinned').every(s=>s.cameras[0].id===0&&s.cameras[1].id===1)).toBe(true));
  it('visits every window',()=>expect(plan('sliding')).toHaveLength(24));
  it('single camera ignores grid size',()=>expect(plan('single')).toHaveLength(24));
  it('random visits once per cycle',()=>expect(plan('random').flatMap(s=>s.cameras)).toHaveLength(24));
});
