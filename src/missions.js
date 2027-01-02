import * as THREE from 'three';

export class MissionSystem {
  constructor(buildings, npcs, minimapData = null) {
    this.buildings = buildings;
    this.npcs = npcs;
    this.minimapData = minimapData;
    this.discovered = new Set();
    this.classTimer = 180;
    this.riyaFollowing = false;
    this.activeInteract = null;

    this.missions = [
      { id: 'reach_class', title: 'Reach the university before your class starts', sub: 'Enter Main Gate → Institute of Legal Studies', done: false },
      { id: 'find_friend', title: 'Find a friend somewhere on campus', sub: 'Locate Aarav beside the Gillu Mascot Statue', done: false },
      { id: 'visit_canteen', title: 'Visit the Nescafé kiosk', sub: 'Head to the kiosk beside Legal Studies & order [E]', done: false },
      { id: 'help_student', title: 'Help a student find a classroom', sub: 'Talk to Riya just inside the SRMU Main Gate', done: false },
      { id: 'explore', title: 'Explore the campus and discover buildings', sub: 'Discover 0 / 6 key SRMU locations', done: false },
    ];

    this.elList = document.getElementById('mission-list');
    this.elCounter = document.getElementById('mission-counter');
    this.elTimer = document.getElementById('class-timer');
    this.elTimerVal = document.getElementById('timer-value');
    this.elLoc = document.getElementById('location-name');
    this.elPrompt = document.getElementById('interact-prompt');
    this.elPromptText = document.getElementById('interact-text');
    this.elDialogue = document.getElementById('dialogue-box');
    this.elSpeaker = document.getElementById('dialogue-speaker');
    this.elDialogueText = document.getElementById('dialogue-text');
    this.minimapCtx = document.getElementById('minimap').getContext('2d');
    this._minimapBg = this._bakeMinimapBackground();

    document.getElementById('dialogue-close').addEventListener('click', () => {
      this.elDialogue.classList.add('hidden');
    });

    this.renderMissions();
  }

  _toMap(wx, wz) {
    // Matches exact SRMU_Campus_With_Gillu.glb footprint bounds
    const w = 170;
    const h = 170;
    return [
      ((wx + 255) / 390) * w,
      ((wz + 385) / 635) * h,
    ];
  }

  _bakeMinimapBackground() {
    const off = document.createElement('canvas');
    off.width = 170;
    off.height = 170;
    const ctx = off.getContext('2d');

    // Textured lush campus map lawn backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 170, 170);
    bgGrad.addColorStop(0, '#2a4a2c');
    bgGrad.addColorStop(1, '#1e3621');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 170, 170);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 0.6;
    for (let i = 17; i < 170; i += 17) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 170); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(170, i); ctx.stroke();
    }

    if (this.minimapData) {
      // Roads & pavers sampled directly from SRMU_Campus_With_Gillu.glb
      for (const rs of this.minimapData.roadSamples || []) {
        const [mx, mz] = this._toMap(rs.x, rs.z);
        ctx.fillStyle = rs.isPaver ? '#9e8f86' : '#475569';
        ctx.fillRect(mx - 1.6, mz - 1.6, 3.2, 3.2);
      }

      // Sports court color hints
      const drawCourt = (x0, z0, x1, z1, col) => {
        const [a, b] = this._toMap(x0, z0);
        const [c, d] = this._toMap(x1, z1);
        ctx.fillStyle = col;
        ctx.fillRect(a, b, Math.max(3, c - a), Math.max(3, d - b));
      };
      drawCourt(81.4, -27.4, 110.3, -1.4, '#2563eb');
      drawCourt(-79.9, 7.9, -58.3, 34.9, '#b45309');
      drawCourt(-68.5, 114.4, -49.5, 134.2, '#b91c1c');

      // Building footprints with crisp drop shadows directly from the GLB
      for (const fp of this.minimapData.footprints || []) {
        const [x0, z0] = this._toMap(fp.minX, fp.minZ);
        const [x1, z1] = this._toMap(fp.maxX, fp.maxZ);
        const bw = Math.max(2.5, x1 - x0);
        const bh = Math.max(2.5, z1 - z0);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(x0 + 1.5, z0 + 1.5, bw, bh);
        ctx.fillStyle = fp.isMassing ? '#cbd5e1' : '#e8c468';
        ctx.fillRect(x0, z0, bw, bh);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 0.6;
        ctx.strokeRect(x0, z0, bw, bh);
      }
    }

    // Crisp campus perimeter border matching the real closed boundary wall
    const [bx0, bz0] = this._toMap(-248, -382);
    const [bx1, bz1] = this._toMap(128, 235);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx0, bz0, bx1 - bx0, bz1 - bz0);

    // Main Gate badge (red)
    const [gx, gz] = this._toMap(77.4, 204.8);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(gx, gz, 4.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Gillu mascot statue marker (glowing cyan)
    const gPos = this.minimapData?.gilluPos || { x: 64.9, z: 162.9 };
    const [mx, mz] = this._toMap(gPos.x, gPos.z);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.38)';
    ctx.beginPath();
    ctx.arc(mx, mz, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(mx, mz, 3.0, 0, Math.PI * 2);
    ctx.fill();

    return off;
  }

  toast(msg) {
    const c = document.getElementById('toast-container');
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    c.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  showDialogue(speaker, text) {
    this.elSpeaker.textContent = speaker;
    this.elDialogueText.textContent = text;
    this.elDialogue.classList.remove('hidden');
  }

  completeMission(id) {
    const m = this.missions.find((x) => x.id === id);
    if (!m || m.done) return;
    m.done = true;
    this.toast(`Mission Complete: ${m.title}`);
    this.renderMissions();
  }

  renderMissions() {
    this.elList.innerHTML = '';
    let doneCount = 0;
    for (const m of this.missions) {
      if (m.done) doneCount++;
      const li = document.createElement('li');
      li.className = `mission-item ${m.done ? 'completed' : 'active'}`;
      li.innerHTML = `<span>${m.done ? '✓ ' : '• '}${m.title}</span><span class="mission-sub">${m.sub}</span>`;
      this.elList.appendChild(li);
    }
    this.elCounter.textContent = `${doneCount} / ${this.missions.length}`;
  }

  handleInteract() {
    if (!this.elDialogue.classList.contains('hidden')) {
      this.elDialogue.classList.add('hidden');
      return;
    }
    if (!this.activeInteract) return;
    this.activeInteract.action();
  }

  update(dt, playerPos, playerYaw) {
    if (!this.missions[0].done) {
      this.classTimer = Math.max(0, this.classTimer - dt);
      const mins = Math.floor(this.classTimer / 60);
      const secs = Math.floor(this.classTimer % 60);
      this.elTimerVal.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    } else {
      this.elTimer.classList.add('done');
      this.elTimer.textContent = '✓ Reached Class on Time!';
    }

    let currentLoc = playerPos.z > 208 ? 'Lucknow–Deva Road · Main Entrance' : 'SRMU Campus';
    const trackIds = ['gate', 'gillu', 'admin', 'grey_b', 'legal', 'gargi'];
    for (const b of this.buildings) {
      const dist = Math.hypot(playerPos.x - b.x, playerPos.z - b.z);
      if (dist < b.radius) {
        currentLoc = b.name;
        if (trackIds.includes(b.id) && !this.discovered.has(b.id)) {
          this.discovered.add(b.id);
          this.missions[4].sub = `Discovered ${this.discovered.size} / 6 key SRMU locations`;
          this.toast(`Discovered: ${b.name}`);
          if (this.discovered.size >= 6) {
            this.completeMission('explore');
          } else {
            this.renderMissions();
          }
        }
      }
    }
    this.elLoc.textContent = currentLoc;

    // Institute of Legal Studies entrance plaza
    const distToClass = Math.hypot(playerPos.x - 33.0, playerPos.z - 36.5);
    if (!this.missions[0].done && distToClass < 10.5) {
      this.completeMission('reach_class');
    }

    if (this.riyaFollowing && !this.missions[3].done && distToClass < 12.0) {
      this.riyaFollowing = false;
      this.showDialogue('Riya', 'Thank you so much! The Institute of Legal Studies entrance is right here. See you around campus!');
      this.completeMission('help_student');
    }

    this.activeInteract = null;
    const aaravPos = this.npcs.namedNPCs.aarav.root.position;
    const riyaPos = this.npcs.namedNPCs.riya.root.position;
    const kioskPos = new THREE.Vector3(52.4, 0, 31.8);

    if (!this.missions[1].done && playerPos.distanceTo(aaravPos) < 4.8) {
      this.activeInteract = {
        text: 'Talk to Aarav (Friend)',
        action: () => {
          this.showDialogue('Aarav', 'Hey! Welcome to the Gillu Mascot Plaza! Let’s check out the Legal Studies block and grab chai at Nescafé.');
          this.completeMission('find_friend');
        },
      };
    } else if (!this.missions[3].done && !this.riyaFollowing && playerPos.distanceTo(riyaPos) < 5.0) {
      this.activeInteract = {
        text: 'Talk to Riya (Lost Fresher)',
        action: () => {
          this.riyaFollowing = true;
          this.missions[3].sub = 'Lead Riya to the Institute of Legal Studies';
          this.renderMissions();
          this.showDialogue('Riya', 'Hi! It is my first week at SRMU. Could you guide me past Gillu to the Institute of Legal Studies?');
        },
      };
    } else if (!this.missions[2].done && playerPos.distanceTo(kioskPos) < 5.5) {
      this.activeInteract = {
        text: 'Order Chai & Samosa at Nescafé Kiosk',
        action: () => {
          this.showDialogue('Nescafé Kiosk', 'One hot masala chai and crispy samosa coming right up!');
          this.completeMission('visit_canteen');
        },
      };
    }

    if (this.activeInteract) {
      this.elPromptText.textContent = this.activeInteract.text;
      this.elPrompt.classList.remove('hidden');
    } else {
      this.elPrompt.classList.add('hidden');
    }

    this._drawMinimap(playerPos, playerYaw);
  }

  _drawMinimap(playerPos, playerYaw) {
    const ctx = this.minimapCtx;
    ctx.clearRect(0, 0, 170, 170);
    ctx.drawImage(this._minimapBg, 0, 0);

    // Discovered landmark highlights
    for (const b of this.buildings) {
      if (!this.discovered.has(b.id)) continue;
      const [bx, bz] = this._toMap(b.x, b.z);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(bx, bz, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player direction arrow
    const [px, pz] = this._toMap(playerPos.x, playerPos.z);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.8, 4.2);
    ctx.lineTo(-3.8, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
