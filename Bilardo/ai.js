// ================================================================
// JS Bilardo — Talha (@TalhaPriemhex)
// Endüstri Mühendisliği Öğrencisi
// GitHub/LinkedIn: TalhaPriemhex
// ================================================================

// ================================================================
// YAPAY ZEKA (AI) MODÜLÜ
// ================================================================

const AI_PROFILES = {
    easy: {
        anglePrecision:  0.18,  
        powerPrecision:  0.30,  
        planningDepth:   0.10,  
        bankShotSkill:   0.00,  
        safetyPlay:      0.00,  
        shotSelectSmart: 0.20,  
        thinkDelay:      2500,  
        maxAngleError:   0.38,  
        powerErrorRatio: 0.55,
    },
    medium: {
        anglePrecision:  0.62,
        powerPrecision:  0.68,
        planningDepth:   0.45,
        bankShotSkill:   0.15,
        safetyPlay:      0.20,
        shotSelectSmart: 0.65,
        thinkDelay:      2000,
        maxAngleError:   0.10,  
        powerErrorRatio: 0.20,
    },
    hard: {
        anglePrecision:  0.98,
        powerPrecision:  0.95,
        planningDepth:   0.95,
        bankShotSkill:   0.85,
        safetyPlay:      0.70,
        shotSelectSmart: 1.00,
        thinkDelay:      1500,
        maxAngleError:   0.015, 
        powerErrorRatio: 0.03,  
    }
};

let aiMemory = { targetNum:null, failCount:0 };

function autoPlaceWhiteForAI() {
    if(currentPlayer!==2||!aiDifficulty) return;
    const wb=balls.find(b=>b.number===0);
    if(!wb) return;

    const myGroup=player2Group;
    let targets=myGroup?balls.filter(b=>b.active&&getBallGroup(b.number)===myGroup):balls.filter(b=>b.active&&b.number!==0&&b.number!==8);
    if(targets.length===0) targets=[balls.find(b=>b.number===8&&b.active)].filter(Boolean);
    if(targets.length===0) { wb.x=HEAD_SPOT_X+(Math.random()*50);wb.y=H/2;gameState='AIMING';scheduleAIMove();return; }

    const prof=AI_PROFILES[aiDifficulty];
    let bestPos=null,bestScore=-Infinity;
    const step=prof.planningDepth>0.5?15:25; 

    // Sabitlikten kurtulmak için tarama merkezini hafifçe kaydır (Dinamilik kazandırıldı)
    let offsetX = (Math.random() - 0.5) * 16;
    let offsetY = (Math.random() - 0.5) * 16;

    for(let x=PLAY_AREA_START_X+BALL_RADIUS*2 + offsetX; x<PLAY_AREA_START_X+PLAY_AREA_W-BALL_RADIUS*2; x+=step) {
        for(let y=PLAY_AREA_START_Y+BALL_RADIUS*2 + offsetY; y<PLAY_AREA_START_Y+PLAY_AREA_H-BALL_RADIUS*2; y+=step) {
            if(!isValidPlacement(x,y)) continue;
            let posScore=-Infinity;
            for(let t of targets) {
                for(let p of POCKETS) {
                    let dx=p.x-t.x,dy=p.y-t.y,dp=Math.hypot(dx,dy);
                    let dX=dx/dp,dY=dy/dp;
                    let ghX=t.x-dX*(BALL_RADIUS*2),ghY=t.y-dY*(BALL_RADIUS*2);
                    let wdx=ghX-x,wdy=ghY-y,wd=Math.hypot(wdx,wdy);
                    let align=(wdx/wd)*(-dX)+(wdy/wd)*(-dY);
                    if(align>0.8){
                        let s=(align*1500)-wd-dp + (Math.random() * 100); 
                        if(s>posScore)posScore=s;
                    }
                }
            }
            if(posScore>bestScore){bestScore=posScore;bestPos={x,y};}
        }
    }

    if(bestPos){
        wb.x=bestPos.x + (Math.random() - 0.5)*5;
        wb.y=bestPos.y + (Math.random() - 0.5)*5;
    }
    else {wb.x=HEAD_SPOT_X+(Math.random()*60);wb.y=H/2+((Math.random()-0.5)*100);}

    wb.active=true;wb.scale=1;wb.vx=0;wb.vy=0;wb.pocketing=null;
    ballInHand=false;
    gameState='AIMING';
    updateHUD();
    scheduleAIMove();
}

function scheduleAIMove() {
    if(aiThinkTimeout) clearTimeout(aiThinkTimeout);
    const prof=AI_PROFILES[aiDifficulty]||AI_PROFILES.medium;
    aiThinkTimeout=setTimeout(()=>{
        if(gameState==='AIMING'&&currentPlayer===2) performAIMove();
    }, prof.thinkDelay);
}

function performAIMove() {
    if(gameState!=='AIMING'||currentPlayer!==2) return;
    const wb=balls.find(b=>b.number===0);
    if(!wb||!wb.active) return;

    const prof=AI_PROFILES[aiDifficulty]||AI_PROFILES.medium;
    const myGroup=player2Group;
    const myBallsLeft=myGroup?balls.filter(b=>b.active&&getBallGroup(b.number)===myGroup):balls.filter(b=>b.active&&b.number!==0&&b.number!==8);
    const eightBall=balls.find(b=>b.number===8&&b.active);

    let validTargets=(myGroup&&myBallsLeft.length===0&&eightBall)?[eightBall]:myBallsLeft;
    if(!myGroup&&validTargets.length===0) validTargets=balls.filter(b=>b.active&&b.number!==0&&b.number!==8);
    
    let allShots=[];
    
    if (isBreakShot) {
        let apexBall = balls.find(b => b.number === 1 && b.active);
        if (!apexBall) apexBall = balls.find(b => b.number !== 0 && b.active); 
        
        if (apexBall) {
            allShots.push({
                type: 'break',
                target: apexBall,
                ghX: apexBall.x,
                ghY: apexBall.y + (Math.random() - 0.5) * 3, 
                score: -9999 
            });
        }
    } 
    else {
        if(validTargets.length===0) {
            if(eightBall) validTargets=[eightBall];
            else return;
        }

        const bounds={top:PLAY_AREA_START_Y+BALL_RADIUS,bottom:PLAY_AREA_START_Y+PLAY_AREA_H-BALL_RADIUS,left:PLAY_AREA_START_X+BALL_RADIUS,right:PLAY_AREA_START_X+PLAY_AREA_W-BALL_RADIUS};
        
        for(let target of validTargets) {
            const frustration=(target.number===aiMemory.targetNum)?aiMemory.failCount*1000:0;
            for(let pocket of POCKETS) {
                let dx=target.x-pocket.x,dy=target.y-pocket.y,dp2=Math.hypot(dx,dy);
                let pDirX=dx/dp2,pDirY=dy/dp2;
                let ghX=target.x+pDirX*(BALL_RADIUS*2),ghY=target.y+pDirY*(BALL_RADIUS*2);
                let dToG=Math.hypot(ghX-wb.x,ghY-wb.y);
                let ctgX=(ghX-wb.x)/dToG,ctgY=(ghY-wb.y)/dToG;
                let dot=-(ctgX*pDirX+ctgY*pDirY);
                if(dot<0.05) continue;

                let clear=true;
                for(let o of balls){if(!o.active||o===wb||o===target)continue;if(pointLineDist(o,target,pocket)<BALL_RADIUS*2.05&&isBetween(o,target,pocket))clear=false;if(pointLineDist(o,wb,{x:ghX,y:ghY})<BALL_RADIUS*2.05&&isBetween(o,wb,{x:ghX,y:ghY}))clear=false;}

                if(clear){
                    let score=dp2+(dToG*1.2)-(dot*300)+frustration;
                    allShots.push({type:'direct',target,pocket,ghX,ghY,score,dot,dToG,dp2});
                }

                if(prof.bankShotSkill>0.5&&Math.random()<prof.bankShotSkill) {
                    const cushions=[{y:bounds.top},{y:bounds.bottom},{x:bounds.left},{x:bounds.right}];
                    for(let cu of cushions) {
                        let mPx=pocket.x,mPy=pocket.y;
                        if(cu.y!==undefined)mPy=cu.y-(pocket.y-cu.y);
                        if(cu.x!==undefined)mPx=cu.x-(pocket.x-cu.x);
                        let vx=mPx-target.x,vy=mPy-target.y;
                        let t2,bX,bY;
                        if(cu.y!==undefined){if(vy===0)continue;t2=(cu.y-target.y)/vy;if(t2<=0||t2>=1)continue;bX=target.x+vx*t2;bY=cu.y;if(bX<bounds.left||bX>bounds.right)continue;}
                        else{if(vx===0)continue;t2=(cu.x-target.x)/vx;if(t2<=0||t2>=1)continue;bX=cu.x;bY=target.y+vy*t2;if(bY<bounds.top||bY>bounds.bottom)continue;}
                        let bd1=Math.hypot(bX-target.x,bY-target.y),bdX=(bX-target.x)/bd1,bdY=(bY-target.y)/bd1;
                        let bGhX=target.x-bdX*(BALL_RADIUS*2),bGhY=target.y-bdY*(BALL_RADIUS*2);
                        let bdToG=Math.hypot(bGhX-wb.x,bGhY-wb.y),bcDX=(bGhX-wb.x)/bdToG,bcDY=(bGhY-wb.y)/bdToG;
                        let bdot=bcDX*bdX+bcDY*bdY;if(bdot<0.1)continue;
                        let bClear=true;
                        for(let o of balls){if(!o.active||o===wb||o===target)continue;if(pointLineDist(o,wb,{x:bGhX,y:bGhY})<BALL_RADIUS*2.1&&isBetween(o,wb,{x:bGhX,y:bGhY}))bClear=false;if(pointLineDist(o,target,{x:bX,y:bY})<BALL_RADIUS*2.1&&isBetween(o,target,{x:bX,y:bY}))bClear=false;}
                        if(bClear){let bs=bd1+Math.hypot(pocket.x-bX,pocket.y-bY)+(bdToG*1.5)-(bdot*200)+800+frustration*0.2;allShots.push({type:'bank',target,pocket,ghX:bGhX,ghY:bGhY,score:bs,dot:bdot,dToG:bdToG,dp2:bd1+200});}
                    }
                }
            }
        }
    }

    allShots.sort((a,b)=>a.score-b.score);

    let candidateShots = [];
    if(allShots.length > 0) {
        candidateShots.push(allShots[0]);
        if(allShots.length > 1 && allShots[1].score < allShots[0].score + 250 && Math.random() > 0.3) candidateShots.push(allShots[1]);
    }

    let finalAngle, finalPower;

    if(candidateShots.length === 0) {
        let dt = validTargets.sort((a,b)=>Math.hypot(a.x-wb.x,a.y-wb.y)-Math.hypot(b.x-wb.x,b.y-wb.y))[0];
        finalAngle = Math.atan2(dt.y-wb.y, dt.x-wb.x) + 0.15;
        finalPower = 2 + Math.random()*2;
        candidateShots.push({type:'defense', target:dt, ghX:dt.x, ghY:dt.y});
    }

    let animPhase = candidateShots.length - 1;
    let phaseTimer = 0; const phaseDuration = 45; 
    let powerTimer = 0; const powerDuration = 40; 

    if (aiMemory.failCount >= 1 && !isBreakShot) {
        document.getElementById('status-text').innerHTML = '<span class="inline-flex items-center gap-1 text-orange-400 font-semibold">🤖 AI Sinirlendi! Alternatif Arıyor <span class="ai-thinking"><span></span><span></span><span></span></span></span>';
    } else {
        document.getElementById('status-text').innerHTML = '<span class="inline-flex items-center gap-1 text-blue-400 font-semibold">🤖 AI İhtimalleri Değerlendiriyor <span class="ai-thinking"><span></span><span></span><span></span></span></span>';
    }

    let aiAnim = setInterval(() => {
        if(gameState!=='AIMING'||currentPlayer!==2){clearInterval(aiAnim);return;}

        if (animPhase >= 0) {
            let ct = candidateShots[animPhase];
            let ta = Math.atan2(ct.ghY - wb.y, ct.ghX - wb.x);

            if (ct.type === 'bank') document.getElementById('status-text').innerHTML = '<span class="inline-flex items-center gap-1 text-yellow-400 font-semibold">🤖 Bant Atışı Hesaplanıyor... <span class="ai-thinking"><span></span><span></span><span></span></span></span>';
            else if (ct.type === 'break') document.getElementById('status-text').innerHTML = '<span class="inline-flex items-center gap-1 text-red-400 font-semibold">🤖 Açılış Vuruşuna Hazırlanıyor... <span class="ai-thinking"><span></span><span></span><span></span></span></span>';

            let diff = ta - cueAngle;
            while(diff<-Math.PI)diff+=Math.PI*2;while(diff>Math.PI)diff-=Math.PI*2;
            cueAngle += diff * 0.08;

            phaseTimer++;
            if (phaseTimer > phaseDuration) {
                phaseTimer = 0;
                animPhase--;
                if (animPhase < 0) {
                    let best = candidateShots[0];
                    if(best.target && best.type !== 'break'){
                        if(best.target.number===aiMemory.targetNum) aiMemory.failCount++;
                        else {aiMemory.targetNum=best.target.number; aiMemory.failCount=1;}
                    }

                    if (best.type === 'break') {
                        finalAngle = Math.atan2(best.ghY - wb.y, best.ghX - wb.x);
                        finalPower = MAX_POWER * (0.85 + Math.random() * 0.15);
                        let lockTxt = "Açılış Vuruşu!";
                        document.getElementById('status-text').innerHTML = `<span class="inline-flex items-center gap-1 text-red-400 font-bold">🤖 ${lockTxt}</span>`;
                    } else {
                        let errMargin = (Math.random()-0.5) * prof.maxAngleError * 2;
                        finalAngle = Math.atan2(best.ghY-wb.y, best.ghX-wb.x) + errMargin;

                        let bp = 3.0;
                        if (best.score) {
                            bp = 3.0 + (best.dToG*0.012) + (best.dp2*0.018);
                            if(best.type==='bank') bp+=2.0;
                            bp = bp / Math.max(0.2, best.dot);
                        }
                        let pErr = (Math.random()-0.5) * prof.powerErrorRatio * bp;
                        finalPower = Math.max(2.5, Math.min(MAX_POWER*0.95, bp + pErr));

                        let lockTxt = aiMemory.failCount > 1 ? "Bunu Kaçırmayacağım!" : "Hedefe Kilitlendi!";
                        document.getElementById('status-text').innerHTML = `<span class="inline-flex items-center gap-1 text-red-400 font-semibold">🤖 ${lockTxt}</span>`;
                    }
                }
            }
        } else if (powerTimer < powerDuration) {
            strokePhase = 'powering';
            powerTimer++;

            let diff = finalAngle - cueAngle;
            while(diff<-Math.PI)diff+=Math.PI*2;while(diff>Math.PI)diff-=Math.PI*2;
            cueAngle += diff * 0.2; 

            let prog = powerTimer / powerDuration;
            hitPower = prog * finalPower;
            currentVisualCueOffset = prog * (cuePowerCanvas?cuePowerCanvas.height-20:80)*0.9;
            if(cuePowerCanvas) drawCuePowerControl();
        } else {
            clearInterval(aiAnim);
            hitPower=0; currentVisualCueOffset=0;
            if(cuePowerCanvas) drawCuePowerControl();
            strokePhase='idle';

            cueAngle = finalAngle;
            cueStrikeAnim = {active:true, frame:0, totalFrames:12, angle:finalAngle, power:finalPower};
        }
    }, 30);
}

function pointLineDist(point, lineStart, lineEnd) {
    let A = point.x - lineStart.x, B = point.y - lineStart.y, C = lineEnd.x - lineStart.x, D = lineEnd.y - lineStart.y;
    let dot = A * C + B * D, len_sq = C * C + D * D, param = -1;
    if (len_sq !== 0) param = dot / len_sq;
    let xx, yy;
    if (param < 0) { xx = lineStart.x; yy = lineStart.y; }
    else if (param > 1) { xx = lineEnd.x; yy = lineEnd.y; }
    else { xx = lineStart.x + param * C; yy = lineStart.y + param * D; }
    return Math.hypot(point.x - xx, point.y - yy);
}

function isBetween(p, a, b) {
    let dot = (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y);
    if (dot < 0) return false;
    let sqLen = (b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y);
    return dot <= sqLen;
}