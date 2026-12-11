import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesSmartRange,type SmartReport} from '../src/tiktokReports.ts';
test('smart aggregate only serves its exact period or the explicitly labeled latest snapshot',()=>{
 const r={start:'2026-12-01',end:'2026-12-08'} as SmartReport;
 assert.equal(matchesSmartRange(r,'',''),true);assert.equal(matchesSmartRange(r,'2026-12-01','2026-12-08'),true);
 for(const [a,b] of [['2026-12-02','2026-12-08'],['2026-11-01','2026-12-31'],['','2026-12-08']])assert.equal(matchesSmartRange(r,a,b),false);
});
