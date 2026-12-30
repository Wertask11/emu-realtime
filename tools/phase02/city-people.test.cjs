'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {next,here,note,setMeeting,PHRASES,LIVE}=require('./city-people.cjs');
const t=s=>Date.parse(s), m={on:true,title:'集まり',place:'stage',weekday:6,date:'',time:'21:00',minutes:60};
test('次の集まりは日本時間で決まる',()=>{
  assert.equal(next(m,t('2026-12-30T15:00:00+09:00')).start,t('2027-01-02T21:00:00+09:00'));
  assert.equal(next(m,t('2027-01-02T21:59:59+09:00')).start,t('2027-01-02T21:00:00+09:00'));   // その時間の中
  assert.equal(next(m,t('2027-01-02T22:00:00+09:00')).start,t('2027-01-09T21:00:00+09:00'));
  const late={...m,time:'23:30',minutes:90};assert.equal(next(late,t('2027-01-03T00:30:00+09:00')).start,t('2027-01-02T23:30:00+09:00'));   // 日付をまたぐ
  const once={...m,weekday:null,date:'2027-01-01',time:'14:30'};
  assert.equal(next(once,t('2027-01-01T15:00:00+09:00')).start,t('2027-01-01T14:30:00+09:00'));assert.equal(next(once,t('2027-01-01T15:30:00+09:00')),null);
  assert.equal(next({...m,on:false}),null);assert.equal(next(null),null);
});
test('いまいる人: 同じ人は 1 人、来なくなった人は数えない、ID は返さない',()=>{
  const a={spid:'SP-A',name:'あ'},b={spid:'SP-B',name:null};
  assert.deepEqual(here(a,1000),{n:1,names:[]});assert.deepEqual(here(b,2000),{n:2,names:['あ']});assert.deepEqual(here(a,3000),{n:2,names:[null]});assert.equal(here(a,4000).n,2);
  assert.equal(here(a,2000+LIVE+1).n,1);
});
test('ひとことは決まった言葉だけ・集まる時間は運営だけ',async()=>{
  for(const k of [undefined,-1,1.5,'0',PHRASES.length]) await assert.rejects(note({},{spid:'SP-A'},{k}),{message:'bad_note'});
  await assert.rejects(setMeeting({},{spid:'SP-A'},m),{message:'owner_only',status:403});
});
