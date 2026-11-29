import {afterEach,describe,expect,it,vi} from 'vitest';
import {animateWalk,BOARD_STEP_MS,CELL_PAUSE_MS} from './motion';
const delay=(ms:number)=>new Promise<boolean>(resolve=>setTimeout(()=>resolve(true),ms));
afterEach(()=>vi.useRealTimers());
describe('travel and arrival pauses',()=>{
  it('finishes the quicker movement before holding at each cell',async()=>{
    vi.useFakeTimers();const calls:string[]=[];
    const run=animateWalk([1,2],delay,p=>calls.push(`move${p}`),p=>calls.push(`rest${p}`));
    expect(BOARD_STEP_MS).toBe(288);expect(CELL_PAUSE_MS).toBe(420);expect(calls).toEqual(['move1']);
    await vi.advanceTimersByTimeAsync(BOARD_STEP_MS-1);expect(calls).toEqual(['move1']);
    await vi.advanceTimersByTimeAsync(1);expect(calls).toEqual(['move1','rest1']);
    await vi.advanceTimersByTimeAsync(CELL_PAUSE_MS-1);expect(calls).toEqual(['move1','rest1']);
    await vi.advanceTimersByTimeAsync(1);expect(calls).toEqual(['move1','rest1','move2']);
    await vi.runAllTimersAsync();expect(await run).toBe(true);expect(calls).toEqual(['move1','rest1','move2','rest2']);
  });
  it('can reveal a card immediately on the last arrival without an extra hold',async()=>{
    vi.useFakeTimers();const calls:string[]=[];
    const run=animateWalk([1],delay,p=>calls.push(`move${p}`),p=>calls.push(`rest${p}`),false,false);
    await vi.advanceTimersByTimeAsync(BOARD_STEP_MS);expect(await run).toBe(true);expect(calls).toEqual(['move1','rest1']);expect(vi.getTimerCount()).toBe(0);
  });
  it('stops a cancelled sequence before resting or entering another cell',async()=>{
    const moved:number[]=[],rested:number[]=[];
    expect(await animateWalk([1,2],async()=>false,p=>moved.push(p),p=>rested.push(p))).toBe(false);
    expect(moved).toEqual([1]);expect(rested).toEqual([]);
  });
});
