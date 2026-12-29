import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {PAD_WIDTH,PAD_HEIGHT,buildSignatureSegments,strokeWidthAt} from '../dist/src/native/browser/ui/frontier-signature-geometry.js';
import {dragProgress,isCheckMark,pathLength} from '../dist/src/native/browser/ui/frontier-letter-gestures.js';
import {buildTimeline,phaseAt,wordsShown,nextCinematicState} from '../dist/src/native/browser/ui/cinematic-timeline.js';
import {createFrontierWallpaper} from '../dist/src/native/browser/ui/frontier-wallpaper.js';

test('signature geometry preserves logical scale, smoothing and ink width bounds',()=>{
 assert.equal(PAD_WIDTH,720);assert.equal(PAD_HEIGHT,190);
 assert.equal(strokeWidthAt(-10),4.8);assert.equal(strokeWidthAt(500),1.2);
 const segments=buildSignatureSegments([{x:0,y:0,t:0},{x:.5,y:.5,t:100},{x:1,y:1,t:150}]);
 assert.equal(segments.length,2);
 assert.equal(segments[0].d,'M0.00 0.00Q360.00 95.00 540.00 142.50');
 assert.equal(segments[1].d,'M540.00 142.50Q720.00 190.00 720.00 190.00');
 assert.ok(segments.every(s=>s.width>=1.2&&s.width<=4.8));
});
test('letter gesture bounds and check mark reject invalid paths',()=>{
 assert.equal(dragProgress(100,50,1),1);assert.equal(dragProgress(-20,50,1),0);
 assert.equal(pathLength([{x:0,y:0},{x:3,y:4}]),5);
 assert.equal(isCheckMark([{x:0,y:0}]),false);
});
test('cinematic storyboard uses existing timings independent of audio samples',()=>{
 const t=buildTimeline();assert.equal(t.duration,6.478);
 assert.equal(phaseAt(t,0),'burst');assert.equal(phaseAt(t,6.478),'end');
 assert.equal(wordsShown(t,2.52),3);
 assert.equal(nextCinematicState('idle','start',true),'card');
 assert.equal(nextCinematicState('playing','blocked'),'prompt');
});
test('wallpaper controller uses caller-owned media resolver and default sources',()=>{
 const controller=createFrontierWallpaper({resolveMedia:id=>'https://example.test/'+id,readMediaId:()=>'',defaultSmall:'/small.webp',defaultFullSize:'/full.webp'});
 assert.equal(controller.frontierWallpaperCss('',1024),'url("/small.webp")');
 assert.equal(controller.frontierWallpaperCss('',1025),'image-set(url("/small.webp") 1x, url("/full.webp") 2x)');
 assert.equal(controller.interfaceWallpaperCss(false,''),'');
 assert.equal(controller.interfaceWallpaperCss(false,'fixture'),'url("https://example.test/fixture")');
});
test('actual native UI graph builds as browser modules without platform/server dependencies or media',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const entries=['frontier-relic-art.tsx','frontier-dimension-cloth.tsx','frontier-concealments.tsx','frontier-signature-pad.tsx','use-corpse-magnet.ts','frontier-letter-gestures.ts','frontier-wallpaper.ts','cinematic-timeline.ts','frontier-letter-scene.tsx','frontier-letter-check.tsx','frontier-race-results.tsx','frontier-cinematic.tsx','frontier-anomaly.tsx','frontier-theme-card.tsx','secret-backdrop.tsx','frontier-header-map.tsx','frontier-active-layer.tsx','frontier-letter-modal.tsx','frontier-quest-layer.tsx','frontier-invitation.tsx','frontier-activity.tsx'];
 const result=await build({absWorkingDir:root,entryPoints:entries.map(x=>'src/native/browser/ui/'+x),outdir:'fixture-out',bundle:true,write:false,platform:'browser',format:'esm',metafile:true,external:['react','react/jsx-runtime']});
 assert.ok(Object.keys(result.metafile.inputs).every(path=>path.startsWith('src/native/browser/') || path === 'src/race-time.ts' || path === 'src/race-rules.ts' || path === 'src/discovery-physics.ts'));
 const output=result.outputFiles.map(f=>f.text).join('\n');
 assert.ok(output.includes('frontier-relic-art'));assert.ok(output.includes('frontier-signature'));
 assert.ok(!/https?:\/\/sharpichka\.ru|\.mp3|\.ogg|\.webp/.test(output));
 const css=readFileSync(new URL('../src/native/browser/ui/frontier-concealments.css',import.meta.url),'utf8');
 assert.ok(css.includes('frontier-cloth-xray'));assert.ok(css.includes('frontier-hotspot-ring'));
});
